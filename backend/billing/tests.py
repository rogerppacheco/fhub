import json
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db.models import ProtectedError
from django.http import HttpResponse
from django.test import RequestFactory, TestCase
from django.utils import timezone
from rest_framework_simplejwt.tokens import AccessToken

from tenants.matriz import MATRIZ_SLUG, obter_ou_criar_matriz
from tenants.models import Empresa

from .middleware import BillingMiddleware
from .models import Assinatura, Plano
from .services import PLANO_PADRAO_NOME, obter_plano_padrao

Status = Assinatura.Status
Usuario = get_user_model()


def _bearer(usuario):
    """Cabeçalho Authorization com um token JWT de acesso válido para ``usuario``."""
    return {'HTTP_AUTHORIZATION': f'Bearer {AccessToken.for_user(usuario)}'}


class OnboardingAssinaturaTests(TestCase):
    def test_empresa_nova_recebe_assinatura_aguardando_pagamento(self):
        empresa = Empresa.objects.create(nome='Acme', slug='acme')
        assinatura = Assinatura.objects.get(empresa=empresa)
        self.assertEqual(assinatura.status, Status.PENDING_PAYMENT)
        self.assertEqual(assinatura.plano.nome, PLANO_PADRAO_NOME)
        self.assertEqual(assinatura.data_vencimento, timezone.localdate())
        self.assertIsNone(assinatura.gateway_customer_id)
        self.assertTrue(assinatura.bloqueada)
        self.assertEqual(empresa.assinatura, assinatura)

    def test_empresas_novas_compartilham_o_mesmo_plano_padrao(self):
        Empresa.objects.create(nome='Acme', slug='acme')
        Empresa.objects.create(nome='Globex', slug='globex')
        self.assertEqual(Plano.objects.count(), 1)
        self.assertEqual(Assinatura.objects.filter(empresa__slug__in=('acme', 'globex')).count(), 2)

    def test_plano_padrao_existente_e_preservado(self):
        Plano.objects.update_or_create(
            nome=PLANO_PADRAO_NOME,
            defaults={'preco_mensal': Decimal('199.90'), 'max_usuarios': 50},
        )
        plano = obter_plano_padrao()
        self.assertEqual(plano.preco_mensal, Decimal('199.90'))
        self.assertEqual(plano.max_usuarios, 50)
        self.assertEqual(Plano.objects.filter(nome=PLANO_PADRAO_NOME).count(), 1)

    def test_atualizar_empresa_nao_cria_outra_assinatura(self):
        empresa = Empresa.objects.create(nome='Acme', slug='acme')
        empresa.nome = 'Acme S.A.'
        empresa.save()
        self.assertEqual(Assinatura.objects.filter(empresa=empresa).count(), 1)

    def test_plano_em_uso_nao_pode_ser_excluido(self):
        Empresa.objects.create(nome='Acme', slug='acme')
        with self.assertRaises(ProtectedError):
            obter_plano_padrao().delete()


class AssinaturaDaMatrizTests(TestCase):
    """A Empresa Matriz Fhub tem assinatura ativa: não fica atrás do paywall."""

    def test_migracao_deixa_a_matriz_com_assinatura_ativa_no_plano_padrao(self):
        assinatura = Assinatura.objects.get(empresa__slug=MATRIZ_SLUG)
        self.assertEqual(assinatura.status, Status.ACTIVE)
        self.assertEqual(assinatura.plano.nome, PLANO_PADRAO_NOME)
        self.assertFalse(assinatura.bloqueada)

    def test_matriz_recriada_pelo_onboarding_tambem_nasce_ativa(self):
        Empresa.objects.filter(slug=MATRIZ_SLUG).delete()
        matriz = obter_ou_criar_matriz(Empresa)
        self.assertEqual(matriz.assinatura.status, Status.ACTIVE)

    def test_usuario_vinculado_a_matriz_passa_pelo_paywall(self):
        matriz = Empresa.objects.get(slug=MATRIZ_SLUG)
        funcionario = Usuario.objects.create_user(username='func.matriz', password='x', empresa=matriz)
        resposta = self.client.get(
            '/api/v1/qualquer-recurso/', HTTP_X_TENANT_SLUG=MATRIZ_SLUG, **_bearer(funcionario)
        )
        self.assertEqual(resposta.status_code, 404)  # a rota não existe; o paywall não barrou
        # Rota herdada sem slug: vale a Matriz, que é a empresa do próprio usuário.
        self.assertEqual(self.client.get('/api/usuarios/', **_bearer(funcionario)).status_code, 200)


