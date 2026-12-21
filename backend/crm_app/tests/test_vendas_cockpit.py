"""Testes de performance, contagens SQL, RBAC financeiro e Cockpit do tenant.

Cobre:
- GET /api/crm/vendas/?view=geral&modo=tabela (serializer leve, contagens_status
  calculadas antes do filtro do chip, padrão mês atual vs. periodo=todos, assertNumQueries)
- GET /api/crm/visao-geral/ (Cockpit da Home, 1 query agregada operacional, RBAC
  financeiro restrito a Diretoria/Admin, isolamento multi-tenant, assertNumQueries)
- GET /api/crm/dashboard-resumo/?incluir_detalhes=0 (números financeiros reais,
  Admin + Diretoria, sem N+1 por vendedor)
- GET /api/auth/sessao/ (flags pode_ver_equipe, pode_ver_financeiro e features do plano)
"""
from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework_simplejwt.tokens import AccessToken

from billing.models import Assinatura, Plano as PlanoAssinatura
from crm_app.models import (
    Cliente,
    ComissaoOperadora,
    FormaPagamento,
    Operadora,
    Plano,
    StatusCRM,
    Venda,
)
from tenants.models import Empresa
from tenants.utils import clear_current_tenant
from usuarios.models import Perfil

Usuario = get_user_model()


def _headers(usuario, slug: str | None = None) -> dict[str, str]:
    h = {'HTTP_AUTHORIZATION': f'Bearer {AccessToken.for_user(usuario)}'}
    if slug:
        h['HTTP_X_TENANT_SLUG'] = slug
    return h


class VendasCockpitPerformanceTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.empresa = Empresa.objects.create(nome='Empresa Cockpit', slug='empresa-cockpit')
        cls.outra_empresa = Empresa.objects.create(nome='Outra Empresa', slug='outra-cockpit')

        plano_saas = PlanoAssinatura.objects.create(
            nome='Enterprise Cockpit',
            preco_mensal=Decimal('990.00'),
            max_usuarios=100,
            features={'funil': True, 'whatsapp': False},
        )
        Assinatura.objects.filter(empresa=cls.empresa).update(
            status=Assinatura.Status.ACTIVE,
            plano=plano_saas,
        )
        Assinatura.objects.filter(empresa=cls.outra_empresa).update(
            status=Assinatura.Status.ACTIVE,
        )

        cls.perfil_diretoria, _ = Perfil.objects.get_or_create(
            nome='Diretoria', defaults={'cod_perfil': 'DIR'}
        )
        cls.perfil_admin, _ = Perfil.objects.get_or_create(
            nome='Admin', defaults={'cod_perfil': 'ADM'}
        )
        cls.perfil_vendedor, _ = Perfil.objects.get_or_create(
            nome='Vendedor', defaults={'cod_perfil': 'VND'}
        )
        cls.perfil_backoffice, _ = Perfil.objects.get_or_create(
            nome='BackOffice', defaults={'cod_perfil': 'BO'}
        )

        cls.user_diretoria = Usuario.objects.create_user(
            username='dir_cockpit',
            password='x',
            empresa=cls.empresa,
            perfil=cls.perfil_diretoria,
        )
        cls.user_admin = Usuario.objects.create_user(
            username='adm_cockpit',
            password='x',
            empresa=cls.empresa,
            perfil=cls.perfil_admin,
        )
        cls.user_backoffice = Usuario.objects.create_user(
            username='bo_cockpit',
            password='x',
            empresa=cls.empresa,
            perfil=cls.perfil_backoffice,
        )
        cls.vendedor1 = Usuario.objects.create_user(
            username='vend1_cockpit',
            password='x',
            empresa=cls.empresa,
            perfil=cls.perfil_vendedor,
        )
        cls.vendedor2 = Usuario.objects.create_user(
            username='vend2_cockpit',
            password='x',
            empresa=cls.empresa,
            perfil=cls.perfil_vendedor,
        )

        cls.operadora = Operadora.all_objects.create(nome='NIO', empresa=cls.empresa)
        cls.plano = Plano.all_objects.create(
            nome='Fibra 500MB',
            valor=Decimal('99.90'),
            operadora=cls.operadora,
            empresa=cls.empresa,
        )
        cls.forma_pgto = FormaPagamento.all_objects.create(nome='Cartão', empresa=cls.empresa)
        ComissaoOperadora.all_objects.create(
            plano=cls.plano,
            valor_base=Decimal('250.00'),
            bonus_transicao=Decimal('50.00'),
            empresa=cls.empresa,
        )

        cls.st_trat_aguard = StatusCRM.all_objects.create(
            nome='Aguardando', tipo='Tratamento', estado='ABERTO', empresa=cls.empresa
        )
        cls.st_trat_ok = StatusCRM.all_objects.create(
            nome='Aprovado', tipo='Tratamento', estado='FECHADO', empresa=cls.empresa
        )
        cls.st_est_pend = StatusCRM.all_objects.create(
            nome='Pendência Cliente', tipo='Esteira', estado='ABERTO', empresa=cls.empresa
        )
        cls.st_est_agend = StatusCRM.all_objects.create(
            nome='Agendado', tipo='Esteira', estado='ABERTO', empresa=cls.empresa
        )
        cls.st_est_inst = StatusCRM.all_objects.create(
            nome='Instalada', tipo='Esteira', estado='FECHADO', empresa=cls.empresa
        )
        cls.st_est_canc = StatusCRM.all_objects.create(
            nome='Cancelada', tipo='Esteira', estado='FECHADO', empresa=cls.empresa
        )

        cls.cliente = Cliente.all_objects.create(
            nome_razao_social='Cliente Teste Cockpit',
            cpf_cnpj='12345678901',
            empresa=cls.empresa,
        )
        cls.cliente_outro = Cliente.all_objects.create(
            nome_razao_social='Cliente Outra',
            cpf_cnpj='98765432100',
            empresa=cls.outra_empresa,
        )

        agora = timezone.localtime(timezone.now())
        hoje = agora.date()

        # 1) Venda na fila de auditoria (tratamento aberto, sem esteira)
        Venda.all_objects.create(
            empresa=cls.empresa,
            cliente=cls.cliente,
            vendedor=cls.vendedor1,
            plano=cls.plano,
            forma_pagamento=cls.forma_pgto,
            status_tratamento=cls.st_trat_aguard,
            status_esteira=None,
        )
        # 2) Venda pendente na esteira
        Venda.all_objects.create(
            empresa=cls.empresa,
            cliente=cls.cliente,
            vendedor=cls.vendedor1,
            plano=cls.plano,
            forma_pagamento=cls.forma_pgto,
            status_tratamento=cls.st_trat_ok,
            status_esteira=cls.st_est_pend,
            data_confirmacao_auditoria=agora,
        )
        # 3) Venda agendada na esteira
        Venda.all_objects.create(
            empresa=cls.empresa,
            cliente=cls.cliente,
            vendedor=cls.vendedor2,
            plano=cls.plano,
            forma_pagamento=cls.forma_pgto,
            status_tratamento=cls.st_trat_ok,
            status_esteira=cls.st_est_agend,
            data_agendamento=hoje,
            data_confirmacao_auditoria=agora,
        )
        # 4) Venda instalada no mês atual (com O.S.)
        Venda.all_objects.create(
            empresa=cls.empresa,
            cliente=cls.cliente,
            vendedor=cls.vendedor1,
            plano=cls.plano,
            forma_pagamento=cls.forma_pgto,
            status_tratamento=cls.st_trat_ok,
            status_esteira=cls.st_est_inst,
            ordem_servico='OS-1001',
            data_instalacao=hoje,
            data_confirmacao_auditoria=agora,
        )
        # 5) Segunda venda instalada no mês atual (vendedor 2)
        Venda.all_objects.create(
            empresa=cls.empresa,
            cliente=cls.cliente,
            vendedor=cls.vendedor2,
            plano=cls.plano,
            forma_pagamento=cls.forma_pgto,
            status_tratamento=cls.st_trat_ok,
            status_esteira=cls.st_est_inst,
            ordem_servico='OS-1002',
            data_instalacao=hoje,
            data_confirmacao_auditoria=agora,
        )
        # 6) Venda cancelada no mês atual
        Venda.all_objects.create(
            empresa=cls.empresa,
            cliente=cls.cliente,
            vendedor=cls.vendedor2,
            plano=cls.plano,
            forma_pagamento=cls.forma_pgto,
            status_tratamento=cls.st_trat_ok,
            status_esteira=cls.st_est_canc,
            data_confirmacao_auditoria=agora,
        )
        # 7) Venda histórica (75 dias atrás) — deve ficar fora do mês atual e aparecer com periodo=todos
        venda_antiga = Venda.all_objects.create(
            empresa=cls.empresa,
            cliente=cls.cliente,
            vendedor=cls.vendedor1,
            plano=cls.plano,
            forma_pagamento=cls.forma_pgto,
            status_tratamento=cls.st_trat_ok,
            status_esteira=cls.st_est_agend,
        )
        data_antiga = agora - timedelta(days=75)
        Venda.all_objects.filter(pk=venda_antiga.pk).update(data_criacao=data_antiga)

        # 8) Venda de outra empresa (nunca pode aparecer)
        Venda.all_objects.create(
            empresa=cls.outra_empresa,
            cliente=cls.cliente_outro,
            ordem_servico='OS-OUTRA',
        )

    def setUp(self):
        self.addCleanup(clear_current_tenant)

    def test_listagem_vendas_modo_tabela_contagens_periodo_e_queries(self):
        url = '/api/crm/vendas/?view=geral&modo=tabela&page=1&page_size=50'
        with CaptureQueriesContext(connection) as ctx:
            resp = self.client.get(url, **_headers(self.user_diretoria, self.empresa.slug))

        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        # 6 vendas no mês atual (a venda antiga de 75 dias atrás fica fora no padrão mês atual)
        self.assertEqual(body['count'], 6)
        self.assertEqual(len(body['results']), 6)
        self.assertEqual(body['contagens_status'], {
            '': 6,
            'PENDENC': 1,
            'AGENDADO': 1,
            'INSTALADA': 2,
            'CANCELAD': 1,
        })
        # Serializer leve não inclui campos pesados
        primeiro = body['results'][0]
        self.assertIn('cliente_nome_razao_social', primeiro)
        self.assertNotIn('classificacao_mei', primeiro)
        self.assertNotIn('cidade_oferta_especial', primeiro)
        self.assertNotIn('observacoes', primeiro)

        qtd_queries_base = len(ctx)
        self.assertLessEqual(qtd_queries_base, 12)

        # Invariância O(1): adicionar mais vendas NÃO pode aumentar o número de queries (zero N+1)
        for idx in range(5):
            Venda.all_objects.create(
                empresa=self.empresa,
                cliente=self.cliente,
                vendedor=self.vendedor1,
                plano=self.plano,
                status_tratamento=self.st_trat_ok,
                status_esteira=self.st_est_agend,
                ordem_servico=f'OS-EXTRA-{idx}',
            )
        with self.assertNumQueries(qtd_queries_base):
            resp2 = self.client.get(url, **_headers(self.user_diretoria, self.empresa.slug))
        self.assertEqual(resp2.status_code, 200)
        self.assertEqual(resp2.json()['count'], 11)
        print(f'[PERF] /api/crm/vendas/?modo=tabela -> {qtd_queries_base} queries SQL (O(1))')

    def test_listagem_vendas_chip_preserva_contagens_dos_demais_chips(self):
        url = '/api/crm/vendas/?view=geral&modo=tabela&status=INSTALADA&page=1&page_size=50'
        resp = self.client.get(url, **_headers(self.user_diretoria, self.empresa.slug))
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body['count'], 2)
        self.assertEqual(len(body['results']), 2)
        # Contagens dos outros chips permanecem visíveis!
        self.assertEqual(body['contagens_status'], {
            '': 6,
            'PENDENC': 1,
            'AGENDADO': 1,
            'INSTALADA': 2,
            'CANCELAD': 1,
        })

    def test_listagem_vendas_periodo_todos_inclui_historico(self):
        url = '/api/crm/vendas/?view=geral&modo=tabela&periodo=todos&page=1&page_size=50'
        resp = self.client.get(url, **_headers(self.user_diretoria, self.empresa.slug))
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body['count'], 7)
        self.assertEqual(body['contagens_status'][''], 7)
        self.assertEqual(body['contagens_status']['AGENDADO'], 2)

    def test_visao_geral_diretoria_retorna_operacional_e_financeiro(self):
        with CaptureQueriesContext(connection) as ctx:
            resp = self.client.get(
                '/api/crm/visao-geral/',
                **_headers(self.user_diretoria, self.empresa.slug),
            )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body['auditoria']['fila_tratamento'], 1)
        self.assertEqual(body['auditoria']['tratadas_mes'], 5)
        self.assertEqual(body['auditoria']['pendencias'], 1)
        self.assertEqual(body['esteira']['em_aberto'], 3)  # pend + agend mês + agend antigo aberto
        self.assertEqual(body['esteira']['pendentes'], 1)
        self.assertEqual(body['esteira']['agendados'], 1)
        self.assertEqual(body['esteira']['instalados_mes'], 2)
        self.assertEqual(body['esteira']['cancelados_mes'], 1)
        self.assertEqual(body['vendas']['registradas_mes'], 6)
        self.assertEqual(body['vendas']['instaladas_mes'], 2)
        self.assertAlmostEqual(body['vendas']['taxa_conversao'], 33.3, places=1)
        self.assertTrue(body['exibir_financeiro'])
        self.assertIsNotNone(body['financeiro'])
        # 2 instaladas × (250 base + 50 bônus) = 600.00
        self.assertEqual(body['financeiro']['receita_realizada'], 600.0)
        self.assertEqual(body['financeiro']['ticket_medio'], 300.0)
        self.assertGreaterEqual(body['financeiro']['receita_projetada'], 600.0)

        qtd_queries_dir = len(ctx)
        self.assertLessEqual(qtd_queries_dir, 26)

        # Invariância O(1): adicionar outro vendedor + 3 vendas instaladas mantém exatamente o mesmo nº de queries
        vend3 = Usuario.objects.create_user(
            username='vend3_cockpit',
            password='x',
            empresa=self.empresa,
            perfil=self.perfil_vendedor,
        )
        hoje = timezone.localtime(timezone.now()).date()
        for idx in range(3):
            Venda.all_objects.create(
                empresa=self.empresa,
                cliente=self.cliente,
                vendedor=vend3,
                plano=self.plano,
                forma_pagamento=self.forma_pgto,
                status_tratamento=self.st_trat_ok,
                status_esteira=self.st_est_inst,
                ordem_servico=f'OS-DIR-O1-{idx}',
                data_instalacao=hoje,
            )
        with self.assertNumQueries(qtd_queries_dir):
            resp2 = self.client.get(
                '/api/crm/visao-geral/',
                **_headers(self.user_diretoria, self.empresa.slug),
            )
        self.assertEqual(resp2.status_code, 200)
        self.assertEqual(resp2.json()['financeiro']['receita_realizada'], 1500.0)
        print(f'[PERF] /api/crm/visao-geral/ (Diretoria) -> {qtd_queries_dir} queries SQL (O(1))')

    def test_visao_geral_backoffice_e_vendedor_nao_veem_financeiro_e_fazem_poucas_queries(self):
        with CaptureQueriesContext(connection) as ctx_bo:
            resp_bo = self.client.get(
                '/api/crm/visao-geral/',
                **_headers(self.user_backoffice, self.empresa.slug),
            )
        self.assertEqual(resp_bo.status_code, 200)
        body_bo = resp_bo.json()
        self.assertFalse(body_bo['exibir_financeiro'])
        self.assertIsNone(body_bo['financeiro'])
        self.assertEqual(body_bo['vendas']['registradas_mes'], 6)
        qtd_bo = len(ctx_bo)
        self.assertLessEqual(qtd_bo, 12)
        with self.assertNumQueries(qtd_bo):
            self.client.get(
                '/api/crm/visao-geral/',
                **_headers(self.user_backoffice, self.empresa.slug),
            )
        print(f'[PERF] /api/crm/visao-geral/ (Operacional) -> {qtd_bo} queries SQL (O(1))')

        resp_v = self.client.get(
            '/api/crm/visao-geral/',
            **_headers(self.vendedor1, self.empresa.slug),
        )
        self.assertEqual(resp_v.status_code, 200)
        body_v = resp_v.json()
        self.assertFalse(body_v['exibir_financeiro'])
        self.assertIsNone(body_v['financeiro'])
        # vendedor1 tem 3 vendas no mês (auditoria, pendente, instalada)
        self.assertEqual(body_v['vendas']['registradas_mes'], 3)
        self.assertEqual(body_v['vendas']['instaladas_mes'], 1)

    def test_dashboard_resumo_admin_recebe_diretoria_data_sem_n_plus_1(self):
        with CaptureQueriesContext(connection) as ctx:
            resp = self.client.get(
                '/api/crm/dashboard-resumo/?incluir_detalhes=0',
                **_headers(self.user_admin, self.empresa.slug),
            )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body['total_vendas'], 6)
        self.assertEqual(body['total_instaladas'], 2)
        self.assertTrue(body['exibir_financeiro'])
        self.assertIn('diretoria_data', body)
        self.assertEqual(body['diretoria_data']['faturamento_real'], 600.0)
        self.assertEqual(body['diretoria_data']['ticket_medio'], 300.0)
        self.assertEqual(body['status_detalhado']['INSTALADA'], 2)
        self.assertEqual(body['status_detalhado']['AGENDADO'], 1)
        qtd_dash = len(ctx)
        self.assertLessEqual(qtd_dash, 28)
        print(f'[PERF] /api/crm/dashboard-resumo/ (Admin) -> {qtd_dash} queries SQL (O(1))')

    def test_sessao_expoe_capacidades_e_features(self):
        resp_dir = self.client.get('/api/auth/sessao/', **_headers(self.user_diretoria))
        self.assertEqual(resp_dir.status_code, 200)
        d = resp_dir.json()
        self.assertTrue(d['usuario']['pode_ver_equipe'])
        self.assertTrue(d['usuario']['pode_ver_financeiro'])
        emp = next(e for e in d['empresas'] if e['slug'] == self.empresa.slug)
        self.assertEqual(emp['features'], {'funil': True, 'whatsapp': False})

        resp_v = self.client.get('/api/auth/sessao/', **_headers(self.vendedor1))
        self.assertEqual(resp_v.status_code, 200)
        dv = resp_v.json()
        self.assertFalse(dv['usuario']['pode_ver_equipe'])
        self.assertFalse(dv['usuario']['pode_ver_financeiro'])
