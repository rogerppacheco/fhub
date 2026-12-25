"""Testes do Commit 3: afinidade determinística por tenant, estabilização fast-mode e guarda anti-invalidação."""

from __future__ import annotations

import tempfile
import time
from datetime import timedelta
from unittest.mock import MagicMock, patch

from django.core.cache import cache
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone

from crm_app import pap_session_store
from crm_app.pool_bo_pap import liberar_bo, obter_login_bo
from crm_app.services_pap_nio import PAPNioAutomation
from tenants.models import Empresa
from tenants.utils import tenant_context
from usuarios.models import CredencialRoboPAP


_CACHE_LOCAL = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "test-pap-afinidade-c3",
    }
}


def _estado_pap(token: str) -> dict:
    return {
        "cookies": [
            {"name": "pap_auth", "value": token, "domain": "pap.niointernet.com.br"}
        ],
        "origins": [],
    }


@override_settings(CACHES=_CACHE_LOCAL)
class AfinidadeDeterministicaPorTenantTests(TestCase):
    def setUp(self):
        cache.clear()
        self._tmpdir = tempfile.TemporaryDirectory()
        self._override = override_settings(
            PAP_SESSIONS_DIR=self._tmpdir.name,
            PAP_SESSIONS_FALLBACK_DIRS="",
        )
        self._override.enable()

        self.emp_a = Empresa.objects.create(nome="Tenant Afin A", slug="tenant-afin-a-c3", ativo=True)
        self.emp_b = Empresa.objects.create(nome="Tenant Afin B", slug="tenant-afin-b-c3", ativo=True)

        agora = timezone.now()
        with tenant_context(self.emp_a):
            self.bo_a1 = CredencialRoboPAP.objects.create(
                empresa=self.emp_a,
                funcao="WHATSAPP_BOT",
                matricula="TT300001",
                senha="secret-test-value-a1",
                ativo=True,
                ultimo_uso=agora - timedelta(minutes=2),
            )
            self.bo_a2 = CredencialRoboPAP.objects.create(
                empresa=self.emp_a,
                funcao="WHATSAPP_BOT",
                matricula="TT300002",
                senha="secret-test-value-a2",
                ativo=True,
                ultimo_uso=agora - timedelta(minutes=10),
            )
        with tenant_context(self.emp_b):
            self.bo_b1 = CredencialRoboPAP.objects.create(
                empresa=self.emp_b,
                funcao="WHATSAPP_BOT",
                matricula="TT300001",  # mesma matrícula de A1, outro tenant!
                senha="secret-test-value-b1",
                ativo=True,
                ultimo_uso=agora - timedelta(minutes=5),
            )
            self.bo_b2 = CredencialRoboPAP.objects.create(
                empresa=self.emp_b,
                funcao="WHATSAPP_BOT",
                matricula="TT300003",
                senha="secret-test-value-b2",
                ativo=True,
                ultimo_uso=agora - timedelta(minutes=1),
            )

    def tearDown(self):
        self._override.disable()
        self._tmpdir.cleanup()
        cache.clear()

    def test_escolhe_sempre_credencial_com_has_pap_auth_mais_fresca_no_tenant(self):
        # Na empresa A, BO A2 tem sessão PAP saudável e recente; BO A1 não tem sessão.
        pap_session_store.gravar_sessao_dados(self.emp_a.pk, self.bo_a2.matricula, _estado_pap("a2-ok"))
        # Na empresa B, BO B1 (mesma matrícula TT300001 de A1!) tem sessão saudável.
        pap_session_store.gravar_sessao_dados(self.emp_b.pk, self.bo_b1.matricula, _estado_pap("b1-ok"))

        with patch("crm_app.pool_bo_pap._registrar_historico_consulta_pap"), \
            patch("crm_app.pool_bo_pap._notificar_proximo_da_fila"):
            for _ in range(5):
                with tenant_context(self.emp_a):
                    bo, err = obter_login_bo("5511900000001", tipo_automacao="credito")
                    self.assertIsNone(err)
                    self.assertEqual(bo.id, self.bo_a2.id)
                    liberar_bo(bo.id, "5511900000001")

                with tenant_context(self.emp_b):
                    bo_b, err_b = obter_login_bo("5511900000002", tipo_automacao="credito")
                    self.assertIsNone(err_b)
                    self.assertEqual(bo_b.id, self.bo_b1.id)
                    liberar_bo(bo_b.id, "5511900000002")

    def test_desempate_deterministico_por_updated_at_e_renovacao(self):
        t_antigo = time.time() - 600
        t_recente = time.time() - 10
        cache.set(
            pap_session_store.chave_cache_estado(self.emp_a.pk, self.bo_a1.matricula),
            {"updated_at": t_antigo, "has_pap_auth": True, "state": _estado_pap("a1")},
            timeout=3600,
        )
        cache.set(
            pap_session_store.chave_cache_estado(self.emp_a.pk, self.bo_a2.matricula),
            {"updated_at": t_recente, "has_pap_auth": True, "state": _estado_pap("a2")},
            timeout=3600,
        )
        with tenant_context(self.emp_a), \
            patch("crm_app.pool_bo_pap._registrar_historico_consulta_pap"):
            bo, err = obter_login_bo("5511900000003", tipo_automacao="status")
        self.assertIsNone(err)
        self.assertEqual(bo.id, self.bo_a2.id)


