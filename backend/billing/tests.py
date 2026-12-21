import json
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db.models import ProtectedError
from django.http import HttpResponse
from django.test import RequestFactory, TestCase
from django.utils import timezone
from rest_framework_simplejwt.tokens import AccessToken

from tenants.matriz import MATRIZ_SLUG, obter_ou_criar_matriz
from tenants.models import Empresa, PlatformAuditLog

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
        for status in (Status.PENDING_PAYMENT, Status.PAST_DUE, Status.SUSPENDED, Status.CANCELED):
            with self.subTest(status=status):
                self.chamou_view = False
                self._definir_status(status)
                resposta = self._chamar(self.ROTA, self.acme)
                self.assertEqual(resposta.status_code, 402)
                corpo = json.loads(resposta.content)
                self.assertEqual(corpo['code'], 'payment_required')
                self.assertEqual(corpo['subscription_status'], status)
                self.assertEqual(corpo['billing_url'], '/t/acme/meu-plano')
                self.assertFalse(self.chamou_view)

    def test_status_liberados_passam(self):
        for status in (Status.TRIAL, Status.ACTIVE):
            with self.subTest(status=status):
                self._definir_status(status)
                self.assertEqual(self._chamar(self.ROTA, self.acme).status_code, 200)

    def test_todo_status_fora_dos_liberados_bloqueia(self):
        bloqueados = {status for status in Status.values if Assinatura.status_bloqueia(status)}
        self.assertEqual(
            bloqueados,
            {Status.PENDING_PAYMENT, Status.PAST_DUE, Status.SUSPENDED, Status.CANCELED},
        )
        self.assertTrue(Assinatura.status_bloqueia(None))
        self.assertTrue(Assinatura.status_bloqueia('status_futuro'))

    def test_past_due_com_carencia_ativa_libera_e_apos_expirar_bloqueia(self):
        from datetime import timedelta

        Assinatura.objects.filter(empresa=self.acme).update(
            status=Status.PAST_DUE,
            dias_carencia=5,
            past_due_since=timezone.now() - timedelta(days=2),
        )
        self.assertEqual(self._chamar(self.ROTA, self.acme).status_code, 200)

        Assinatura.objects.filter(empresa=self.acme).update(
            past_due_since=timezone.now() - timedelta(days=6),
        )
        resposta = self._chamar(self.ROTA, self.acme)
        self.assertEqual(resposta.status_code, 402)
        self.assertEqual(json.loads(resposta.content)['subscription_status'], Status.PAST_DUE)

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


class PlatformRBACTests(TestCase):
    """Permissões separadas de PLATFORM_ADMIN, PLATFORM_SUPPORT e usuário de tenant."""

    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme Telecom', slug='acme-tel')
        cls.globex = Empresa.objects.create(nome='Globex Fibra', slug='globex-fibra')
        cls.plano_pro = Plano.objects.create(
            nome='Profissional',
            preco_mensal=Decimal('499.90'),
            max_usuarios=50,
            stripe_product_id='prod_pro_123',
            stripe_price_id='price_pro_123',
            features={'whatsapp': True, 'qualidade': True},
            dias_carencia_padrao=5,
        )
        Assinatura.objects.filter(empresa=cls.acme).update(
            plano=cls.plano_pro, status=Status.ACTIVE
        )

        cls.admin = Usuario.objects.create_user(
            username='platform.admin',
            password='x',
            empresa=None,
            platform_role='PLATFORM_ADMIN',
        )
        cls.support = Usuario.objects.create_user(
            username='platform.support',
            password='x',
            empresa=None,
            platform_role='PLATFORM_SUPPORT',
        )
        cls.tenant_user = Usuario.objects.create_user(
            username='vendedor.acme',
            password='x',
            empresa=cls.acme,
        )
        cls.gestor_acme = Usuario.objects.filter(empresa=cls.acme, username__startswith='gestor.').first()

    def test_usuario_de_tenant_nunca_acessa_rotas_platform(self):
        rotas = (
            ('get', '/api/platform/dashboard/'),
            ('get', '/api/platform/tenants/'),
            ('post', '/api/platform/tenants/'),
            ('get', '/api/platform/team/'),
            ('get', '/api/platform/billing/invoices/'),
            ('get', '/api/platform/billing/webhooks/'),
            ('post', '/api/platform/impersonation/start/'),
            ('get', '/api/platform/audit-logs/'),
        )
        for usuario in (self.tenant_user, self.gestor_acme):
            for metodo, rota in rotas:
                with self.subTest(usuario=usuario.username, metodo=metodo, rota=rota):
                    if metodo == 'get':
                        resp = self.client.get(rota, **_bearer(usuario))
                    else:
                        resp = getattr(self.client, metodo)(
                            rota,
                            data=json.dumps({}),
                            content_type='application/json',
                            **_bearer(usuario),
                        )
                    self.assertEqual(resp.status_code, 403, resp.content)

    def test_platform_support_ve_tenants_sem_valores_financeiros_e_nao_acessa_rotas_admin(self):
        resp_tenants = self.client.get('/api/platform/tenants/', **_bearer(self.support))
        self.assertEqual(resp_tenants.status_code, 200)
        acme_data = next(item for item in resp_tenants.json() if item['slug'] == 'acme-tel')
        self.assertNotIn('stripe_customer_id', acme_data)
        self.assertNotIn('preco_mensal', acme_data['assinatura'])
        self.assertEqual(acme_data['assinatura']['status'], Status.ACTIVE)

        for metodo, rota in (
            ('get', '/api/platform/dashboard/'),
            ('post', '/api/platform/tenants/'),
            ('patch', '/api/platform/tenants/acme-tel/'),
            ('post', '/api/platform/tenants/acme-tel/suspend/'),
            ('get', '/api/platform/team/'),
            ('get', '/api/platform/billing/invoices/'),
            ('get', '/api/platform/billing/webhooks/'),
        ):
            with self.subTest(metodo=metodo, rota=rota):
                if metodo == 'get':
                    resp = self.client.get(rota, **_bearer(self.support))
                else:
                    resp = getattr(self.client, metodo)(
                        rota,
                        data=json.dumps({}),
                        content_type='application/json',
                        **_bearer(self.support),
                    )
                self.assertEqual(resp.status_code, 403, resp.content)

    def test_platform_admin_acessa_dashboard_mrr_e_suspende_tenant_com_audit_log(self):
        from tenants.models import PlatformAuditLog

        resp_dash = self.client.get('/api/platform/dashboard/', **_bearer(self.admin))
        self.assertEqual(resp_dash.status_code, 200)
        corpo = resp_dash.json()
        self.assertEqual(Decimal(corpo['mrr']), Decimal('499.90'))
        self.assertGreaterEqual(corpo['tenants']['ativos'], 1)

        resp_suspend = self.client.post(
            '/api/platform/tenants/acme-tel/suspend/',
            content_type='application/json',
            **_bearer(self.admin),
        )
        self.assertEqual(resp_suspend.status_code, 200)
        self.assertEqual(resp_suspend.json()['assinatura']['status'], Status.SUSPENDED)
        self.assertTrue(
            PlatformAuditLog.objects.filter(
                usuario=self.admin, acao='TENANT_SUSPENDED', tenant_alvo=self.acme
            ).exists()
        )

        # Tenant suspenso agora recebe 402 para usuário comum
        resp_bloqueado = self.client.get(
            '/api/crm/vendas/',
            HTTP_X_TENANT_SLUG='acme-tel',
            **_bearer(self.tenant_user),
        )
        self.assertEqual(resp_bloqueado.status_code, 402)
        self.assertEqual(resp_bloqueado.json()['billing_url'], '/t/acme-tel/meu-plano')

        # Mas /api/billing/meu-plano/ segue liberado para regularizar o pagamento
        resp_meu_plano = self.client.get(
            '/api/billing/meu-plano/',
            HTTP_X_TENANT_SLUG='acme-tel',
            **_bearer(self.gestor_acme),
        )
        self.assertEqual(resp_meu_plano.status_code, 200)

    def test_impersonation_suporte_audita_restringe_tenant_e_bloqueia_checkout_portal(self):
        from unittest.mock import patch

        from tenants.models import PlatformAuditLog

        # Suporte inicia impersonation para acme-tel
        resp_start = self.client.post(
            '/api/platform/impersonation/start/',
            data=json.dumps({'tenant_slug': 'acme-tel', 'motivo': 'Chamado #102'}),
            content_type='application/json',
            **_bearer(self.support),
        )
        self.assertEqual(resp_start.status_code, 200, resp_start.content)
        payload_start = resp_start.json()
        self.assertEqual(payload_start['expires_in'], 1800)
        imp_token = payload_start['access']
        imp_header = {'HTTP_AUTHORIZATION': f'Bearer {imp_token}'}

        self.assertTrue(
            PlatformAuditLog.objects.filter(
                usuario=self.support, acao='IMPERSONATION_STARTED', tenant_alvo=self.acme
            ).exists()
        )

        # Sessão mostra impersonation ativo e somente o tenant alvo
        resp_sessao = self.client.get('/api/auth/sessao/', **imp_header)
        self.assertEqual(resp_sessao.status_code, 200)
        self.assertTrue(resp_sessao.json()['impersonation']['ativo'])
        self.assertEqual([e['slug'] for e in resp_sessao.json()['empresas']], ['acme-tel'])

        # Não consegue usar o token de impersonation em outro tenant (globex-fibra)
        resp_outro = self.client.get(
            '/api/billing/meu-plano/',
            HTTP_X_TENANT_SLUG='globex-fibra',
            **imp_header,
        )
        self.assertEqual(resp_outro.status_code, 403)

        # Consegue consultar /api/billing/meu-plano/ do tenant alvo, mas pode_gerenciar_pagamento é False
        resp_plano = self.client.get(
            '/api/billing/meu-plano/',
            HTTP_X_TENANT_SLUG='acme-tel',
            **imp_header,
        )
        self.assertEqual(resp_plano.status_code, 200)
        self.assertFalse(resp_plano.json()['pode_gerenciar_pagamento'])

        # Ajuste #4: PLATFORM_SUPPORT em impersonation recebe HTTP 403 em checkout e portal
        resp_checkout = self.client.post(
            '/api/billing/checkout/',
            data=json.dumps({'plano_id': self.plano_pro.pk}),
            content_type='application/json',
            HTTP_X_TENANT_SLUG='acme-tel',
            **imp_header,
        )
        self.assertEqual(resp_checkout.status_code, 403)

        resp_portal = self.client.post(
            '/api/billing/portal/',
            data=json.dumps({}),
            content_type='application/json',
            HTTP_X_TENANT_SLUG='acme-tel',
            **imp_header,
        )
        self.assertEqual(resp_portal.status_code, 403)

        # Encerramento registra IMPERSONATION_ENDED no PlatformAuditLog
        resp_end = self.client.post(
            '/api/platform/impersonation/end/',
            data=json.dumps({}),
            content_type='application/json',
            **imp_header,
        )
        self.assertEqual(resp_end.status_code, 200)
        self.assertTrue(
            PlatformAuditLog.objects.filter(
                usuario=self.support, acao='IMPERSONATION_ENDED', tenant_alvo=self.acme
            ).exists()
        )

        # Contraste: gestor da empresa consegue criar checkout via gateway (mockado)
        with patch('billing.views.get_payment_gateway') as mock_gw:
            mock_gw.return_value.create_checkout_session.return_value = {
                'id': 'cs_test_1',
                'url': 'https://checkout.stripe.com/c/pay/cs_test_1',
            }
            resp_ok = self.client.post(
                '/api/billing/checkout/',
                data=json.dumps({'plano_id': self.plano_pro.pk}),
                content_type='application/json',
                HTTP_X_TENANT_SLUG='acme-tel',
                **_bearer(self.gestor_acme),
            )
            self.assertEqual(resp_ok.status_code, 200)
            self.assertEqual(resp_ok.json()['session_id'], 'cs_test_1')


