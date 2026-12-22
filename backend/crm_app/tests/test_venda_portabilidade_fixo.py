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


class VendaPortabilidadeFixoTests(TestCase):
    """Testes de regra de negócio para Telefone Fixo e Portabilidade de Fixo."""

    @classmethod
    def setUpTestData(cls):
        cls.empresa = Empresa.objects.create(
            nome='Empresa Portabilidade',
            slug='empresa-portabilidade',
            ativo=True,
        )
        cls.plano_billing = PlanoBilling.objects.create(
            nome='Plano Teste Portabilidade',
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
        cls.perfil_adm, _ = Perfil.objects.get_or_create(
            nome='Admin', defaults={'cod_perfil': 'ADM'}
        )
        cls.grupo_adm, _ = Group.objects.get_or_create(name='Admin')
        cls.usuario = Usuario.objects.create_user(
            username='admin.portabilidade',
            password='x',
            empresa=cls.empresa,
            perfil=cls.perfil_adm,
            is_active=True,
        )
        cls.usuario.groups.add(cls.grupo_adm)

        cls.operadora = Operadora.objects.create(nome='Operadora Port', empresa=cls.empresa)
        cls.plano = Plano.objects.create(
            nome='Fibra 500 Mega',
            valor=Decimal('109.90'),
            operadora=cls.operadora,
            ativo=True,
            empresa=cls.empresa,
        )
        cls.forma_pagto = FormaPagamento.objects.create(
            nome='Boleto',
            ativo=True,
            empresa=cls.empresa,
        )
        StatusCRM.objects.get_or_create(
            nome='EM ANALISE', tipo='Tratamento', empresa=cls.empresa
        )
        StatusCRM.objects.get_or_create(
            nome='AGUARDANDO', tipo='Esteira', empresa=cls.empresa
        )

    def setUp(self):
        self.client = APIClient()
        token = str(AccessToken.for_user(self.usuario))
        self.headers = {
            'HTTP_AUTHORIZATION': f'Bearer {token}',
            'HTTP_X_TENANT_SLUG': self.empresa.slug,
        }

    def _payload_base(self, **overrides):
        dados = {
            'cliente_cpf_cnpj': '12345678909',
            'cliente_nome_razao_social': 'MARIA DA SILVA',
            'cliente_email': 'maria@example.com',
            'telefone1': '(31) 99999-1111',
            'telefone2': '(31) 98888-2222',
            'forma_entrada': 'APP',
            'tem_fixo': False,
            'tem_portabilidade_fixo': False,
            'numero_fixo_portabilidade': '',
        }
        dados.update(overrides)
        return dados

    def test_criar_venda_sem_app_com_fixo_e_portabilidade_valida(self):
        payload = self._payload_base(
            forma_entrada='SEM_APP',
            plano=self.plano.id,
            forma_pagamento=self.forma_pagto.id,
            cep='30130-110',
            logradouro='AV AFONSO PENA',
            numero_residencia='100',
            bairro='CENTRO',
            cidade='BELO HORIZONTE',
            estado='MG',
            ponto_referencia='PRACA SETE',
            tem_fixo=True,
            tem_portabilidade_fixo=True,
            numero_fixo_portabilidade='(31) 3333-4444',
        )
        resp = self.client.post('/api/crm/vendas/', payload, format='json', **self.headers)
        self.assertEqual(resp.status_code, 201, resp.content)
        venda = Venda._base_manager.get(pk=resp.data['id'])
        self.assertEqual(venda.forma_entrada, 'SEM_APP')
        self.assertTrue(venda.tem_fixo)
        self.assertTrue(venda.tem_portabilidade_fixo)
        self.assertEqual(venda.numero_fixo_portabilidade, '(31) 3333-4444')

        det = self.client.get(f'/api/crm/vendas/{venda.id}/', **self.headers)
        self.assertEqual(det.status_code, 200)
        self.assertTrue(det.data['tem_fixo'])
        self.assertTrue(det.data['tem_portabilidade_fixo'])
        self.assertEqual(det.data['numero_fixo_portabilidade'], '(31) 3333-4444')

    def test_criar_venda_app_com_portabilidade_sem_numero_retorna_400(self):
        payload = self._payload_base(
            forma_entrada='APP',
            tem_fixo=True,
            tem_portabilidade_fixo=True,
            numero_fixo_portabilidade='',
        )
        resp = self.client.post('/api/crm/vendas/', payload, format='json', **self.headers)
        self.assertEqual(resp.status_code, 400, resp.content)
        self.assertIn('numero_fixo_portabilidade', resp.data)

    def test_numero_portabilidade_ddd_ou_digitos_invalidos_retorna_400(self):
        casos_invalidos = [
            '(55) 3333-4444',   # DDD 55 inválido (código do país)
            '(00) 3333-4444',   # DDD 00 inválido
            '(31) 333-4444',    # 9 dígitos
            '(31) 93333-4444',  # 11 dígitos (celular, não fixo de 10 dígitos)
        ]
        for numero in casos_invalidos:
            with self.subTest(numero=numero):
                payload = self._payload_base(
                    forma_entrada='APP',
                    tem_fixo=True,
                    tem_portabilidade_fixo=True,
                    numero_fixo_portabilidade=numero,
                )
                resp = self.client.post('/api/crm/vendas/', payload, format='json', **self.headers)
                self.assertEqual(resp.status_code, 400, f'Esperado 400 para {numero}: {resp.content}')
                self.assertIn('numero_fixo_portabilidade', resp.data)

    def test_patch_tem_fixo_false_limpa_portabilidade_e_numero(self):
        cliente = Cliente.objects.create(
            cpf_cnpj='98765432100',
            nome_razao_social='JOAO TESTE',
            empresa=self.empresa,
        )
        venda = Venda.objects.create(
            cliente=cliente,
            vendedor=self.usuario,
            forma_entrada='APP',
            telefone1='(31) 99999-1111',
            telefone2='(31) 98888-2222',
            tem_fixo=True,
            tem_portabilidade_fixo=True,
            numero_fixo_portabilidade='(31) 3333-4444',
            empresa=self.empresa,
        )
        resp = self.client.patch(
            f'/api/crm/vendas/{venda.id}/',
            {'tem_fixo': False},
            format='json',
            **self.headers,
        )
        self.assertEqual(resp.status_code, 200, resp.content)
        venda.refresh_from_db()
        self.assertFalse(venda.tem_fixo)
        self.assertFalse(venda.tem_portabilidade_fixo)
        self.assertEqual(venda.numero_fixo_portabilidade, '')

    def test_patch_parcial_apenas_observacoes_preserva_fixo_e_portabilidade(self):
        cliente = Cliente.objects.create(
            cpf_cnpj='11122233344',
            nome_razao_social='CARLOS PARCIAL',
            empresa=self.empresa,
        )
        venda = Venda.objects.create(
            cliente=cliente,
            vendedor=self.usuario,
            forma_entrada='APP',
            telefone1='(31) 99999-1111',
            telefone2='(31) 98888-2222',
            tem_fixo=True,
            tem_portabilidade_fixo=True,
            numero_fixo_portabilidade='(31) 3222-5555',
            empresa=self.empresa,
        )
        resp = self.client.patch(
            f'/api/crm/vendas/{venda.id}/',
            {'observacoes': 'ATUALIZACAO ESTEIRA'},
            format='json',
            **self.headers,
        )
        self.assertEqual(resp.status_code, 200, resp.content)
        venda.refresh_from_db()
        self.assertEqual(venda.observacoes, 'ATUALIZACAO ESTEIRA')
        self.assertTrue(venda.tem_fixo)
        self.assertTrue(venda.tem_portabilidade_fixo)
        self.assertEqual(venda.numero_fixo_portabilidade, '(31) 3222-5555')
