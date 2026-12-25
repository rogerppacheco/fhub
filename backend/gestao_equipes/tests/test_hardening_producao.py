"""Testes de hardening de produção: healthchecks, proteção de /metrics/,
cache Redis com fallback, headers de segurança e DRF throttling.
"""
from unittest.mock import patch

from django.conf import settings
from django.core.cache import cache
from django.test import Client, SimpleTestCase, TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from gestao_equipes.settings import build_caches_config
from tenants.models import Empresa
from usuarios.models import Usuario


class HealthcheckAndMetricsSecurityTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.empresa = Empresa.objects.create(
            nome='Empresa Hardening',
            slug='empresa-hardening',
            ativo=True,
        )
        cls.user_tenant = Usuario.objects.create_user(
            username='user.hardening',
            password='Password123!',
            empresa=cls.empresa,
            is_active=True,
        )
        cls.user_platform = Usuario.objects.create_user(
            username='admin.hardening',
            password='Password123!',
            is_superuser=True,
            is_staff=True,
            is_active=True,
        )

    def test_health_liveness_200(self):
        resp = Client().get('/health/')
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data['status'], 'ok')
        self.assertIn('service', data)

    def test_api_health_e_ready_saudaveis_retornam_200(self):
        for rota in ('/api/health/', '/ready/'):
            resp = Client().get(rota)
            self.assertEqual(resp.status_code, 200, msg=rota)
            data = resp.json()
            self.assertEqual(data['status'], 'ok')
            self.assertEqual(data['database'], 'up')
            self.assertEqual(data['cache'], 'up')
            self.assertIn('db_latency_ms', data)
            self.assertIn('cache_latency_ms', data)

    def test_api_health_e_ready_retornam_503_sem_vazar_traceback_quando_cache_falha(self):
        with patch('gestao_equipes.views_health.cache.set', side_effect=RuntimeError('segredo-redis-interno')):
            for rota in ('/api/health/', '/ready/'):
                resp = Client().get(rota)
                self.assertEqual(resp.status_code, 503, msg=rota)
                data = resp.json()
                self.assertEqual(data['status'], 'degraded')
                self.assertEqual(data['database'], 'up')
                self.assertEqual(data['cache'], 'down')
                self.assertNotIn('segredo-redis-interno', resp.content.decode('utf-8'))
                self.assertNotIn('detail', data)

    def test_api_health_retorna_503_sem_vazar_erro_quando_banco_falha(self):
        with patch('gestao_equipes.views_health.connection.cursor', side_effect=RuntimeError('senha-pg-secreta')):
            resp = Client().get('/api/health/')
            self.assertEqual(resp.status_code, 503)
            data = resp.json()
            self.assertEqual(data['status'], 'degraded')
            self.assertEqual(data['database'], 'down')
            self.assertNotIn('senha-pg-secreta', resp.content.decode('utf-8'))

    def test_metrics_rejeita_anonimo_e_usuario_comum_de_tenant(self):
        resp_anon = Client().get('/metrics/')
        self.assertEqual(resp_anon.status_code, 401)

        token_tenant = str(AccessToken.for_user(self.user_tenant))
        resp_tenant = Client().get(
            '/metrics/',
            HTTP_AUTHORIZATION=f'Bearer {token_tenant}',
        )
        self.assertEqual(resp_tenant.status_code, 403)

    def test_metrics_permite_platform_admin_via_jwt(self):
        token_admin = str(AccessToken.for_user(self.user_platform))
        resp = Client().get(
            '/metrics/',
            HTTP_AUTHORIZATION=f'Bearer {token_admin}',
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data['status'], 'ok')
        self.assertIn('cache_ok', data)

    @override_settings(METRICS_TOKEN='token-interno-metrics-teste')
    def test_metrics_permite_token_interno_e_rejeita_invalido(self):
        resp_bad = Client().get('/metrics/', HTTP_X_METRICS_TOKEN='errado')
        self.assertEqual(resp_bad.status_code, 401)

        resp_ok = Client().get(
            '/metrics/',
            HTTP_X_METRICS_TOKEN='token-interno-metrics-teste',
        )
        self.assertEqual(resp_ok.status_code, 200)
        self.assertEqual(resp_ok.json()['status'], 'ok')


class CacheAndProductionConfigTests(TestCase):
    def test_build_caches_usa_redis_quando_redis_url_definida(self):
        cfg = build_caches_config('redis://redis.railway.internal:6379/0', 1800, running_tests=False)
        default = cfg['default']
        self.assertEqual(default['BACKEND'], 'django.core.cache.backends.redis.RedisCache')
        # CACHES usa DB /1 derivado de REDIS_URL para não dividir DB /0 com o broker Celery
        self.assertEqual(default['LOCATION'], 'redis://redis.railway.internal:6379/1')
        self.assertEqual(default['KEY_PREFIX'], 'fhub')
        self.assertEqual(default['TIMEOUT'], 1800)

    def test_build_caches_fallback_para_database_cache_sem_redis_url(self):
        cfg = build_caches_config('', 1800, running_tests=False)
        default = cfg['default']
        self.assertEqual(default['BACKEND'], 'django.core.cache.backends.db.DatabaseCache')
        self.assertEqual(default['LOCATION'], 'django_cache_table')

    def test_storages_e_seguranca_de_producao_configurados(self):
        self.assertIn('staticfiles', settings.STORAGES)
        self.assertIn('default', settings.STORAGES)
        self.assertTrue(getattr(settings, 'SESSION_COOKIE_HTTPONLY', False))
        # Proxy do Railway termina HTTPS na borda: SECURE_SSL_REDIRECT deve permanecer False
        self.assertFalse(getattr(settings, 'SECURE_SSL_REDIRECT', False))
        if not settings.DEBUG:
            self.assertNotIn('.ngrok-free.app', settings.ALLOWED_HOSTS)
            self.assertNotIn('.ngrok.io', settings.ALLOWED_HOSTS)
            self.assertEqual(
                settings.SECURE_PROXY_SSL_HEADER,
                ('HTTP_X_FORWARDED_PROTO', 'https'),
            )
            self.assertTrue(settings.SECURE_CONTENT_TYPE_NOSNIFF)
            self.assertEqual(settings.SECURE_REFERRER_POLICY, 'same-origin')
            self.assertEqual(settings.SECURE_HSTS_SECONDS, 31536000)
            self.assertTrue(settings.SECURE_HSTS_INCLUDE_SUBDOMAINS)