class StripeWebhookIdempotencyTests(TestCase):
    """Processamento atômico e idempotente dos webhooks Stripe com mock de construct_event."""

    WEBHOOK_URL = '/api/billing/webhooks/stripe/'

    @classmethod
    def setUpTestData(cls):
        cls.empresa = Empresa.objects.create(nome='Telecom Sul', slug='telecom-sul')
        cls.plano = Plano.objects.create(
            nome='Enterprise',
            preco_mensal=Decimal('990.00'),
            max_usuarios=200,
            stripe_product_id='prod_ent_1',
            stripe_price_id='price_ent_1',
            dias_carencia_padrao=3,
        )

    def _post_webhook(self, payload_dict, sig='t=123,v1=valid'):
        return self.client.post(
            self.WEBHOOK_URL,
            data=json.dumps(payload_dict),
            content_type='application/json',
            HTTP_STRIPE_SIGNATURE=sig,
        )

    def test_assinatura_invalida_retorna_400(self):
        from unittest.mock import patch

        import stripe
        from django.test import override_settings

        with override_settings(STRIPE_WEBHOOK_SECRET='whsec_test_123'):
            with patch(
                'stripe.Webhook.construct_event',
                side_effect=stripe.error.SignatureVerificationError('bad sig', 'sig'),
            ):
                resp = self._post_webhook({'id': 'evt_bad'}, sig='invalid')
                self.assertEqual(resp.status_code, 400)

    def test_ciclo_completo_checkout_invoice_paid_failed_deleted_e_idempotencia(self):
        from unittest.mock import patch

        from django.test import override_settings

        from .models import FaturaSaaS, WebhookEventLog

        with override_settings(STRIPE_WEBHOOK_SECRET='whsec_test_123'):
            # 1) checkout.session.completed -> vincula subscription e ativa tenant
            evt_checkout = {
                'id': 'evt_checkout_001',
                'type': 'checkout.session.completed',
                'data': {
                    'object': {
                        'id': 'cs_test_001',
                        'customer': 'cus_sul_001',
                        'subscription': 'sub_sul_001',
                        'metadata': {
                            'empresa_id': str(self.empresa.pk),
                            'plano_id': str(self.plano.pk),
                        },
                    }
                },
            }
            with patch('stripe.Webhook.construct_event', return_value=evt_checkout):
                r1 = self._post_webhook(evt_checkout)
                self.assertEqual(r1.status_code, 200, r1.content)
                self.assertFalse(r1.json()['already_processed'])

                # Reenvio duplicado do mesmo event_id deve ser idempotente
                r1_dup = self._post_webhook(evt_checkout)
                self.assertEqual(r1_dup.status_code, 200)
                self.assertTrue(r1_dup.json()['already_processed'])

            self.assertEqual(WebhookEventLog.objects.filter(event_id='evt_checkout_001').count(), 1)
            assinatura = Assinatura.objects.get(empresa=self.empresa)
            self.empresa.refresh_from_db()
            self.assertEqual(assinatura.status, Status.ACTIVE)
            self.assertEqual(assinatura.stripe_customer_id, 'cus_sul_001')
            self.assertEqual(assinatura.stripe_subscription_id, 'sub_sul_001')
            self.assertEqual(assinatura.plano_id, self.plano.pk)
            self.assertEqual(self.empresa.status, Empresa.Status.ACTIVE)

            # 2) invoice.paid -> cria FaturaSaaS PAID e atualiza current_period_end
            evt_paid = {
                'id': 'evt_inv_paid_001',
                'type': 'invoice.paid',
                'data': {
                    'object': {
                        'id': 'in_001',
                        'customer': 'cus_sul_001',
                        'subscription': 'sub_sul_001',
                        'status': 'paid',
                        'amount_paid': 99000,
                        'currency': 'brl',
                        'period_end': 1800000000,
                        'hosted_invoice_url': 'https://invoice.stripe.com/i/in_001',
                        'invoice_pdf': 'https://invoice.stripe.com/i/in_001/pdf',
                    }
                },
            }
            with patch('stripe.Webhook.construct_event', return_value=evt_paid):
                r2 = self._post_webhook(evt_paid)
                self.assertEqual(r2.status_code, 200, r2.content)

            fatura = FaturaSaaS.objects.get(stripe_invoice_id='in_001')
            self.assertEqual(fatura.status, FaturaSaaS.Status.PAID)
            self.assertEqual(fatura.valor, Decimal('990.00'))
            self.assertEqual(fatura.invoice_pdf, 'https://invoice.stripe.com/i/in_001/pdf')
            assinatura.refresh_from_db()
            self.assertIsNotNone(assinatura.current_period_end)
            self.assertEqual(assinatura.status, Status.ACTIVE)

            # 3) invoice.payment_failed -> cria FaturaSaaS OPEN e move para PAST_DUE
            evt_failed = {
                'id': 'evt_inv_fail_002',
                'type': 'invoice.payment_failed',
                'data': {
                    'object': {
                        'id': 'in_002',
                        'customer': 'cus_sul_001',
                        'subscription': 'sub_sul_001',
                        'status': 'open',
                        'amount_due': 99000,
                        'currency': 'brl',
                        'hosted_invoice_url': 'https://invoice.stripe.com/i/in_002',
                        'invoice_pdf': 'https://invoice.stripe.com/i/in_002/pdf',
                    }
                },
            }
            with patch('stripe.Webhook.construct_event', return_value=evt_failed):
                r3 = self._post_webhook(evt_failed)
                self.assertEqual(r3.status_code, 200, r3.content)

            fatura2 = FaturaSaaS.objects.get(stripe_invoice_id='in_002')
            self.assertEqual(fatura2.status, FaturaSaaS.Status.OPEN)
            assinatura.refresh_from_db()
            self.empresa.refresh_from_db()
            self.assertEqual(assinatura.status, Status.PAST_DUE)
            self.assertEqual(self.empresa.status, Empresa.Status.PAST_DUE)

            # 4) customer.subscription.deleted -> CANCELED e bloqueado no middleware (402)
            evt_deleted = {
                'id': 'evt_sub_del_003',
                'type': 'customer.subscription.deleted',
                'data': {
                    'object': {
                        'id': 'sub_sul_001',
                        'customer': 'cus_sul_001',
                        'status': 'canceled',
                    }
                },
            }
            with patch('stripe.Webhook.construct_event', return_value=evt_deleted):
                r4 = self._post_webhook(evt_deleted)
                self.assertEqual(r4.status_code, 200, r4.content)

            assinatura.refresh_from_db()
            self.empresa.refresh_from_db()
            self.assertEqual(assinatura.status, Status.CANCELED)
            self.assertEqual(self.empresa.status, Empresa.Status.CANCELED)

            gestor = Usuario.objects.get(empresa=self.empresa)
            resp_402 = self.client.get(
                '/api/crm/vendas/',
                HTTP_X_TENANT_SLUG='telecom-sul',
                **_bearer(gestor),
            )
            self.assertEqual(resp_402.status_code, 402)
            self.assertEqual(resp_402.json()['subscription_status'], Status.CANCELED)


