from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth.models import Group
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from billing.models import Assinatura, Plano as PlanoBilling
from crm_app.models import (
    Cliente,
    ContratoM10,
    FaturaM10,
    FormaPagamento,
    Operadora,
    Plano,
    SafraM10,
    StatusCRM,
    Venda,
)
from tenants.models import Empresa
from tenants.utils import tenant_context
from usuarios.models import Perfil, Usuario


class PerformanceSafrasAuditoriaTests(TestCase):
    """Garante ausência de N+1 (assertNumQueries constante) em Safras M-10 e Fila de Auditoria."""

    @classmethod
    def setUpTestData(cls):
        cls.empresa = Empresa.objects.create(
            nome='Empresa Perf 2B',
            slug='empresa-perf-2b',
            ativo=True,
        )
        cls.plano_billing = PlanoBilling.objects.create(
            nome='Plano Perf 2B',
            preco_mensal=Decimal('99.00'),
            max_usuarios=50,
            features={},
        )
        Assinatura.objects.update_or_create(
            empresa=cls.empresa,
            defaults={
                'plano': cls.plano_billing,
                'status': Assinatura.Status.ACTIVE,
                'data_vencimento': timezone.localdate() + timedelta(days=30),
            },
        )
        cls.perfil_dir, _ = Perfil.objects.get_or_create(
            nome='Diretoria', defaults={'cod_perfil': 'DIR'}
        )
        cls.grupo_dir, _ = Group.objects.get_or_create(name='Diretoria')
        cls.user_dir = Usuario.objects.create_user(
            username='dir.perf2b',
            first_name='Diretor',
            password='x',
            empresa=cls.empresa,
            perfil=cls.perfil_dir,
            is_active=True,
        )
        cls.user_dir.groups.add(cls.grupo_dir)

        cls.perfil_bo, _ = Perfil.objects.get_or_create(
            nome='BackOffice', defaults={'cod_perfil': 'BO'}
        )
        cls.grupo_bo, _ = Group.objects.get_or_create(name='BackOffice')
        cls.user_bo = Usuario.objects.create_user(
            username='bo.perf2b',
            first_name='Auditor',
            password='x',
            empresa=cls.empresa,
            perfil=cls.perfil_bo,
            is_active=True,
        )
        cls.user_bo.groups.add(cls.grupo_bo)

        cls.operadora = Operadora.objects.create(nome='Nio Fibra', empresa=cls.empresa)
        cls.plano = Plano.objects.create(
            nome='NIO 600MB',
            valor=Decimal('99.90'),
            operadora=cls.operadora,
            ativo=True,
            empresa=cls.empresa,
        )
        cls.forma = FormaPagamento.objects.create(
            nome='BOLETO', ativo=True, empresa=cls.empresa
        )
        cls.st_trat_aberto, _ = StatusCRM.objects.get_or_create(
            nome='CADASTRADA',
            tipo='Tratamento',
            empresa=cls.empresa,
            defaults={'estado': 'ABERTO'},
        )
        cls.st_trat_analise, _ = StatusCRM.objects.get_or_create(
            nome='EM ANALISE',
            tipo='Tratamento',
            empresa=cls.empresa,
            defaults={'estado': 'ABERTO'},
        )
        cls.st_trat_fechado, _ = StatusCRM.objects.get_or_create(
            nome='APROVADA',
            tipo='Tratamento',
            empresa=cls.empresa,
            defaults={'estado': 'FECHADO'},
        )
        cls.cliente_base = Cliente.objects.create(
            nome_razao_social='Cliente Base M10',
            cpf_cnpj='99988877766',
            empresa=cls.empresa,
        )
        cls.venda_base = Venda.objects.create(
            cliente=cls.cliente_base,
            vendedor=cls.user_bo,
            plano=cls.plano,
            forma_pagamento=cls.forma,
            status_tratamento=cls.st_trat_fechado,
            ativo=True,
            empresa=cls.empresa,
        )

    def _client_para(self, user: Usuario) -> APIClient:
        client = APIClient()
        token = str(AccessToken.for_user(user))
        client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {token}',
            HTTP_X_TENANT_SLUG=self.empresa.slug,
        )
        return client

    def _criar_safra_com_contratos(self, ano: int, mes: int, idx: int) -> SafraM10:
        ref = date(ano, mes, 1)
        with tenant_context(self.empresa):
            safra = SafraM10.objects.create(mes_referencia=ref, empresa=self.empresa)
            # 1) Elegível por todas as faturas pagas
            c1 = ContratoM10.objects.create(
                venda=self.venda_base,
                numero_contrato=f'C-{idx}-1',
                cliente_nome=f'Cliente Elegivel {idx}',
                data_instalacao=date(ano, mes, 5),
                plano_original='NIO 600MB',
                plano_atual='NIO 600MB',
                status_contrato='ATIVO',
                teve_downgrade=False,
                empresa=self.empresa,
            )
            if not c1.faturas.exists():
                FaturaM10.objects.create(
                    contrato=c1,
                    numero_fatura=1,
                    valor=Decimal('99.90'),
                    data_vencimento=date(ano, mes, 20),
                    status='PAGO',
                    empresa=self.empresa,
                )
            else:
                c1.faturas.all().update(status='PAGO')

            # 2) Elegível via FPD paga sem faturas filhas
            c2 = ContratoM10.objects.create(
                venda=self.venda_base,
                numero_contrato=f'C-{idx}-2',
                cliente_nome=f'Cliente FPD {idx}',
                data_instalacao=date(ano, mes, 10),
                plano_original='NIO 600MB',
                plano_atual='NIO 600MB',
                status_contrato='ATIVO',
                teve_downgrade=False,
                status_fatura_fpd='Paga em dia',
                empresa=self.empresa,
            )
            c2.faturas.all().delete()

            # 3) Ativo porém com downgrade (não elegível)
            c3 = ContratoM10.objects.create(
                venda=self.venda_base,
                numero_contrato=f'C-{idx}-3',
                cliente_nome=f'Cliente Downgrade {idx}',
                data_instalacao=date(ano, mes, 12),
                plano_original='NIO 600MB',
                plano_atual='NIO 300MB',
                status_contrato='ATIVO',
                teve_downgrade=True,
                status_fatura_fpd='Paga',
                empresa=self.empresa,
            )
            c3.faturas.all().update(status='PAGO')

            # 4) Cancelado (não ativo, não elegível)
            ContratoM10.objects.create(
                venda=self.venda_base,
                numero_contrato=f'C-{idx}-4',
                cliente_nome=f'Cliente Cancelado {idx}',
                data_instalacao=date(ano, mes, 15),
                plano_original='NIO 600MB',
                plano_atual='NIO 600MB',
                status_contrato='CANCELADO',
                teve_downgrade=False,
                empresa=self.empresa,
            )
        return safra

    def _criar_venda_fila_auditoria(self, idx: int) -> Venda:
        cliente = Cliente.objects.create(
            nome_razao_social=f'Cliente Auditoria {idx:02d}',
            cpf_cnpj=f'{idx:011d}',
            empresa=self.empresa,
        )
        return Venda.objects.create(
            cliente=cliente,
            vendedor=self.user_bo,
            plano=self.plano,
            forma_pagamento=self.forma,
            status_tratamento=self.st_trat_aberto if idx % 2 == 0 else self.st_trat_analise,
            auditor_atual=self.user_bo if idx % 3 == 0 else None,
            ordem_servico=f'OS-{idx:05d}',
            telefone1=f'1199999{idx:04d}',
            biometria_aprovada=(idx % 2 == 0),
            tem_fixo=(idx % 2 == 1),
            tem_portabilidade_fixo=False,
            ativo=True,
            empresa=self.empresa,
        )

    def test_safras_m10_sem_n_plus_1_e_contrato_preservado(self):
        client = self._client_para(self.user_dir)
        for i in range(1, 3):
            self._criar_safra_com_contratos(2025, i, i)

        with CaptureQueriesContext(connection) as ctx_2:
            r2 = client.get('/api/bonus-m10/safras/')
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(len(r2.data), 2)
        for item in r2.data:
            self.assertEqual(item['total_instalados'], 4)
            self.assertEqual(item['total_ativos'], 3)
            self.assertEqual(item['total_elegivel_bonus'], 2)
            self.assertEqual(item['valor_bonus_total'], 300.0)
            self.assertIn('mes_referencia_formatado', item)

        # Escala de 2 para 10 safras (40 contratos): número de queries deve permanecer idêntico!
        for i in range(3, 11):
            self._criar_safra_com_contratos(2025, i, i)

        with self.assertNumQueries(len(ctx_2)):
            r10 = client.get('/api/bonus-m10/safras/')
        self.assertEqual(r10.status_code, 200)
        self.assertEqual(len(r10.data), 10)
        self.assertEqual(r10.data[0]['mes_referencia'], '2025-10-01')
        self.assertEqual(r10.data[0]['mes_referencia_formatado'], 'Outubro/2025')
        for item in r10.data:
            self.assertEqual(item['total_instalados'], 4)
            self.assertEqual(item['total_ativos'], 3)
            self.assertEqual(item['total_elegivel_bonus'], 2)
            self.assertEqual(item['valor_bonus_total'], 300.0)

        # Usuário sem Diretoria/Admin não enxerga valor_bonus_total
        client_bo = self._client_para(self.user_bo)
        r_bo = client_bo.get('/api/bonus-m10/safras/')
        self.assertEqual(r_bo.status_code, 200)
        self.assertEqual(r_bo.data[0]['valor_bonus_total'], 0)
        self.assertEqual(r_bo.data[0]['total_elegivel_bonus'], 2)

    def test_pendentes_auditoria_modo_enxuto_sem_n_plus_1_e_retrocompativel(self):
        client = self._client_para(self.user_dir)
        for i in range(1, 3):
            self._criar_venda_fila_auditoria(i)

        url_enxuto = '/api/crm/vendas/pendentes_auditoria/?modo=auditoria_fila'
        with CaptureQueriesContext(connection) as ctx_2:
            r2 = client.get(url_enxuto)
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.data['count'], 2)
        self.assertEqual(len(r2.data['results']), 2)
        self.assertIn('contagem_status', r2.data)

        campos_esperados = {
            'id',
            'data_criacao',
            'cliente_nome_razao_social',
            'cliente_cpf_cnpj',
            'telefone1',
            'ordem_servico',
            'plano_nome',
            'vendedor_nome',
            'status_tratamento',
            'status_tratamento_nome',
            'auditor_atual_id',
            'auditor_atual_nome',
            'biometria_aprovada',
            'tem_fixo',
            'tem_portabilidade_fixo',
        }
        primeiro = r2.data['results'][0]
        self.assertEqual(set(primeiro.keys()), campos_esperados)
        self.assertNotIn('classificacao_mei', primeiro)
        self.assertNotIn('cidade_oferta_especial', primeiro)

        # Escala de 2 para 10 vendas na fila: número de queries permanece constante!
        for i in range(3, 11):
            self._criar_venda_fila_auditoria(i)

        with self.assertNumQueries(len(ctx_2)):
            r10 = client.get(url_enxuto)
        self.assertEqual(r10.status_code, 200)
        self.assertEqual(r10.data['count'], 10)
        self.assertEqual(len(r10.data['results']), 10)

        # Retrocompatibilidade sem `modo`: devolve serializer completo e executa >= queries do enxuto
        with CaptureQueriesContext(connection) as ctx_legado:
            r_legado = client.get('/api/crm/vendas/pendentes_auditoria/')
        self.assertEqual(r_legado.status_code, 200)
        self.assertEqual(r_legado.data['count'], 10)
        self.assertIn('cidade_oferta_especial', r_legado.data['results'][0])
        self.assertLess(len(ctx_2), len(ctx_legado))

    def test_clientes_paginacao_page_size_e_search(self):
        from django.contrib.auth.models import Permission
        from django.contrib.contenttypes.models import ContentType

        ct_cliente = ContentType.objects.get_for_model(Cliente)
        perm_view = Permission.objects.get(content_type=ct_cliente, codename='view_cliente')
        self.user_dir.user_permissions.add(perm_view)

        client = self._client_para(self.user_dir)
        for i in range(1, 8):
            c = Cliente.objects.create(
                nome_razao_social=f'Cliente Paginado {i:02d}',
                cpf_cnpj=f'123456789{i:02d}',
                empresa=self.empresa,
            )
            Venda.objects.create(
                cliente=c,
                vendedor=self.user_bo,
                plano=self.plano,
                forma_pagamento=self.forma,
                status_tratamento=self.st_trat_aberto,
                ativo=True,
                empresa=self.empresa,
            )

        r_p1 = client.get('/api/crm/clientes/?page=1&page_size=3')
        self.assertEqual(r_p1.status_code, 200)
        # 7 criados no teste + 1 cliente_base de setUpTestData = 8
        self.assertEqual(r_p1.data['count'], 8)
        self.assertEqual(len(r_p1.data['results']), 3)
        self.assertIsNotNone(r_p1.data['next'])

        r_search = client.get('/api/crm/clientes/?page=1&page_size=50&search=Paginado+05')
        self.assertEqual(r_search.status_code, 200)
        self.assertEqual(r_search.data['count'], 1)
        self.assertEqual(r_search.data['results'][0]['nome_razao_social'], 'Cliente Paginado 05')