class ThrottlingTests(TestCase):
    def setUp(self):
        cache.clear()

    def tearDown(self):
        cache.clear()

    def test_login_throttle_retorna_429_no_escopo_restrito(self):
        from rest_framework.throttling import ScopedRateThrottle

        taxas_restritas = {
            **settings.REST_FRAMEWORK.get('DEFAULT_THROTTLE_RATES', {}),
            'login': '2/min',
        }
        with patch.object(ScopedRateThrottle, 'THROTTLE_RATES', taxas_restritas):
            client = APIClient()
            r1 = client.post('/api/auth/login/', {'username': 'inexistente', 'password': 'x'})
            r2 = client.post('/api/auth/login/', {'username': 'inexistente', 'password': 'x'})
            r3 = client.post('/api/auth/login/', {'username': 'inexistente', 'password': 'x'})
            self.assertNotEqual(r1.status_code, 429)
            self.assertNotEqual(r2.status_code, 429)
            self.assertEqual(r3.status_code, 429)

    def test_token_refresh_usa_escopo_proprio_e_respeita_x_forwarded_for(self):
        from rest_framework.throttling import ScopedRateThrottle

        taxas_restritas = {
            **settings.REST_FRAMEWORK.get('DEFAULT_THROTTLE_RATES', {}),
            'token_refresh': '2/min',
        }
        with patch.object(ScopedRateThrottle, 'THROTTLE_RATES', taxas_restritas):
            client = APIClient()
            r1 = client.post(
                '/api/auth/token/refresh/',
                {'refresh': 'invalido'},
                HTTP_X_FORWARDED_FOR='198.51.100.10',
            )
            r2 = client.post(
                '/api/auth/token/refresh/',
                {'refresh': 'invalido'},
                HTTP_X_FORWARDED_FOR='198.51.100.10',
            )
            r3 = client.post(
                '/api/auth/token/refresh/',
                {'refresh': 'invalido'},
                HTTP_X_FORWARDED_FOR='198.51.100.10',
            )
            # Outro IP encaminhado pelo BFF não pode ser bloqueado pelo IP anterior
            r_outro_ip = client.post(
                '/api/auth/token/refresh/',
                {'refresh': 'invalido'},
                HTTP_X_FORWARDED_FOR='198.51.100.20',
            )
            self.assertNotEqual(r1.status_code, 429)
            self.assertNotEqual(r2.status_code, 429)
            self.assertEqual(r3.status_code, 429)
            self.assertNotEqual(r_outro_ip.status_code, 429)


class PublicUrlInternalHostFallbackTests(SimpleTestCase):
    @override_settings(
        SITE_URL='https://api.fhub.app.br',
        ALLOWED_HOSTS=['fhub-api.railway.internal', 'api.fhub.app.br'],
    )
    def test_prevenda_e_fatura_m10_nao_expoem_host_railway_internal(self):
        from types import SimpleNamespace
        from django.test import RequestFactory
        from crm_app.models import LinkPublicoPreVenda
        from crm_app.serializers import FaturaM10Serializer

        rf = RequestFactory()
        req_internal = rf.get('/api/crm/', HTTP_HOST='fhub-api.railway.internal:8080')
        req_public = rf.get('/api/crm/', HTTP_HOST='api.fhub.app.br', secure=True)

        link = LinkPublicoPreVenda(codigo_unico='abc-123')
        self.assertEqual(
            link.get_url_publica(req_internal),
            'https://api.fhub.app.br/prevenda-publica/abc-123/',
        )
        self.assertEqual(
            link.get_url_publica(req_public),
            'https://api.fhub.app.br/prevenda-publica/abc-123/',
        )

        fatura_fake = SimpleNamespace(
            pdf_url='',
            arquivo_pdf=SimpleNamespace(url='/media/faturas/fatura-1.pdf'),
        )
        ser_internal = FaturaM10Serializer(context={'request': req_internal})
        self.assertEqual(
            ser_internal.get_arquivo_pdf_url(fatura_fake),
            'https://api.fhub.app.br/media/faturas/fatura-1.pdf',
        )
        ser_public = FaturaM10Serializer(context={'request': req_public})
        self.assertEqual(
            ser_public.get_arquivo_pdf_url(fatura_fake),
            'https://api.fhub.app.br/media/faturas/fatura-1.pdf',
        )