class PlatformTeamManagementTests(TestCase):
    """Cobre listagem da equipe interna, promoção segura de usuário de tenant e proteção do último admin."""

    def setUp(self):
        self.admin = Usuario.objects.create_user(
            username='admin.equipe',
            password='S3nha!Valida',
            empresa=None,
            platform_role=Usuario.PlatformRole.PLATFORM_ADMIN,
        )
        self.support = Usuario.objects.create_user(
            username='suporte.equipe',
            password='S3nha!Valida',
            empresa=None,
            platform_role=Usuario.PlatformRole.PLATFORM_SUPPORT,
        )
        self.empresa = Empresa.objects.create(nome='Tenant Teste', slug='tenant-teste')
        self.user_tenant = Usuario.objects.create_user(
            username='colaborador.tenant',
            email='colab@tenantteste.com.br',
            password='S3nha!Valida',
            empresa=self.empresa,
        )

    def test_listagem_inclui_membros_e_superusuario_sem_platform_role_com_papel_efetivo(self):
        super_legado = Usuario.objects.create_superuser(
            username='super.legado',
            email='super@fhub.app.br',
            password='S3nha!Valida',
            empresa=self.empresa,
            platform_role=None,
        )

        resp = self.client.get('/api/platform/team/', **_bearer(self.admin))
        self.assertEqual(resp.status_code, 200, resp.content)
        por_username = {item['username']: item for item in resp.json()}

        self.assertIn('admin.equipe', por_username)
        self.assertIn('suporte.equipe', por_username)
        self.assertIn(super_legado.username, por_username)
        self.assertNotIn(self.user_tenant.username, por_username)

        self.assertEqual(por_username[super_legado.username]['platform_role'], Usuario.PlatformRole.PLATFORM_ADMIN)
        self.assertTrue(por_username[super_legado.username]['is_superuser'])

    def test_promover_usuario_de_tenant_desvincula_empresa_e_registra_audit_log(self):
        # Sem confirmar desvincular_empresa=True deve falhar com 400
        r_sem_flag = self.client.post(
            '/api/platform/team/promote/',
            data=json.dumps({
                'username': 'colaborador.tenant',
                'platform_role': Usuario.PlatformRole.PLATFORM_SUPPORT,
                'desvincular_empresa': False,
            }),
            content_type='application/json',
            **_bearer(self.admin),
        )
        self.assertEqual(r_sem_flag.status_code, 400)

        # Com desvincular_empresa=True promove, desvincula empresa e audita
        r_ok = self.client.post(
            '/api/platform/team/promote/',
            data=json.dumps({
                'username': 'colaborador.tenant',
                'platform_role': Usuario.PlatformRole.PLATFORM_SUPPORT,
                'desvincular_empresa': True,
            }),
            content_type='application/json',
            **_bearer(self.admin),
        )
        self.assertEqual(r_ok.status_code, 200, r_ok.content)
        self.assertEqual(r_ok.json()['usuario']['platform_role'], Usuario.PlatformRole.PLATFORM_SUPPORT)

        self.user_tenant.refresh_from_db()
        self.assertIsNone(self.user_tenant.empresa_id)
        self.assertEqual(self.user_tenant.platform_role, Usuario.PlatformRole.PLATFORM_SUPPORT)

        log = PlatformAuditLog.objects.filter(acao='PLATFORM_MEMBER_PROMOTED').order_by('-id').first()
        self.assertIsNotNone(log)
        self.assertEqual(log.usuario_id, self.admin.pk)
        self.assertEqual(log.tenant_alvo_id, self.empresa.pk)
        self.assertEqual(log.metadados['target_user_id'], self.user_tenant.pk)
        self.assertEqual(log.metadados['previous_tenant_slug'], 'tenant-teste')
        self.assertEqual(log.metadados['new_role'], Usuario.PlatformRole.PLATFORM_SUPPORT)

        # Tentar promover novamente quem já é membro da plataforma retorna 400
        r_dup = self.client.post(
            '/api/platform/team/promote/',
            data=json.dumps({
                'username': 'colaborador.tenant',
                'platform_role': Usuario.PlatformRole.PLATFORM_ADMIN,
                'desvincular_empresa': True,
            }),
            content_type='application/json',
            **_bearer(self.admin),
        )
        self.assertEqual(r_dup.status_code, 400)

    def test_promover_por_email_duplicado_retorna_400_orientando_username(self):
        Usuario.objects.create_user(
            username='dup1.tenant',
            email='compartilhado@tenantteste.com.br',
            password='S3nha!Valida',
            empresa=self.empresa,
        )
        Usuario.objects.create_user(
            username='dup2.tenant',
            email='compartilhado@tenantteste.com.br',
            password='S3nha!Valida',
            empresa=self.empresa,
        )
        resp = self.client.post(
            '/api/platform/team/promote/',
            data=json.dumps({
                'email': 'compartilhado@tenantteste.com.br',
                'platform_role': Usuario.PlatformRole.PLATFORM_SUPPORT,
                'desvincular_empresa': True,
            }),
            content_type='application/json',
            **_bearer(self.admin),
        )
        self.assertEqual(resp.status_code, 400, resp.content)
        self.assertIn('username', str(resp.json()).lower())

    def test_bloqueio_de_acesso_promote_para_support_e_usuario_comum(self):
        payload = json.dumps({
            'username': 'colaborador.tenant',
            'platform_role': Usuario.PlatformRole.PLATFORM_ADMIN,
            'desvincular_empresa': True,
        })
        r_sup = self.client.post(
            '/api/platform/team/promote/',
            data=payload,
            content_type='application/json',
            **_bearer(self.support),
        )
        self.assertEqual(r_sup.status_code, 403)

        r_user = self.client.post(
            '/api/platform/team/promote/',
            data=payload,
            content_type='application/json',
            **_bearer(self.user_tenant),
        )
        self.assertEqual(r_user.status_code, 403)

    def test_impede_rebaixar_ou_desativar_ultimo_platform_admin_ativo(self):
        # Garante que self.admin é o único PLATFORM_ADMIN ativo
        r_rebaixar = self.client.patch(
            f'/api/platform/team/{self.admin.pk}/',
            data=json.dumps({'platform_role': Usuario.PlatformRole.PLATFORM_SUPPORT}),
            content_type='application/json',
            **_bearer(self.admin),
        )
        self.assertEqual(r_rebaixar.status_code, 400)

        r_desativar = self.client.patch(
            f'/api/platform/team/{self.admin.pk}/',
            data=json.dumps({'is_active': False}),
            content_type='application/json',
            **_bearer(self.admin),
        )
        self.assertEqual(r_desativar.status_code, 400)


