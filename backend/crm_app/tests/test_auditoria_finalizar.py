from datetime import timedelta
from decimal import Decimal

from django.contrib.auth.models import Group
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from billing.models import Assinatura, Plano as PlanoBilling
from crm_app.models import Cliente, FormaPagamento, Operadora, Plano, StatusCRM, Venda
from tenants.models import Empresa
from usuarios.models import Perfil, Usuario


class FinalizarAuditoriaTests(TestCase):
    """Testes para finalizar_auditoria com StatusCRM real, AGUARDANDO PAGAMENTO, Fixo/Portabilidade e DACC."""

    @classmethod
    def setUpTestData(cls):
        cls.empresa = Empresa.objects.create(
            nome='Empresa Auditoria Fin',
            slug='empresa-auditoria-fin',
            ativo=True,
        )
        cls.plano_billing = PlanoBilling.objects.create(
            nome='Plano Billing Aud',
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
        cls.auditor = Usuario.objects.create_user(
            username='bo.auditor',
            first_name='Ana',
            password='x',
            empresa=cls.empresa,
            perfil=cls.perfil_bo,
            is_active=True,
        )
        cls.auditor.groups.add(cls.grupo_bo)

        cls.operadora = Operadora.objects.create(nome='Nio Fibra', empresa=cls.empresa)
        cls.plano1 = Plano.objects.create(
            nome='Fibra 500M', valor=Decimal('99.90'), operadora=cls.operadora, ativo=True, empresa=cls.empresa
        )
        cls.plano2 = Plano.objects.create(
            nome='Fibra 1G', valor=Decimal('149.90'), operadora=cls.operadora, ativo=True, empresa=cls.empresa
        )
        cls.pagto_dacc = FormaPagamento.objects.create(nome='DÉBITO EM CONTA (DACC)', ativo=True, empresa=cls.empresa)
        cls.pagto_boleto = FormaPagamento.objects.create(nome='BOLETO', ativo=True, empresa=cls.empresa)

        cls.st_em_analise, _ = StatusCRM.objects.get_or_create(
            nome='EM ANALISE', tipo='Tratamento', empresa=cls.empresa
        )
        cls.st_auditada, _ = StatusCRM.objects.get_or_create(
            nome='AUDITADA', tipo='Tratamento', empresa=cls.empresa
        )
        cls.st_cadastrada, _ = StatusCRM.objects.get_or_create(
            nome='CADASTRADA', tipo='Tratamento', empresa=cls.empresa
        )
        cls.st_aguard_pagto, _ = StatusCRM.objects.get_or_create(
            nome='AGUARDANDO PAGAMENTO', tipo='Tratamento', empresa=cls.empresa
        )
        cls.st_desistiu, _ = StatusCRM.objects.get_or_create(
            nome='CLIENTE DESISTIU', tipo='Tratamento', empresa=cls.empresa
        )
        StatusCRM.objects.get_or_create(nome='AGENDADO', tipo='Esteira', empresa=cls.empresa)

    def setUp(self):
        self.client = APIClient()
        token = str(AccessToken.for_user(self.auditor))
        self.headers = {
            'HTTP_AUTHORIZATION': f'Bearer {token}',
            'HTTP_X_TENANT_SLUG': self.empresa.slug,
        }
        self.cliente = Cliente.objects.create(
            cpf_cnpj='12345678909',
            nome_razao_social='MARIA AUDITORIA',
            email='maria@example.com',
            empresa=self.empresa,
        )
        self.venda = Venda.objects.create(
            cliente=self.cliente,
            vendedor=self.auditor,
            plano=self.plano1,
            forma_pagamento=self.pagto_boleto,
            status_tratamento=self.st_em_analise,
            telefone1='(31) 99999-1111',
            telefone2='(31) 98888-2222',
            empresa=self.empresa,
        )

    def test_reprovar_por_id_real_de_status_crm(self):
        resp = self.client.post(
            f'/api/crm/vendas/{self.venda.id}/finalizar_auditoria/',
            {
                'status': self.st_desistiu.id,
                'observacoes': 'Cliente informou desistência na ligação.',
                'dados_atualizados': {'nome_mae': 'JOSEFA DA SILVA'},
            },
            format='json',
            **self.headers,
        )
        self.assertEqual(resp.status_code, 200, resp.content)
        self.venda.refresh_from_db()
        self.assertEqual(self.venda.status_tratamento_id, self.st_desistiu.id)
        self.assertEqual(self.venda.nome_mae, 'JOSEFA DA SILVA')

    def test_aguardando_pagamento_exige_os_data_e_turno(self):
        # Sem O.S. -> 400
        resp_sem_os = self.client.post(
            f'/api/crm/vendas/{self.venda.id}/finalizar_auditoria/',
            {'status': self.st_aguard_pagto.id, 'observacoes': 'Link enviado'},
            format='json',
            **self.headers,
        )
        self.assertEqual(resp_sem_os.status_code, 400, resp_sem_os.content)

        # Com O.S. mas sem Data/Turno -> 400
        resp_sem_data = self.client.post(
            f'/api/crm/vendas/{self.venda.id}/finalizar_auditoria/',
            {
                'status': self.st_aguard_pagto.id,
                'dados_atualizados': {'ordem_servico': '12345678'},
            },
            format='json',
            **self.headers,
        )
        self.assertEqual(resp_sem_data.status_code, 400, resp_sem_data.content)

        # Com O.S., Data e Turno válidos -> 200
        resp_ok = self.client.post(
            f'/api/crm/vendas/{self.venda.id}/finalizar_auditoria/',
            {
                'status': self.st_aguard_pagto.id,
                'observacoes': 'Aguardando cartão',
                'dados_atualizados': {
                    'ordem_servico': '12345678',
                    'data_agendamento': '2026-12-23',
                    'periodo_agendamento': 'MANHA',
                },
            },
            format='json',
            **self.headers,
        )
        self.assertEqual(resp_ok.status_code, 200, resp_ok.content)
        self.venda.refresh_from_db()
        self.assertEqual(self.venda.status_tratamento_id, self.st_aguard_pagto.id)
        self.assertEqual(self.venda.ordem_servico, '12345678')

    def test_cadastrada_salva_plano_dacc_fixo_portabilidade_e_valida_os(self):
        # O.S. inválida -> 400
        resp_os_bad = self.client.post(
            f'/api/crm/vendas/{self.venda.id}/finalizar_auditoria/',
            {
                'status': 'CADASTRADA',
                'dados_atualizados': {'ordem_servico': '123'},
            },
            format='json',
            **self.headers,
        )
        self.assertEqual(resp_os_bad.status_code, 400)

        # Portabilidade sem número -> 400
        resp_port_bad = self.client.post(
            f'/api/crm/vendas/{self.venda.id}/finalizar_auditoria/',
            {
                'status': 'CADASTRADA',
                'dados_atualizados': {
                    'ordem_servico': '4-212051254235',
                    'tem_fixo': True,
                    'tem_portabilidade_fixo': True,
                    'numero_fixo_portabilidade': '',
                },
            },
            format='json',
            **self.headers,
        )
        self.assertEqual(resp_port_bad.status_code, 400)

        # Completo e válido -> 200
        resp_ok = self.client.post(
            f'/api/crm/vendas/{self.venda.id}/finalizar_auditoria/',
            {
                'status': 'CADASTRADA',
                'observacoes': 'Aprovada no script',
                'dados_atualizados': {
                    'ordem_servico': '4-212051254235',
                    'data_agendamento': '2026-12-24',
                    'periodo_agendamento': 'TARDE',
                    'plano': self.plano2.id,
                    'forma_pagamento': self.pagto_dacc.id,
                    'tem_fixo': True,
                    'tem_portabilidade_fixo': True,
                    'numero_fixo_portabilidade': '(31) 3333-4444',
                    'banco_dacc': 'ITAU',
                    'agencia_dacc': '1234',
                    'conta_dacc': '56789',
                    'digito_dacc': '0',
                },
            },
            format='json',
            **self.headers,
        )
        self.assertEqual(resp_ok.status_code, 200, resp_ok.content)
        self.venda.refresh_from_db()
        self.assertEqual(self.venda.status_tratamento_id, self.st_cadastrada.id)
        self.assertEqual(self.venda.plano_id, self.plano2.id)
        self.assertEqual(self.venda.forma_pagamento_id, self.pagto_dacc.id)
        self.assertTrue(self.venda.tem_fixo)
        self.assertTrue(self.venda.tem_portabilidade_fixo)
        self.assertEqual(self.venda.numero_fixo_portabilidade, '(31) 3333-4444')
        self.assertEqual(self.venda.banco_dacc, 'ITAU')
        self.assertEqual(self.venda.agencia_dacc, '1234')
        self.assertEqual(self.venda.conta_dacc, '56789')
        self.assertEqual(self.venda.digito_dacc, '0')

        # Detail expõe campos DACC e portabilidade
        det = self.client.get(f'/api/crm/vendas/{self.venda.id}/', **self.headers)
        self.assertEqual(det.status_code, 200)
        self.assertEqual(det.data['banco_dacc'], 'ITAU')
        self.assertEqual(det.data['numero_fixo_portabilidade'], '(31) 3333-4444')

    def test_so_auditar_salva_edicoes_do_script(self):
        resp = self.client.post(
            f'/api/crm/vendas/{self.venda.id}/finalizar_auditoria/',
            {
                'status': 'AUDITADA',
                'observacoes': 'Auditoria conferida 6/6',
                'dados_atualizados': {'ponto_referencia': 'AO LADO DA PADARIA'},
            },
            format='json',
            **self.headers,
        )
        self.assertEqual(resp.status_code, 200, resp.content)
        self.venda.refresh_from_db()
        self.assertEqual(self.venda.status_tratamento_id, self.st_auditada.id)
        self.assertEqual(self.venda.ponto_referencia, 'AO LADO DA PADARIA')