class BillingMiddlewareTests(TestCase):
    ROTA = '/api/v1/qualquer-recurso/'

    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme', slug='acme')

    def setUp(self):
        self.factory = RequestFactory()
        self.chamou_view = False

    def _view(self, request):
        self.chamou_view = True
        return HttpResponse('ok')

    def _chamar(self, path, empresa, usuario=None, **extra):
        if usuario is not None:
            extra.update(_bearer(usuario))
        request = self.factory.get(path, **extra)
        request.empresa = empresa
        return BillingMiddleware(self._view)(request)

    def _definir_status(self, status):
        Assinatura.objects.filter(empresa=self.acme).update(status=status)

    def test_status_bloqueados_retornam_402(self):
        for status in (Status.PENDING_PAYMENT, Status.PAST_DUE, Status.CANCELED):
            with self.subTest(status=status):
                self.chamou_view = False
                self._definir_status(status)
                resposta = self._chamar(self.ROTA, self.acme)
                self.assertEqual(resposta.status_code, 402)
                corpo = json.loads(resposta.content)
                self.assertEqual(corpo['code'], 'payment_required')
                self.assertEqual(corpo['subscription_status'], status)
                self.assertFalse(self.chamou_view)

    def test_status_liberados_passam(self):
        for status in (Status.TRIAL, Status.ACTIVE):
            with self.subTest(status=status):
                self._definir_status(status)
                self.assertEqual(self._chamar(self.ROTA, self.acme).status_code, 200)

    def test_todo_status_fora_dos_liberados_bloqueia(self):
        bloqueados = {status for status in Status.values if Assinatura.status_bloqueia(status)}
        self.assertEqual(bloqueados, {Status.PENDING_PAYMENT, Status.PAST_DUE, Status.CANCELED})
        self.assertTrue(Assinatura.status_bloqueia(None))
        self.assertTrue(Assinatura.status_bloqueia('status_futuro'))

    def test_empresa_sem_assinatura_retorna_402(self):
        Assinatura.objects.filter(empresa=self.acme).delete()
        resposta = self._chamar(self.ROTA, self.acme)
        self.assertEqual(resposta.status_code, 402)
        self.assertIsNone(json.loads(resposta.content)['subscription_status'])
        self.assertFalse(self.chamou_view)

    # --- Isenção da Diretoria (usuários globais) ---

    def test_usuario_global_passa_com_assinatura_bloqueada(self):
        diretoria = Usuario.objects.create_user(username='diretoria', password='x')
        for status in (Status.PENDING_PAYMENT, Status.PAST_DUE, Status.CANCELED):
            with self.subTest(status=status):
                self._definir_status(status)
                self.assertEqual(self._chamar(self.ROTA, self.acme, diretoria).status_code, 200)

    def test_usuario_global_passa_em_empresa_sem_assinatura(self):
        diretoria = Usuario.objects.create_user(username='diretoria', password='x')
        Assinatura.objects.filter(empresa=self.acme).delete()
        self.assertEqual(self._chamar(self.ROTA, self.acme, diretoria).status_code, 200)

    def test_superusuario_vinculado_a_empresa_passa(self):
        root = Usuario.objects.create_superuser(username='root', password='x', empresa=self.acme)
        self.assertEqual(self._chamar(self.ROTA, self.acme, root).status_code, 200)

    def test_usuario_da_empresa_bloqueada_recebe_402(self):
        gestor = Usuario.objects.get(empresa=self.acme)
        self.assertEqual(self._chamar(self.ROTA, self.acme, gestor).status_code, 402)

    def test_token_invalido_nao_isenta(self):
        resposta = self._chamar(self.ROTA, self.acme, HTTP_AUTHORIZATION='Bearer nao-e-um-token')
        self.assertEqual(resposta.status_code, 402)

    def test_assinatura_em_dia_nao_identifica_o_usuario(self):
        gestor = Usuario.objects.get(empresa=self.acme)
        self._definir_status(Status.ACTIVE)
        with self.assertNumQueries(1):  # só a consulta da assinatura
            self.assertEqual(self._chamar(self.ROTA, self.acme, gestor).status_code, 200)

    def test_requisicao_sem_empresa_nao_consulta_assinatura(self):
        with self.assertNumQueries(0):
            resposta = self._chamar(self.ROTA, None)
        self.assertEqual(resposta.status_code, 200)

    def test_rotas_isentas_passam_com_assinatura_bloqueada(self):
        for path in (
            '/api/auth/login/',
            '/api/crm/webhook-whatsapp/',
            '/api/billing/link-pagamento/',
            '/admin/',
            '/health/',
        ):
            with self.subTest(path=path):
                with self.assertNumQueries(0):
                    resposta = self._chamar(path, self.acme)
                self.assertEqual(resposta.status_code, 200)

    # --- Integração com a pilha real de middlewares ---

    def test_integracao_empresa_bloqueada_recebe_402_com_cors(self):
        resposta = self.client.get(
            self.ROTA, HTTP_X_TENANT_SLUG='acme', HTTP_ORIGIN='http://localhost:3000'
        )
        self.assertEqual(resposta.status_code, 402)
        self.assertEqual(resposta.json()['code'], 'payment_required')
        self.assertEqual(resposta.headers['Access-Control-Allow-Origin'], 'http://localhost:3000')

    def test_integracao_bloqueio_vale_para_slug_na_url(self):
        self.assertEqual(self.client.get('/t/acme' + self.ROTA).status_code, 402)

    def test_integracao_empresa_ativa_segue_para_o_roteamento(self):
        self._definir_status(Status.ACTIVE)
        resposta = self.client.get(self.ROTA, HTTP_X_TENANT_SLUG='acme')
        self.assertEqual(resposta.status_code, 404)  # a rota não existe; o paywall não barrou

    def test_integracao_diretoria_passa_pelo_paywall_com_jwt(self):
        diretoria = Usuario.objects.create_user(username='diretoria', password='x')
        resposta = self.client.get(self.ROTA, HTTP_X_TENANT_SLUG='acme', **_bearer(diretoria))
        self.assertEqual(resposta.status_code, 404)  # a rota não existe; o paywall não barrou

    def test_integracao_diretoria_passa_pelo_paywall_com_sessao(self):
        self.client.force_login(Usuario.objects.create_user(username='diretoria', password='x'))
        self.assertEqual(self.client.get('/t/acme' + self.ROTA).status_code, 404)

    def test_integracao_usuario_da_empresa_bloqueada_recebe_402(self):
        gestor = Usuario.objects.get(empresa=self.acme)
        resposta = self.client.get(self.ROTA, HTTP_X_TENANT_SLUG='acme', **_bearer(gestor))
        self.assertEqual(resposta.status_code, 402)
        self.client.force_login(gestor)
        self.assertEqual(self.client.get('/t/acme' + self.ROTA).status_code, 402)

    def test_integracao_omitir_o_slug_nao_escapa_do_paywall(self):
        # Rota herdada, sem slug: vale a empresa do próprio usuário (tenant implícito).
        gestor = Usuario.objects.get(empresa=self.acme)
        resposta = self.client.get('/api/usuarios/', **_bearer(gestor))
        self.assertEqual(resposta.status_code, 402)
        self._definir_status(Status.ACTIVE)
        self.assertEqual(self.client.get('/api/usuarios/', **_bearer(gestor)).status_code, 200)

    def test_integracao_login_e_health_continuam_acessiveis(self):
        self.assertEqual(self.client.get('/t/acme/health/').status_code, 200)
        resposta = self.client.post(
            '/api/auth/login/',
            {'username': 'ninguem', 'password': 'x'},
            content_type='application/json',
            HTTP_X_TENANT_SLUG='acme',
        )
        self.assertNotEqual(resposta.status_code, 402)