class FastModeEstabilizacaoEGuardaInvalidacaoTests(SimpleTestCase):
    def test_estabilizacao_fast_aguarda_redirect_sso_concluir_sem_falso_negativo(self):
        pap = PAPNioAutomation("TT300010", "x", optimize_for_credit=True)
        urls = iter([
            "https://login.microsoftonline.com/common/oauth2/authorize",
            "https://pap.niointernet.com.br/callback",
            "https://pap.niointernet.com.br/administrativo/novo-pedido",
        ])
        fake_page = MagicMock()
        fake_page.query_selector.return_value = None
        type(fake_page).url = property(lambda _self: next(urls, "https://pap.niointernet.com.br/administrativo/novo-pedido"))
        pap.page = fake_page

        pap._aguardar_estabilizacao_pos_goto_fast(max_ms=1500, step_ms=250)
        # Esperou 400ms inicial + 2 passos de 250ms até pousar no PAP autenticado (parou cedo antes de 1500ms)
        self.assertEqual(fake_page.wait_for_timeout.call_count, 3)

    def test_estabilizacao_fast_para_imediatamente_se_formulario_login_visivel(self):
        pap = PAPNioAutomation("TT300011", "x", optimize_for_credit=True)
        fake_page = MagicMock()
        fake_page.url = "https://login.vtal.com/nidp/saml2/sso"
        fake_page.query_selector.return_value = object()  # formulário renderizado
        pap.page = fake_page

        pap._aguardar_estabilizacao_pos_goto_fast(max_ms=1500, step_ms=250)
        # Apenas o wait inicial de 400ms — não gastou o restante da janela
        self.assertEqual(fake_page.wait_for_timeout.call_count, 1)

    def test_fechar_sessao_nao_invalida_storage_em_erro_transitorio(self):
        for url_transitoria in ("about:blank", "chrome-error://chromewebdata/", ""):
            pap = PAPNioAutomation("TT300012", "x")
            fake_page = MagicMock()
            fake_page.is_closed.return_value = False
            fake_page.url = url_transitoria
            pap.page = fake_page
            pap.context = MagicMock()
            pap.browser = MagicMock()
            pap.sessao_iniciada = True
            pap._pap_slot_held = False
            pap._invalidar_storage_state = MagicMock()

            pap._fechar_sessao()
            pap._invalidar_storage_state.assert_not_called()

    def test_fechar_sessao_invalida_preservando_microsoft_quando_caiu_no_idp(self):
        pap = PAPNioAutomation("TT300013", "x")
        fake_page = MagicMock()
        fake_page.is_closed.return_value = False
        fake_page.url = "https://login.microsoftonline.com/tenant/oauth2"
        pap.page = fake_page
        pap.context = MagicMock()
        pap.browser = MagicMock()
        pap.sessao_iniciada = True
        pap._pap_slot_held = False
        pap._invalidar_storage_state = MagicMock()

        pap._fechar_sessao()
        pap._invalidar_storage_state.assert_called_once_with(preservar_microsoft=True)