class StripeAutomationTests(TestCase):
    """Testes unitários (mock Stripe) da automação completa de planos, clientes e cobranças."""

    def setUp(self):
        self.admin = Usuario.objects.create_user(
            username='admin.stripe.auto',
            password='S3nha!Valida',
            empresa=None,
            platform_role=Usuario.PlatformRole.PLATFORM_ADMIN,
        )
        self.support = Usuario.objects.create_user(
            username='suporte.stripe.auto',
            password='S3nha!Valida',
            empresa=None,
            platform_role=Usuario.PlatformRole.PLATFORM_SUPPORT,
        )
        self.empresa = Empresa.objects.create(
            nome='Telecom Norte',
            slug='telecom-norte',
            cnpj='11.222.333/0001-81',
            email_financeiro='financeiro@telecomnorte.com.br',
        )

    def test_stripe_status_nao_vaza_chave_e_identifica_modo(self):
        from django.test import override_settings

        # Unconfigured
        with override_settings(STRIPE_SECRET_KEY='', STRIPE_WEBHOOK_SECRET=''):
            r0 = self.client.get('/api/platform/billing/stripe-status/', **_bearer(self.admin))
            self.assertEqual(r0.status_code, 200)
            self.assertEqual(r0.json(), {'configured': False, 'mode': 'unconfigured', 'webhook_configured': False})

        # Test mode
        chave_teste = 'sk_' + 'test_' + 'mock_confidencial_123'
        with override_settings(STRIPE_SECRET_KEY=chave_teste, STRIPE_WEBHOOK_SECRET='whsec_123'):
            r1 = self.client.get('/api/platform/billing/stripe-status/', **_bearer(self.admin))
            self.assertEqual(r1.status_code, 200)
            self.assertEqual(r1.json(), {'configured': True, 'mode': 'test', 'webhook_configured': True})
            self.assertNotIn(chave_teste, r1.content.decode())
            self.assertNotIn('whsec_123', r1.content.decode())

        # Live mode + bloqueio para suporte
        chave_live = 'rk_' + 'live_' + 'mock_producao_999'
        with override_settings(STRIPE_SECRET_KEY=chave_live, STRIPE_WEBHOOK_SECRET=''):
            r2 = self.client.get('/api/platform/billing/stripe-status/', **_bearer(self.admin))
            self.assertEqual(r2.status_code, 200)
            self.assertEqual(r2.json(), {'configured': True, 'mode': 'live', 'webhook_configured': False})
            self.assertNotIn(chave_live, r2.content.decode())

            r_sup = self.client.get('/api/platform/billing/stripe-status/', **_bearer(self.support))
            self.assertEqual(r_sup.status_code, 403)

    def test_sync_automatico_plano_criacao_troca_preco_e_sync_manual(self):
        from unittest.mock import patch
        from django.test import override_settings

        # Sem chave configurada: cadastro continua funcionando e retorna aviso
        with override_settings(STRIPE_SECRET_KEY=''):
            r_sem_chave = self.client.post(
                '/api/platform/plans/',
                data=json.dumps({
                    'nome': 'Plano Pendente',
                    'preco_mensal': '199.90',
                    'max_usuarios': 15,
                    'dias_carencia_padrao': 5,
                }),
                content_type='application/json',
                **_bearer(self.admin),
            )
            self.assertEqual(r_sem_chave.status_code, 201, r_sem_chave.content)
            dados_pend = r_sem_chave.json()
            self.assertEqual(dados_pend['stripe_product_id'], '')
            self.assertIn('stripe_warning', dados_pend)

        # Com chave configurada: cria Product + Price automaticamente (unit_amount preciso via Decimal)
        with (
            override_settings(STRIPE_SECRET_KEY='sk_test_mock_planos'),
            patch('stripe.Product.create', return_value={'id': 'prod_auto_001'}) as mock_prod_create,
            patch('stripe.Product.modify', return_value={'id': 'prod_auto_001'}) as mock_prod_mod,
            patch(
                'stripe.Price.create',
                side_effect=[{'id': 'price_v1_001'}, {'id': 'price_v2_002'}, {'id': 'price_pend_003'}],
            ) as mock_price_create,
            patch('stripe.Price.modify', return_value={'id': 'price_v1_001', 'active': False}) as mock_price_mod,
        ):
            r_create = self.client.post(
                '/api/platform/plans/',
                data=json.dumps({
                    'nome': 'Plano Pro Auto',
                    'preco_mensal': '299.90',
                    'max_usuarios': 30,
                    'dias_carencia_padrao': 5,
                }),
                content_type='application/json',
                **_bearer(self.admin),
            )
            self.assertEqual(r_create.status_code, 201, r_create.content)
            body_create = r_create.json()
            self.assertEqual(body_create['stripe_product_id'], 'prod_auto_001')
            self.assertEqual(body_create['stripe_price_id'], 'price_v1_001')
            self.assertEqual(mock_price_create.call_args_list[0].kwargs['unit_amount'], 29990)
            self.assertEqual(mock_price_create.call_args_list[0].kwargs['currency'], 'brl')

            # Alterar o valor mensal -> cria novo Price e arquiva o antigo (active=False)
            plano_id = body_create['id']
            r_patch = self.client.patch(
                f'/api/platform/plans/{plano_id}/',
                data=json.dumps({'preco_mensal': '349.95'}),
                content_type='application/json',
                **_bearer(self.admin),
            )
            self.assertEqual(r_patch.status_code, 200, r_patch.content)
            body_patch = r_patch.json()
            self.assertEqual(body_patch['stripe_price_id'], 'price_v2_002')
            self.assertEqual(mock_price_create.call_args_list[1].kwargs['unit_amount'], 34995)
            mock_price_mod.assert_called_once_with('price_v1_001', active=False)
            mock_prod_mod.assert_called()

            # Sync manual do plano criado antes da chave
            r_sync = self.client.post(
                f"/api/platform/plans/{dados_pend['id']}/sync-stripe/",
                data=json.dumps({}),
                content_type='application/json',
                **_bearer(self.admin),
            )
            self.assertEqual(r_sync.status_code, 200, r_sync.content)
            self.assertEqual(r_sync.json()['stripe_price_id'], 'price_pend_003')
            self.assertEqual(mock_prod_create.call_count, 2)
            self.assertTrue(PlatformAuditLog.objects.filter(acao='PLAN_STRIPE_SYNCED').exists())

    def test_invoice_subscription_e_protecao_contra_duplicidade(self):
        from unittest.mock import patch
        from django.test import override_settings

        plano = Plano.objects.create(
            nome='Plano Boleto Mensal',
            preco_mensal=Decimal('490.00'),
            max_usuarios=40,
            stripe_product_id='prod_bol_01',
            stripe_price_id='price_bol_01',
            dias_carencia_padrao=5,
        )

        # Empresa sem email_financeiro deve retornar 400
        empresa_sem_email = Empresa.objects.create(nome='Sem Email', slug='sem-email')
        with override_settings(STRIPE_SECRET_KEY='sk_test_mock_inv'):
            r_sem_email = self.client.post(
                f'/api/platform/billing/tenants/{empresa_sem_email.slug}/invoice-subscription/',
                data=json.dumps({'plano_id': plano.pk, 'dias_vencimento': 7}),
                content_type='application/json',
                **_bearer(self.admin),
            )
            self.assertEqual(r_sem_email.status_code, 400)

        inv_draft = {'id': 'in_sub_init_001', 'status': 'draft'}
        inv_open = {
            'id': 'in_sub_init_001',
            'status': 'open',
            'amount_due': 49000,
            'currency': 'brl',
            'due_date': 1800000000,
            'hosted_invoice_url': 'https://invoice.stripe.com/i/in_sub_init_001',
            'invoice_pdf': 'https://invoice.stripe.com/i/in_sub_init_001/pdf',
        }
        with (
            override_settings(STRIPE_SECRET_KEY='sk_test_mock_inv'),
            patch('stripe.Customer.create', return_value={'id': 'cus_norte_001'}) as mock_cust,
            patch(
                'stripe.Subscription.create',
                return_value={
                    'id': 'sub_norte_001',
                    'status': 'active',
                    'current_period_end': 1802592000,
                    'latest_invoice': inv_draft,
                },
            ) as mock_sub,
            patch('stripe.Invoice.finalize_invoice', return_value=inv_open) as mock_fin,
            patch('stripe.Invoice.send_invoice', return_value=inv_open) as mock_send,
        ):
            r_ok = self.client.post(
                f'/api/platform/billing/tenants/{self.empresa.slug}/invoice-subscription/',
                data=json.dumps({'plano_id': plano.pk, 'dias_vencimento': 7}),
                content_type='application/json',
                **_bearer(self.admin),
            )
            self.assertEqual(r_ok.status_code, 201, r_ok.content)
            body = r_ok.json()
            self.assertEqual(body['subscription_id'], 'sub_norte_001')
            self.assertEqual(body['hosted_invoice_url'], inv_open['hosted_invoice_url'])
            self.assertEqual(body['invoice_pdf'], inv_open['invoice_pdf'])

            mock_cust.assert_called_once()
            self.assertEqual(mock_cust.call_args.kwargs['email'], 'financeiro@telecomnorte.com.br')
            self.assertEqual(mock_sub.call_args.kwargs['collection_method'], 'send_invoice')
            self.assertEqual(mock_sub.call_args.kwargs['days_until_due'], 7)
            self.assertEqual(mock_sub.call_args.kwargs['expand'], ['latest_invoice'])
            mock_fin.assert_called_once_with('in_sub_init_001')
            mock_send.assert_called_once_with('in_sub_init_001')

            assinatura = Assinatura.objects.get(empresa=self.empresa)
            self.assertEqual(assinatura.stripe_subscription_id, 'sub_norte_001')
            self.assertEqual(assinatura.plano_id, plano.pk)
            from .models import FaturaSaaS
            fatura = FaturaSaaS.objects.get(stripe_invoice_id='in_sub_init_001')
            self.assertEqual(fatura.assinatura_id, assinatura.pk)
            self.assertEqual(fatura.valor, Decimal('490.00'))

            self.assertTrue(
                PlatformAuditLog.objects.filter(
                    acao='PLATFORM_INVOICE_SUBSCRIPTION_CREATED',
                    tenant_alvo=self.empresa,
                ).exists()
            )

            # Tentar criar nova assinatura enquanto a atual não estiver cancelada -> 400
            r_dup = self.client.post(
                f'/api/platform/billing/tenants/{self.empresa.slug}/invoice-subscription/',
                data=json.dumps({'plano_id': plano.pk, 'dias_vencimento': 5}),
                content_type='application/json',
                **_bearer(self.admin),
            )
            self.assertEqual(r_dup.status_code, 400)

    def test_cobranca_avulsa_e_webhook_preservando_ciclo_da_assinatura(self):
        from datetime import date
        from unittest.mock import patch
        from django.test import override_settings
        from .models import FaturaSaaS
        from .webhook_handlers import processar_evento_stripe

        # Configura assinatura mensal ativa com vencimento conhecido
        assinatura = Assinatura.objects.get(empresa=self.empresa)
        vencimento_original = date(2027, 6, 15)
        assinatura.status = Status.ACTIVE
        assinatura.stripe_customer_id = 'cus_norte_avulsa'
        assinatura.stripe_subscription_id = 'sub_norte_mensal'
        assinatura.data_vencimento = vencimento_original
        assinatura.save()

        ordem_chamadas: list[str] = []
        inv_criada = {'id': 'in_setup_001', 'status': 'draft'}
        inv_enviada = {
            'id': 'in_setup_001',
            'status': 'open',
            'amount_due': 75050,
            'currency': 'brl',
            'due_date': 1800000000,
            'hosted_invoice_url': 'https://invoice.stripe.com/i/in_setup_001',
            'invoice_pdf': 'https://invoice.stripe.com/i/in_setup_001/pdf',
        }

        def fake_inv_create(**kwargs):
            ordem_chamadas.append('invoice_create')
            self.assertEqual(kwargs['pending_invoice_items_behavior'], 'exclude')
            self.assertEqual(kwargs['metadata']['charge_type'], 'one_time')
            return inv_criada

        def fake_item_create(**kwargs):
            ordem_chamadas.append('item_create')
            self.assertEqual(kwargs['invoice'], 'in_setup_001')
            self.assertEqual(kwargs['amount'], 75050)
            self.assertEqual(kwargs['currency'], 'brl')
            return {'id': 'ii_001'}

        def fake_finalize(inv_id):
            ordem_chamadas.append('finalize')
            return inv_enviada

        def fake_send(inv_id):
            ordem_chamadas.append('send')
            return inv_enviada

        with (
            override_settings(STRIPE_SECRET_KEY='sk_test_mock_avulsa'),
            patch('stripe.Customer.modify', return_value={'id': 'cus_norte_avulsa'}),
            patch('stripe.Invoice.create', side_effect=fake_inv_create),
            patch('stripe.InvoiceItem.create', side_effect=fake_item_create),
            patch('stripe.Invoice.finalize_invoice', side_effect=fake_finalize),
            patch('stripe.Invoice.send_invoice', side_effect=fake_send),
        ):
            r_avulsa = self.client.post(
                f'/api/platform/billing/tenants/{self.empresa.slug}/one-time-charge/',
                data=json.dumps({
                    'descricao': 'Taxa de Implantação Fhub',
                    'valor': '750.50',
                    'dias_vencimento': 3,
                }),
                content_type='application/json',
                **_bearer(self.admin),
            )
            self.assertEqual(r_avulsa.status_code, 201, r_avulsa.content)
            self.assertEqual(ordem_chamadas, ['invoice_create', 'item_create', 'finalize', 'send'])

            fatura = FaturaSaaS.objects.get(stripe_invoice_id='in_setup_001')
            self.assertIsNone(fatura.assinatura_id)
            self.assertEqual(fatura.descricao, 'Taxa de Implantação Fhub')
            self.assertEqual(fatura.valor, Decimal('750.50'))
            self.assertTrue(
                PlatformAuditLog.objects.filter(
                    acao='PLATFORM_ONE_TIME_CHARGE_CREATED',
                    tenant_alvo=self.empresa,
                ).exists()
            )

        # Webhook invoice.paid da cobrança avulsa NÃO pode sobrescrever data_vencimento da assinatura mensal
        evt_avulsa_paga = {
            'id': 'evt_avulsa_paid_001',
            'type': 'invoice.paid',
            'data': {
                'object': {
                    'id': 'in_setup_001',
                    'customer': 'cus_norte_avulsa',
                    'status': 'paid',
                    'amount_paid': 75050,
                    'currency': 'brl',
                    'period_end': 1700000000,
                    'metadata': {'charge_type': 'one_time', 'empresa_id': str(self.empresa.pk)},
                    'hosted_invoice_url': 'https://invoice.stripe.com/i/in_setup_001',
                    'invoice_pdf': 'https://invoice.stripe.com/i/in_setup_001/pdf',
                }
            },
        }
        res_wh = processar_evento_stripe(evt_avulsa_paga)
        self.assertEqual(res_wh['status'], 'PROCESSED')
        fatura.refresh_from_db()
        assinatura.refresh_from_db()
        self.assertEqual(fatura.status, FaturaSaaS.Status.PAID)
        self.assertIsNone(fatura.assinatura_id)
        self.assertEqual(assinatura.data_vencimento, vencimento_original)

        # Webhook invoice.paid no formato novo da API Stripe (parent.subscription_details.subscription)
        evt_sub_novo = {
            'id': 'evt_sub_parent_002',
            'type': 'invoice.paid',
            'data': {
                'object': {
                    'id': 'in_mensal_parent_002',
                    'customer': 'cus_norte_avulsa',
                    'parent': {
                        'subscription_details': {
                            'subscription': 'sub_norte_mensal',
                            'metadata': {'empresa_id': str(self.empresa.pk)},
                        }
                    },
                    'status': 'paid',
                    'amount_paid': 49000,
                    'currency': 'brl',
                    'period_end': 1850000000,
                }
            },
        }
        res_wh2 = processar_evento_stripe(evt_sub_novo)
        self.assertEqual(res_wh2['status'], 'PROCESSED')
        fatura_mensal = FaturaSaaS.objects.get(stripe_invoice_id='in_mensal_parent_002')
        self.assertEqual(fatura_mensal.assinatura_id, assinatura.pk)
        assinatura.refresh_from_db()
        self.assertIsNotNone(assinatura.current_period_end)
        self.assertNotEqual(assinatura.data_vencimento, vencimento_original)


