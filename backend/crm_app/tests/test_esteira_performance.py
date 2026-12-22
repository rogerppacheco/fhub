from datetime import date, timedelta
from decimal import Decimal
from unittest.mock import patch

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
    FormaPagamento,
    MotivoPendencia,
    Operadora,
    Plano,
    StatusAgendamento,
    StatusCRM,
    Venda,
)
from tenants.models import Empresa
from usuarios.models import Perfil, Usuario


class EsteiraPerformanceTests(TestCase):
    """Testes de performance SQL e contratos da Esteira (modo=esteira_tabela, contadores e reagendar-cliente)."""

    @classmethod
    def setUpTestData(cls):
        cls.empresa = Empresa.objects.create(
            nome='Empresa Esteira Perf',
            slug='empresa-esteira-perf',
            ativo=True,
        )
        cls.plano_billing = PlanoBilling.objects.create(
            nome='Plano Billing Est',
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
        cls.perfil_bo, _ = Perfil.objects.get_or_create(
            nome='BackOffice', defaults={'cod_perfil': 'BO'}
        )
        cls.grupo_bo, _ = Group.objects.get_or_create(name='BackOffice')
        cls.user = Usuario.objects.create_user(
            username='bo.esteira',
            first_name='Carla',
            password='x',
            empresa=cls.empresa,
            perfil=cls.perfil_bo,
            is_active=True,
        )
        cls.user.groups.add(cls.grupo_bo)

        cls.operadora = Operadora.objects.create(nome='Nio Fibra', empresa=cls.empresa)
        cls.plano = Plano.objects.create(
            nome='NIO SUPER 800MB',
            valor=Decimal('119.90'),
            operadora=cls.operadora,
            ativo=True,
            empresa=cls.empresa,
        )
        cls.forma = FormaPagamento.objects.create(
            nome='BOLETO', ativo=True, empresa=cls.empresa
        )
        cls.st_trat, _ = StatusCRM.objects.get_or_create(
            nome='CADASTRADA', tipo='Tratamento', empresa=cls.empresa
        )
        cls.st_agendado, _ = StatusCRM.objects.get_or_create(
            nome='AGENDADO',
            tipo='Esteira',
            empresa=cls.empresa,
            defaults={'estado': 'ABERTO'},
        )
        cls.st_pendente, _ = StatusCRM.objects.get_or_create(
            nome='PENDENTE',
            tipo='Esteira',
            empresa=cls.empresa,
            defaults={'estado': 'ABERTO'},
        )
        cls.motivo_cli = MotivoPendencia.objects.create(
            nome='7029 - Cliente ausente',
            tipo_pendencia='CLIENTE',
            empresa=cls.empresa,
        )
        cls.st_ag_conf = StatusAgendamento.objects.create(
            nome='Confirmado', ordem=1, cor='#16a34a', empresa=cls.empresa
        )

        # Cria 12 vendas (8 agendadas, 4 pendentes) para garantir ausência de N+1
        for i in range(12):
            cli = Cliente.objects.create(
                nome_razao_social=f'Cliente Esteira {i}',
                cpf_cnpj=f'123456789{i:02d}',
                empresa=cls.empresa,
            )
            eh_pend = i >= 8
            Venda.objects.create(
                empresa=cls.empresa,
                vendedor=cls.user,
                cliente=cli,
                plano=cls.plano,
                forma_pagamento=cls.forma,
                status_tratamento=cls.st_trat,
                status_esteira=cls.st_pendente if eh_pend else cls.st_agendado,
                motivo_pendencia=cls.motivo_cli if eh_pend else None,
                status_agendamento=None if eh_pend else cls.st_ag_conf,
                ordem_servico=f'125749{i:02d}',
                data_agendamento=date(2026, 12, 22 + (i % 2)),
                periodo_agendamento='MANHA' if i % 2 == 0 else 'TARDE',
                telefone1=f'219999900{i:02d}' if i != 11 else '',
                logradouro='Rua Teste',
                numero_residencia=str(100 + i),
                bairro='Centro',
                cidade='Rio de Janeiro',
                estado='RJ',
                cep='20040020',
                observacoes=f'Obs venda {i}',
            )

    def _client(self):
        client = APIClient()
        token = str(AccessToken.for_user(self.user))
        client.credentials(
            HTTP_AUTHORIZATION=f'Bearer {token}',
            HTTP_X_TENANT_SLUG=self.empresa.slug,
        )
        return client

    def test_modo_esteira_tabela_enxuto_e_menos_queries_que_padrao(self):
        client = self._client()

        with CaptureQueriesContext(connection) as ctx_padrao:
            r_padrao = client.get('/api/crm/vendas/?flow=esteira&page=1&page_size=50')
        self.assertEqual(r_padrao.status_code, 200)

        with CaptureQueriesContext(connection) as ctx_leve:
            r_leve = client.get(
                '/api/crm/vendas/?flow=esteira&modo=esteira_tabela&page=1&page_size=50'
            )
        self.assertEqual(r_leve.status_code, 200)

        # modo=esteira_tabela poupa pelo menos a query de carregar_cidades_oferta_especial
        self.assertLess(len(ctx_leve), len(ctx_padrao))

        # Trava limite de queries constante independente do número de linhas (12 vendas -> zero N+1)
        with self.assertNumQueries(len(ctx_leve)):
            r_check = client.get(
                '/api/crm/vendas/?flow=esteira&modo=esteira_tabela&page=1&page_size=50'
            )
        self.assertEqual(r_check.status_code, 200)

        results = r_leve.data['results']
        self.assertEqual(len(results), 12)
        primeiro = results[0]
        # Contém observacoes (necessário para modais) e não contém campos pesados de MEI/BTU
        self.assertIn('observacoes', primeiro)
        self.assertTrue(primeiro['observacoes'].startswith('Obs venda '))
        self.assertNotIn('classificacao_mei', primeiro)
        self.assertNotIn('cidade_oferta_especial', primeiro)
        self.assertNotIn('adiantamento_sabado_valor', primeiro)
        self.assertLess(len(primeiro.keys()), 40)

    def test_esteira_contadores_consolidado_e_sem_joins_desnecessarios(self):
        client = self._client()

        with CaptureQueriesContext(connection) as ctx:
            resp = client.get('/api/crm/vendas/esteira-contadores/')
        self.assertEqual(resp.status_code, 200)
        data = resp.data

        self.assertEqual(data['todos'], 12)
        self.assertEqual(data['agendados'], 8)
        self.assertEqual(data['pendentes'], 4)
        self.assertEqual(data['sem_motivo_pendentes'], 0)
        self.assertEqual(len(data['motivos_pendentes']), 1)
        self.assertEqual(data['motivos_pendentes'][0]['count'], 4)
        self.assertEqual(sum(data['datas'].values()), 8)

        # Garante que os queries de agregação não fazem JOIN com auditor_atual/forma_pagamento
        sqls_agreg = [q['sql'] for q in ctx if 'COUNT(' in q['sql'].upper()]
        self.assertGreaterEqual(len(sqls_agreg), 1)
        for sql in sqls_agreg:
            self.assertNotIn('forma_pagamento', sql.lower())
            self.assertNotIn('auditor_atual', sql.lower())

        # Número total de queries de agregação consolidado: 7 (era 11 antes da consolidação)
        self.assertLessEqual(len(sqls_agreg), 7)

        # assertNumQueries determinístico
        with self.assertNumQueries(len(ctx)):
            r2 = client.get('/api/crm/vendas/esteira-contadores/')
        self.assertEqual(r2.status_code, 200)

    def test_reagendar_cliente_lote_previa_e_confirmacao_no_body(self):
        client = self._client()

        # Prévia (confirmar=false no body)
        r_prev = client.post(
            '/api/crm/vendas/reagendar-cliente-lote/?status=PENDEN',
            data={'confirmar': False},
            format='json',
        )
        self.assertEqual(r_prev.status_code, 200)
        self.assertEqual(r_prev.data['total'], 4)
        self.assertEqual(r_prev.data['sem_telefone'], 1)
        self.assertEqual(r_prev.data['a_enviar'], 3)
        self.assertNotIn('iniciado', r_prev.data)

        # Confirmação real (confirmar=true no body JSON)
        with patch(
            'crm_app.esteira_reagendar_cliente_service.disparar_lote_em_background'
        ) as mock_disp:
            r_ok = client.post(
                '/api/crm/vendas/reagendar-cliente-lote/?status=PENDEN',
                data={'confirmar': True},
                format='json',
            )
        self.assertEqual(r_ok.status_code, 200)
        self.assertTrue(r_ok.data['iniciado'])
        self.assertEqual(r_ok.data['a_enviar'], 3)
        mock_disp.assert_called_once()
        self.assertEqual(len(mock_disp.call_args[0][0]), 3)