class HybridUsageBillingTests(TestCase):
    """
    Testes do motor de cobrança híbrida:
    - Cálculo Decimal nos modos GRADUADO e VOLUME
    - Validação de faixas no serializer de Plano
    - Trava fail-safe sem marco inicio_cobranca_variavel
    - Critérios de apuração (Coalesce(data_pedido, data_criacao), status normalizado, isolamento cross-tenant)
    - Venda criada no mês 1 e instalada no mês 2
    - Webhook invoice.created (filtros, idempotency_key, idempotência absoluta, preservação de detalhes_consumo)
    - Endpoints /api/billing/meu-plano/ e /api/platform/billing/tenants/<slug>/usage-preview/
    """

    def setUp(self):
        from datetime import timedelta
        from billing.usage_service import FAIXAS_PADRAO_SIMULADOR

        self.admin = Usuario.objects.create_user(
            username='admin_hibrido',
            password='x',
            empresa=None,
            platform_role=Usuario.PlatformRole.PLATFORM_ADMIN,
        )
        self.support = Usuario.objects.create_user(
            username='suporte_hibrido',
            password='x',
            empresa=None,
            platform_role=Usuario.PlatformRole.PLATFORM_SUPPORT,
        )
        self.empresa = Empresa.objects.create(
            nome='Operadora Alfa',
            slug='operadora-alfa',
            email_financeiro='fin@alfa.com.br',
            ativo=True,
            stripe_customer_id='cus_alfa_hibrido',
        )
        self.outra_empresa = Empresa.objects.create(
            nome='Operadora Beta',
            slug='operadora-beta',
            ativo=True,
        )
        self.gestor_alfa = Usuario.objects.create_user(
            username='gestor_alfa',
            password='x',
            empresa=self.empresa,
            is_staff=True,
        )
        self.plano_hibrido = Plano.objects.create(
            nome='Simulador Híbrido',
            preco_mensal=Decimal('199.00'),
            max_usuarios=30,
            ativo=True,
            stripe_product_id='prod_hib_01',
            stripe_price_id='price_hib_01',
            cobra_por_uso=True,
            valor_setup=Decimal('1197.00'),
            modo_faixa_pedido=Plano.ModoFaixaPedido.GRADUADO,
            faixas_pedido_pap=FAIXAS_PADRAO_SIMULADOR,
            valor_venda_instalada=Decimal('6.00'),
        )
        self.marco = timezone.now() - timedelta(days=20)
        self.assinatura = self.empresa.assinatura
        self.assinatura.plano = self.plano_hibrido
        self.assinatura.status = Assinatura.Status.ACTIVE
        self.assinatura.stripe_customer_id = 'cus_alfa_hibrido'
        self.assinatura.stripe_subscription_id = 'sub_alfa_hibrido'
        self.assinatura.inicio_cobranca_variavel = self.marco
        self.assinatura.data_vencimento = timezone.localdate() + timedelta(days=10)
        self.assinatura.save()

    def _criar_venda(
        self,
        *,
        empresa=None,
        pedido_pap=None,
        ordem_servico=None,
        data_pedido=None,
        data_criacao_override=None,
        data_instalacao=None,
        status_nome=None,
        ativo=True,
        cpf_sufixo='001',
    ):
        from crm_app.models import Cliente, StatusCRM, Venda
        from tenants.utils import tenant_context

        emp = empresa or self.empresa
        with tenant_context(emp):
            cliente, _ = Cliente.all_objects.get_or_create(
                empresa=emp,
                cpf_cnpj=f'12345678{cpf_sufixo}',
                defaults={'nome_razao_social': f'Cliente {cpf_sufixo}'},
            )
            status_obj = None
            if status_nome:
                status_obj, _ = StatusCRM.all_objects.get_or_create(
                    empresa=emp,
                    nome=status_nome,
                    tipo='Esteira',
                )
            venda = Venda.all_objects.create(
                empresa=emp,
                cliente=cliente,
                ativo=ativo,
                pedido_pap=pedido_pap,
                ordem_servico=ordem_servico,
                data_pedido=data_pedido,
                data_instalacao=data_instalacao,
                status_esteira=status_obj,
            )
            if data_criacao_override is not None:
                Venda.all_objects.filter(pk=venda.pk).update(data_criacao=data_criacao_override)
                venda.refresh_from_db()
            return venda

    def test_calcular_valor_faixas_graduado_e_volume(self):
        from billing.usage_service import FAIXAS_PADRAO_SIMULADOR, calcular_valor_faixas

        # 220 pedidos no modo GRADUADO:
        # 99 * 0.70 = 69.30 | 100 * 0.60 = 60.00 | 21 * 0.50 = 10.50 -> Total = 139.80
        res_grad = calcular_valor_faixas(220, FAIXAS_PADRAO_SIMULADOR, 'GRADUADO')
        self.assertEqual(res_grad['total'], Decimal('139.80'))
        self.assertEqual(len(res_grad['faixas']), 3)
        self.assertEqual(res_grad['faixas'][0]['quantidade'], 99)
        self.assertEqual(res_grad['faixas'][1]['quantidade'], 100)
        self.assertEqual(res_grad['faixas'][2]['quantidade'], 21)

        # 550 pedidos atravessando todas as 6 faixas no modo GRADUADO:
        # 99*0.70 + 100*0.60 + 100*0.50 + 100*0.40 + 100*0.30 + 51*0.20 = 69.30+60+50+40+30+10.20 = 259.50
        res_550 = calcular_valor_faixas(550, FAIXAS_PADRAO_SIMULADOR, 'GRADUADO')
        self.assertEqual(res_550['total'], Decimal('259.50'))
        self.assertEqual(len(res_550['faixas']), 6)
        self.assertIsNone(res_550['faixas'][-1]['ate'])

        # 220 pedidos no modo VOLUME -> cai na faixa até 299 (0.50): 220 * 0.50 = 110.00
        res_vol = calcular_valor_faixas(220, FAIXAS_PADRAO_SIMULADOR, 'VOLUME')
        self.assertEqual(res_vol['total'], Decimal('110.00'))
        self.assertEqual(len(res_vol['faixas']), 1)

        # Quantidade 0 -> 0.00
        self.assertEqual(calcular_valor_faixas(0, FAIXAS_PADRAO_SIMULADOR, 'GRADUADO')['total'], Decimal('0.00'))

    def test_validacao_faixas_no_endpoint_de_planos(self):
        from django.test import override_settings

        with override_settings(STRIPE_SECRET_KEY=''):
            # Sem faixa aberta (ate: null) -> 400
            r_sem_aberta = self.client.post(
                '/api/platform/plans/',
                data=json.dumps({
                    'nome': 'Plano Ruim 1',
                    'preco_mensal': '199.00',
                    'max_usuarios': 10,
                    'cobra_por_uso': True,
                    'faixas_pedido_pap': [{'ate': 99, 'valor_unitario': '0.70'}],
                }),
                content_type='application/json',
                **_bearer(self.admin),
            )
            self.assertEqual(r_sem_aberta.status_code, 400)
            self.assertIn('faixas_pedido_pap', r_sem_aberta.json())

            # Fora de ordem -> 400
            r_desordenado = self.client.post(
                '/api/platform/plans/',
                data=json.dumps({
                    'nome': 'Plano Ruim 2',
                    'preco_mensal': '199.00',
                    'max_usuarios': 10,
                    'cobra_por_uso': True,
                    'faixas_pedido_pap': [
                        {'ate': 200, 'valor_unitario': '0.60'},
                        {'ate': 100, 'valor_unitario': '0.70'},
                        {'ate': None, 'valor_unitario': '0.20'},
                    ],
                }),
                content_type='application/json',
                **_bearer(self.admin),
            )
            self.assertEqual(r_desordenado.status_code, 400)

            # Válido -> 201
            r_ok = self.client.post(
                '/api/platform/plans/',
                data=json.dumps({
                    'nome': 'Plano Híbrido OK',
                    'preco_mensal': '199.00',
                    'max_usuarios': 25,
                    'cobra_por_uso': True,
                    'valor_setup': '1197.00',
                    'valor_venda_instalada': '6.00',
                    'modo_faixa_pedido': 'GRADUADO',
                    'faixas_pedido_pap': [
                        {'ate': 99, 'valor_unitario': '0.70'},
                        {'ate': None, 'valor_unitario': '0.20'},
                    ],
                }),
                content_type='application/json',
                **_bearer(self.admin),
            )
            self.assertEqual(r_ok.status_code, 201)
            self.assertTrue(r_ok.json()['cobra_por_uso'])
            self.assertEqual(r_ok.json()['valor_setup'], '1197.00')
            self.assertEqual(r_ok.json()['valor_venda_instalada'], '6.00')

    def test_failsafe_sem_marco_e_criterios_exatos_de_apuracao(self):
        from datetime import timedelta
        from billing.usage_service import simular_consumo_atual

        # Venda elegível (pedido + instalada)
        self._criar_venda(
            pedido_pap='PAP-100',
            data_pedido=self.marco + timedelta(days=2),
            data_instalacao=(self.marco + timedelta(days=3)).date(),
            status_nome='  INSTALADA  ',
            cpf_sufixo='100',
        )
        # Venda com status "Instalado" (masculino) sem pedido_pap
        self._criar_venda(
            pedido_pap='   ',
            data_pedido=self.marco + timedelta(days=2),
            data_instalacao=(self.marco + timedelta(days=4)).date(),
            status_nome='Instalado',
            cpf_sufixo='101',
        )
        # Venda legada criada ANTES do marco (editada depois não pode entrar!)
        from tenants.utils import tenant_context

        v_legada = self._criar_venda(
            pedido_pap='PAP-LEGADO',
            data_criacao_override=self.marco - timedelta(days=15),
            data_instalacao=(self.marco - timedelta(days=10)).date(),
            status_nome='Instalada',
            cpf_sufixo='102',
        )
        with tenant_context(self.empresa):
            v_legada.observacoes = 'Editada após marco'
            v_legada.save(update_fields=['observacoes', 'data_ultima_alteracao'])

        # Venda inativa não entra
        self._criar_venda(
            pedido_pap='PAP-INATIVO',
            data_pedido=self.marco + timedelta(days=1),
            data_instalacao=(self.marco + timedelta(days=2)).date(),
            status_nome='Instalada',
            ativo=False,
            cpf_sufixo='103',
        )
        # Venda de outra empresa não entra (isolamento cross-tenant)
        self._criar_venda(
            empresa=self.outra_empresa,
            pedido_pap='PAP-BETA',
            data_pedido=self.marco + timedelta(days=1),
            data_instalacao=(self.marco + timedelta(days=2)).date(),
            status_nome='Instalada',
            cpf_sufixo='104',
        )
        # Venda com status "Agendada" não conta como GROSS
        self._criar_venda(
            pedido_pap='PAP-AGENDADA',
            data_pedido=self.marco + timedelta(days=2),
            data_instalacao=(self.marco + timedelta(days=2)).date(),
            status_nome='Agendada',
            cpf_sufixo='105',
        )

        # Fail-safe: sem inicio_cobranca_variavel -> 0 vendas elegíveis
        Assinatura.objects.filter(pk=self.assinatura.pk).update(inicio_cobranca_variavel=None)
        self.assinatura.refresh_from_db()
        res_sem_marco = simular_consumo_atual(self.assinatura)
        self.assertFalse(res_sem_marco['marco_corte_definido'])
        self.assertEqual(res_sem_marco['pedidos_pap']['quantidade'], 0)
        self.assertEqual(res_sem_marco['vendas_instaladas']['quantidade'], 0)

        # Com marco: 2 pedidos (PAP-100, PAP-AGENDADA) e 2 instaladas (100, 101)
        Assinatura.objects.filter(pk=self.assinatura.pk).update(inicio_cobranca_variavel=self.marco)
        self.assinatura.refresh_from_db()
        res = simular_consumo_atual(self.assinatura)
        self.assertTrue(res['marco_corte_definido'])
        self.assertEqual(res['pedidos_pap']['quantidade'], 2)
        self.assertEqual(res['pedidos_pap']['subtotal'], '1.40')  # 2 * 0.70
        self.assertEqual(res['vendas_instaladas']['quantidade'], 2)
        self.assertEqual(res['vendas_instaladas']['subtotal'], '12.00')  # 2 * 6.00
        self.assertEqual(res['total_variavel'], '13.40')
        self.assertEqual(res['total_estimado'], '212.40')  # 199.00 + 13.40

    def test_mes1_pedido_mes2_instalacao_webhook_invoice_created_e_idempotencia(self):
        from datetime import timedelta
        from unittest.mock import patch
        from django.test import override_settings
        from billing.models import ConsumoVendaFaturada, FaturaSaaS
        from billing.webhook_handlers import processar_evento_stripe
        from crm_app.models import StatusCRM

        # Venda criada no mês 1 (ainda sem instalação)
        dt_mes1_venda = self.marco + timedelta(days=5)
        venda = self._criar_venda(
            pedido_pap='PAP-M1-001',
            data_pedido=dt_mes1_venda,
            data_instalacao=None,
            status_nome='Agendada',
            cpf_sufixo='200',
        )
        dt_fechamento_m1 = self.marco + timedelta(days=10)

        chave_mock = 'sk_' + 'test_' + 'hibrido_mock_01'
        with (
            override_settings(STRIPE_SECRET_KEY=chave_mock),
            patch('stripe.InvoiceItem.create', return_value={'id': 'ii_mock_1'}) as mock_ii,
        ):
            # 1) Eventos que DEVEM ser ignorados pelo invoice.created:
            # 1a) status != draft
            r_ign_open = processar_evento_stripe({
                'id': 'evt_ign_open',
                'type': 'invoice.created',
                'data': {
                    'object': {
                        'id': 'in_ign_open',
                        'customer': 'cus_alfa_hibrido',
                        'subscription': 'sub_alfa_hibrido',
                        'status': 'open',
                        'billing_reason': 'subscription_cycle',
                        'created': int(dt_fechamento_m1.timestamp()),
                    }
                },
            })
            self.assertEqual(r_ign_open['status'], 'IGNORED')

            # 1b) billing_reason != subscription_cycle (ex.: subscription_create / manual)
            r_ign_manual = processar_evento_stripe({
                'id': 'evt_ign_manual',
                'type': 'invoice.created',
                'data': {
                    'object': {
                        'id': 'in_ign_manual',
                        'customer': 'cus_alfa_hibrido',
                        'subscription': 'sub_alfa_hibrido',
                        'status': 'draft',
                        'billing_reason': 'manual',
                        'created': int(dt_fechamento_m1.timestamp()),
                    }
                },
            })
            self.assertEqual(r_ign_manual['status'], 'IGNORED')
            self.assertEqual(mock_ii.call_count, 0)

            # 2) Fechamento Mês 1: invoice.created válido (draft + subscription_cycle)
            r_m1 = processar_evento_stripe({
                'id': 'evt_m1_created',
                'type': 'invoice.created',
                'data': {
                    'object': {
                        'id': 'in_ciclo_m1',
                        'customer': 'cus_alfa_hibrido',
                        'subscription': 'sub_alfa_hibrido',
                        'status': 'draft',
                        'billing_reason': 'subscription_cycle',
                        'currency': 'brl',
                        'period_start': int(self.marco.timestamp()),
                        'created': int(dt_fechamento_m1.timestamp()),
                    }
                },
            })
            self.assertEqual(r_m1['status'], 'PROCESSED')
            # Deve ter criado 1 InvoiceItem (apenas PEDIDO_PAP = R$ 0,70 = 70 centavos)
            self.assertEqual(mock_ii.call_count, 1)
            _, kwargs_m1 = mock_ii.call_args
            self.assertEqual(kwargs_m1['invoice'], 'in_ciclo_m1')
            self.assertEqual(kwargs_m1['amount'], 70)
            self.assertEqual(kwargs_m1['idempotency_key'], 'usage-in_ciclo_m1-pedido-pap')
            self.assertEqual(
                ConsumoVendaFaturada.objects.filter(
                    empresa=self.empresa,
                    venda_id=venda.pk,
                    tipo_evento=ConsumoVendaFaturada.TipoEvento.PEDIDO_PAP,
                ).count(),
                1,
            )

            # Reenvio com outro event_id mas mesma stripe_invoice_id -> idempotente, NÃO cria novo item
            r_m1_dup = processar_evento_stripe({
                'id': 'evt_m1_created_retry',
                'type': 'invoice.created',
                'data': {
                    'object': {
                        'id': 'in_ciclo_m1',
                        'customer': 'cus_alfa_hibrido',
                        'subscription': 'sub_alfa_hibrido',
                        'status': 'draft',
                        'billing_reason': 'subscription_cycle',
                        'created': int(dt_fechamento_m1.timestamp()),
                    }
                },
            })
            self.assertEqual(r_m1_dup['status'], 'PROCESSED')
            self.assertEqual(mock_ii.call_count, 1)

            # 3) invoice.paid do Mês 1 preserva detalhes_consumo na FaturaSaaS
            r_m1_paid = processar_evento_stripe({
                'id': 'evt_m1_paid',
                'type': 'invoice.paid',
                'data': {
                    'object': {
                        'id': 'in_ciclo_m1',
                        'customer': 'cus_alfa_hibrido',
                        'subscription': 'sub_alfa_hibrido',
                        'status': 'paid',
                        'amount_paid': 19970,
                        'currency': 'brl',
                        'period_end': int((dt_fechamento_m1 + timedelta(days=30)).timestamp()),
                    }
                },
            })
            self.assertEqual(r_m1_paid['status'], 'PROCESSED')
            fatura_m1 = FaturaSaaS.objects.get(stripe_invoice_id='in_ciclo_m1')
            self.assertEqual(fatura_m1.status, FaturaSaaS.Status.PAID)
            self.assertEqual(fatura_m1.detalhes_consumo['pedidos_pap']['quantidade'], 1)

            # 4) Mês 2: a mesma venda é instalada -> deve faturar SOMENTE VENDA_INSTALADA (GROSS R$ 6,00)
            from tenants.utils import tenant_context

            with tenant_context(self.empresa):
                status_inst, _ = StatusCRM.all_objects.get_or_create(
                    empresa=self.empresa,
                    nome='Instalada',
                    tipo='Esteira',
                )
                dt_inst_m2 = dt_fechamento_m1 + timedelta(days=5)
                venda.status_esteira = status_inst
                venda.data_instalacao = dt_inst_m2.date()
                venda.save(update_fields=['status_esteira', 'data_instalacao'])

            dt_fechamento_m2 = dt_fechamento_m1 + timedelta(days=10)
            r_m2 = processar_evento_stripe({
                'id': 'evt_m2_created',
                'type': 'invoice.created',
                'data': {
                    'object': {
                        'id': 'in_ciclo_m2',
                        'customer': 'cus_alfa_hibrido',
                        'subscription': 'sub_alfa_hibrido',
                        'status': 'draft',
                        'billing_reason': 'subscription_cycle',
                        'currency': 'brl',
                        'period_start': int(dt_fechamento_m1.timestamp()),
                        'created': int(dt_fechamento_m2.timestamp()),
                    }
                },
            })
            self.assertEqual(r_m2['status'], 'PROCESSED')
            self.assertEqual(mock_ii.call_count, 2)
            _, kwargs_m2 = mock_ii.call_args
            self.assertEqual(kwargs_m2['invoice'], 'in_ciclo_m2')
            self.assertEqual(kwargs_m2['amount'], 600)
            self.assertEqual(kwargs_m2['idempotency_key'], 'usage-in_ciclo_m2-venda-instalada')
            self.assertIn('Taxa GROSS', kwargs_m2['description'])

    def test_endpoints_meu_plano_e_usage_preview_e_edicao_marco(self):
        from datetime import timedelta

        self._criar_venda(
            pedido_pap='PAP-EP-01',
            data_pedido=self.marco + timedelta(days=1),
            data_instalacao=(self.marco + timedelta(days=2)).date(),
            status_nome='Instalada',
            cpf_sufixo='300',
        )

        # GET /api/billing/meu-plano/ inclui consumo_parcial
        r_cli = self.client.get(
            '/api/billing/meu-plano/',
            HTTP_X_TENANT_SLUG=self.empresa.slug,
            **_bearer(self.gestor_alfa),
        )
        self.assertEqual(r_cli.status_code, 200)
        cp = r_cli.json()['consumo_parcial']
        self.assertIsNotNone(cp)
        self.assertEqual(cp['pedidos_pap']['quantidade'], 1)
        self.assertEqual(cp['vendas_instaladas']['quantidade'], 1)
        self.assertEqual(cp['total_estimado'], '205.70')  # 199.00 + 0.70 + 6.00

        # GET /api/platform/billing/tenants/<slug>/usage-preview/ -> 200 para Admin, 403 para Suporte
        r_prev = self.client.get(
            f'/api/platform/billing/tenants/{self.empresa.slug}/usage-preview/',
            **_bearer(self.admin),
        )
        self.assertEqual(r_prev.status_code, 200)
        self.assertEqual(r_prev.json()['previa']['total_estimado'], '205.70')
        self.assertIn('ultimos_lancamentos', r_prev.json())

        r_sup = self.client.get(
            f'/api/platform/billing/tenants/{self.empresa.slug}/usage-preview/',
            **_bearer(self.support),
        )
        self.assertEqual(r_sup.status_code, 403)

        # PATCH /api/platform/tenants/<slug>/ atualiza inicio_cobranca_variavel
        novo_marco = (timezone.now() + timedelta(days=1)).isoformat()
        r_patch = self.client.patch(
            f'/api/platform/tenants/{self.empresa.slug}/',
            data=json.dumps({'inicio_cobranca_variavel': novo_marco}),
            content_type='application/json',
            **_bearer(self.admin),
        )
        self.assertEqual(r_patch.status_code, 200)
        self.assinatura.refresh_from_db()
        self.assertIsNotNone(self.assinatura.inicio_cobranca_variavel)
        # Após mover o marco para amanhã, a prévia zera
        r_prev2 = self.client.get(
            f'/api/platform/billing/tenants/{self.empresa.slug}/usage-preview/',
            **_bearer(self.admin),
        )
        self.assertEqual(r_prev2.json()['previa']['pedidos_pap']['quantidade'], 0)
        self.assertEqual(r_prev2.json()['previa']['vendas_instaladas']['quantidade'], 0)

    def test_pedido_pap_ou_ordem_servico_sem_duplicidade_e_snapshot(self):
        from datetime import timedelta
        from unittest.mock import patch
        from django.test import override_settings
        from billing.gateways import get_payment_gateway
        from billing.models import ConsumoVendaFaturada
        from billing.usage_service import consolidar_consumo_na_fatura, simular_consumo_atual

        dt_ref = self.marco + timedelta(days=2)
        # 1) Só ordem_servico preenchida -> elegível, snapshot = ordem_servico
        v_so_os = self._criar_venda(
            pedido_pap=None,
            ordem_servico='OS-12574916',
            data_pedido=dt_ref,
            cpf_sufixo='401',
        )
        # 2) Ambos pedido_pap e ordem_servico -> cobrada APENAS 1x, snapshot = pedido_pap
        v_ambos = self._criar_venda(
            pedido_pap='PAP-777888',
            ordem_servico='OS-777888',
            data_pedido=dt_ref + timedelta(hours=1),
            cpf_sufixo='402',
        )
        # 3) Nenhum dos dois (vazio/espaços) -> NÃO elegível
        self._criar_venda(
            pedido_pap='   ',
            ordem_servico='',
            data_pedido=dt_ref + timedelta(hours=2),
            cpf_sufixo='403',
        )

        prev = simular_consumo_atual(self.assinatura, incluir_diagnostico=True)
        self.assertEqual(prev['pedidos_pap']['quantidade'], 2)
        self.assertEqual(prev['pedidos_pap']['subtotal'], '1.40')
        pendentes = prev['vendas_pendentes']
        por_id = {item['venda_id']: item for item in pendentes}
        self.assertEqual(por_id[v_so_os.pk]['pedido_pap'], 'OS-12574916')
        self.assertEqual(por_id[v_ambos.pk]['pedido_pap'], 'PAP-777888')

        chave_mock = 'sk_' + 'test_' + 'os_snapshot_01'
        with (
            override_settings(STRIPE_SECRET_KEY=chave_mock),
            patch('stripe.InvoiceItem.create', return_value={'id': 'ii_os_1'}) as mock_ii,
        ):
            res = consolidar_consumo_na_fatura(
                self.assinatura,
                'in_os_snap_01',
                self.marco,
                timezone.now(),
                get_payment_gateway(),
                invoice_data={'customer': 'cus_alfa_hibrido', 'currency': 'brl'},
            )
            self.assertTrue(res['consolidated'])
            self.assertEqual(res['pedidos_faturados'], 2)
            self.assertEqual(mock_ii.call_count, 1)

        snaps = dict(
            ConsumoVendaFaturada.objects.filter(
                empresa=self.empresa,
                stripe_invoice_id='in_os_snap_01',
            ).values_list('venda_id', 'pedido_pap_snapshot')
        )
        self.assertEqual(snaps, {v_so_os.pk: 'OS-12574916', v_ambos.pk: 'PAP-777888'})

    def test_patch_corte_datetime_local_timezone_brt_modo_volume_e_diagnostico(self):
        from datetime import date, datetime
        from zoneinfo import ZoneInfo
        from django.test import override_settings

        tz_sp = ZoneInfo('America/Sao_Paulo')
        # Venda antes do corte (novembro/2026) -> deve contar em "antes_do_corte"
        self._criar_venda(
            ordem_servico='OS-NOV-01',
            data_pedido=datetime(2026, 11, 20, 14, 0, tzinfo=tz_sp),
            data_instalacao=date(2026, 11, 22),
            status_nome='INSTALADA',
            cpf_sufixo='501',
        )
        # Venda instalada em 01/12/2026 -> com corte "2026-12-01T23:06" BRT (= 2026-12-02 02:06 UTC),
        # DEVE entrar porque a data local BRT do corte é 2026-12-01!
        v_inst_dia1 = self._criar_venda(
            ordem_servico='OS-DEZ-01',
            data_pedido=datetime(2026, 12, 1, 10, 0, tzinfo=tz_sp),  # antes de 23:06 BRT
            data_instalacao=date(2026, 12, 1),
            status_nome='  Instálada  ',  # com acento e espaços -> normaliza para 'instalada'
            cpf_sufixo='502',
        )
        # Venda criada após o corte (02/12/2026 10:00 BRT) com ordem_servico -> entra como PEDIDO_PAP
        v_ped_dia2 = self._criar_venda(
            ordem_servico='OS-DEZ-02',
            data_pedido=datetime(2026, 12, 2, 10, 0, tzinfo=tz_sp),
            cpf_sufixo='503',
        )
        # Venda criada após o corte sem pedido_pap nem ordem_servico -> não entra
        self._criar_venda(
            pedido_pap=None,
            ordem_servico=None,
            data_pedido=datetime(2026, 12, 3, 10, 0, tzinfo=tz_sp),
            cpf_sufixo='504',
        )

        with override_settings(STRIPE_SECRET_KEY=''):
            # 1) Atualiza corte usando datetime-local SEM offset ("2026-12-01T23:06")
            r_patch = self.client.patch(
                f'/api/platform/tenants/{self.empresa.slug}/',
                data=json.dumps({'inicio_cobranca_variavel': '2026-12-01T23:06'}),
                content_type='application/json',
                **_bearer(self.admin),
            )
            self.assertEqual(r_patch.status_code, 200)
            self.assinatura.refresh_from_db()
            # 01/12/2026 23:06 America/Sao_Paulo (UTC-3) == 02/12/2026 02:06 UTC
            self.assertEqual(
                self.assinatura.inicio_cobranca_variavel.astimezone(tz_sp).strftime('%Y-%m-%d %H:%M'),
                '2026-12-01 23:06',
            )
            audit = PlatformAuditLog.objects.filter(
                acao='TENANT_UPDATED',
                tenant_alvo=self.empresa,
            ).order_by('-timestamp').first()
            self.assertIsNotNone(audit)
            self.assertIn('inicio_cobranca_variavel_novo', audit.metadados)

            # 2) Altera o plano para modo VOLUME
            r_plan = self.client.patch(
                f'/api/platform/plans/{self.plano_hibrido.pk}/',
                data=json.dumps({'modo_faixa_pedido': 'VOLUME'}),
                content_type='application/json',
                **_bearer(self.admin),
            )
            self.assertEqual(r_plan.status_code, 200)

        # 3) usage-preview reflete IMEDIATAMENTE modo VOLUME, corte BRT, instalacao de 01/12 e diagnostico
        r_prev = self.client.get(
            f'/api/platform/billing/tenants/{self.empresa.slug}/usage-preview/',
            **_bearer(self.admin),
        )
        self.assertEqual(r_prev.status_code, 200)
        body = r_prev.json()
        self.assertEqual(body['previa']['modo_faixa_pedido'], 'VOLUME')
        self.assertEqual(body['previa']['pedidos_pap']['quantidade'], 1)  # v_ped_dia2
        self.assertEqual(body['previa']['vendas_instaladas']['quantidade'], 1)  # v_inst_dia1 (01/12)
        self.assertEqual(body['previa']['total_estimado'], '205.70')  # 199.00 + 0.70 + 6.00

        diag = body['diagnostico']
        self.assertEqual(diag['total_vendas_ativas'], 4)
        self.assertEqual(diag['vendas_com_identificador_pedido_total'], 3)
        self.assertEqual(diag['vendas_instaladas_status_valido_total'], 2)
        self.assertEqual(diag['pedidos_pap_antes_do_corte'], 2)  # OS-NOV-01 + OS-DEZ-01 (10:00 < 23:06)
        self.assertEqual(diag['instaladas_antes_do_corte'], 1)  # 22/11 < 01/12

        pendentes = body['vendas_pendentes']
        self.assertEqual(len(pendentes), 2)
        tipos_e_ids = {(p['tipo'], p['venda_id'], p['pedido_pap']) for p in pendentes}
        self.assertEqual(
            tipos_e_ids,
            {
                ('PEDIDO_PAP', v_ped_dia2.pk, 'OS-DEZ-02'),
                ('VENDA_INSTALADA', v_inst_dia1.pk, 'OS-DEZ-01'),
            },
        )

    def test_performance_assert_num_queries_e_amostra_limitada_sem_afetar_consolidacao(self):
        from datetime import timedelta
        from unittest.mock import patch
        from django.test import override_settings
        from billing.models import ConsumoVendaFaturada
        from billing.usage_service import consolidar_consumo_na_fatura, simular_consumo_atual
        from crm_app.models import Cliente, StatusCRM, Venda
        from tenants.utils import tenant_context

        total_novas = 65
        with tenant_context(self.empresa):
            cliente, _ = Cliente.all_objects.get_or_create(
                empresa=self.empresa,
                cpf_cnpj='99988877700',
                defaults={'nome_razao_social': 'Cliente Volume'},
            )
            st_inst, _ = StatusCRM.all_objects.get_or_create(
                empresa=self.empresa,
                nome='INSTALADA',
                tipo='Esteira',
            )
            st_agend, _ = StatusCRM.all_objects.get_or_create(
                empresa=self.empresa,
                nome='Agendada',
                tipo='Esteira',
            )
            # 65 vendas elegíveis (acima do limite de amostra 50)
            novas = [
                Venda(
                    empresa=self.empresa,
                    cliente=cliente,
                    ativo=True,
                    ordem_servico=f'OS-PERF-{i:03d}',
                    data_pedido=self.marco + timedelta(hours=i + 1),
                    data_instalacao=(self.marco + timedelta(days=1)).date(),
                    status_esteira=st_inst,
                )
                for i in range(total_novas)
            ]
            # 5 vendas legadas anteriores ao corte
            for j in range(5):
                novas.append(
                    Venda(
                        empresa=self.empresa,
                        cliente=cliente,
                        ativo=True,
                        ordem_servico=f'OS-OLD-{j:03d}',
                        data_pedido=self.marco - timedelta(days=20 + j),
                        data_instalacao=(self.marco - timedelta(days=15)).date(),
                        status_esteira=st_inst,
                    )
                )
            # 1 venda sem identificador (espaços em branco) e status Agendada
            novas.append(
                Venda(
                    empresa=self.empresa,
                    cliente=cliente,
                    ativo=True,
                    pedido_pap='   ',
                    ordem_servico='  ',
                    data_pedido=self.marco + timedelta(hours=2),
                    data_instalacao=None,
                    status_esteira=st_agend,
                )
            )
            Venda.all_objects.bulk_create(novas)

        # 1) Prévia com diagnóstico: exatamente 6 queries SQL
        #    (StatusCRM + aggregate janela ciclo com ~Exists + aggregate diagnóstico sem EXISTS + faturados + 2 amostras [:50])
        with self.assertNumQueries(6):
            prev_diag = simular_consumo_atual(self.assinatura, incluir_diagnostico=True)

        self.assertEqual(prev_diag['pedidos_pap']['quantidade'], total_novas)
        self.assertEqual(prev_diag['vendas_instaladas']['quantidade'], total_novas)
        self.assertEqual(len(prev_diag['amostra_pedidos']), 50)
        self.assertEqual(len(prev_diag['amostra_instaladas']), 50)
        self.assertEqual(len(prev_diag['vendas_pendentes']), 50)
        self.assertEqual(prev_diag['diagnostico']['total_vendas_ativas'], total_novas + 6)
        self.assertEqual(prev_diag['diagnostico']['pedidos_pap_antes_do_corte'], 5)
        self.assertEqual(prev_diag['diagnostico']['instaladas_antes_do_corte'], 5)

        # 2) Prévia enxuta (sem diagnóstico, ex. /meu-plano/): exatamente 4 queries SQL
        with self.assertNumQueries(4):
            prev_enxuta = simular_consumo_atual(self.assinatura, incluir_diagnostico=False)
        self.assertEqual(prev_enxuta['pedidos_pap']['quantidade'], total_novas)
        self.assertEqual(prev_enxuta['vendas_instaladas']['quantidade'], total_novas)

        # 3) Consolidação na fatura NÃO trunca em 50: fatura 100% das 65 vendas elegíveis
        chave_mock = 'sk_' + 'test_' + 'perf_consolidacao'
        with (
            override_settings(STRIPE_SECRET_KEY=chave_mock),
            patch('stripe.InvoiceItem.create', return_value={'id': 'ii_perf_1'}),
        ):
            from billing.gateways import get_payment_gateway
            res_cons = consolidar_consumo_na_fatura(
                self.assinatura,
                'in_perf_65',
                self.marco,
                timezone.now() + timedelta(days=1),
                get_payment_gateway(),
                invoice_data={'customer': 'cus_alfa_hibrido', 'currency': 'brl'},
            )

        self.assertTrue(res_cons['consolidated'])
        self.assertEqual(res_cons['pedidos_faturados'], total_novas)
        self.assertEqual(res_cons['instaladas_faturadas'], total_novas)
        self.assertEqual(
            ConsumoVendaFaturada.objects.filter(stripe_invoice_id='in_perf_65').count(),
            total_novas * 2,
        )

        # 4) Após faturar tudo, ~Exists retorna 0 pendentes em apenas 4 queries (sem buscar amostras)
        with self.assertNumQueries(4):
            prev_pos = simular_consumo_atual(self.assinatura, incluir_diagnostico=True)
        self.assertEqual(prev_pos['pedidos_pap']['quantidade'], 0)
        self.assertEqual(prev_pos['vendas_instaladas']['quantidade'], 0)
        self.assertEqual(prev_pos['diagnostico']['pedidos_pap_ja_faturados'], total_novas)
        self.assertEqual(prev_pos['diagnostico']['instaladas_ja_faturadas'], total_novas)





