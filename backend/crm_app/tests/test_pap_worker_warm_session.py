"""Testes do Commit 4: BrowserContext quente em thread dedicada, LRU multitenant,
event loop asyncio real (0 SynchronousOnlyOperation), watchdog sem corrida,
renovação preventiva no mesmo holder e SIGTERM flush.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
import os
import tempfile
import threading
import time
from unittest.mock import MagicMock, patch

from django.core.cache import cache
from django.test import TestCase, TransactionTestCase, override_settings
from django.utils import timezone

from crm_app import pap_session_renewal, pap_session_store
from crm_app.management.commands.run_pap_worker import Command as PapWorkerCommand
from crm_app.models import AnaliseCreditoHistorico, SessaoWhatsapp
from crm_app.pap_job_fila import PapJobFila
from crm_app.pap_worker_warm_session import (
    PapWarmSessionHolder,
    executar_orm_em_thread_limpa,
)
from crm_app.services.credito_pap_service import EnderecoCredito, ResultadoViabilidade
from crm_app.whatsapp_webhook_handler import _executar_analise_credito_background
from tenants.models import Empresa
from tenants.utils import escopo_global, get_current_tenant, tenant_context
from usuarios.models import CredencialRoboPAP, Usuario


_CACHE_LOCAL = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "test-pap-warm-c4",
    }
}


def _estado_pap(tag: str) -> dict:
    return {
        "cookies": [
            {"name": "pap_auth", "value": f"tok-{tag}", "domain": "pap.niointernet.com.br"}
        ],
        "origins": [],
    }


class _FakePage:
    def __init__(self, url: str = "https://pap.niointernet.com.br/administrativo/novo-pedido"):
        self.url = url
        self._closed = False

    def is_closed(self) -> bool:
        return self._closed

    def close(self) -> None:
        self._closed = True


class _FakeBrowser:
    def __init__(self) -> None:
        self._connected = True

    def is_connected(self) -> bool:
        return self._connected


class _FakeContext:
    def __init__(self, main_page: _FakePage) -> None:
        self.pages = [main_page]


class _FakeAutomation:
    """Automação fake que persiste estado PAP saudável real no pap_session_store."""

    def __init__(self, **kwargs):
        self.matricula_pap = kwargs["matricula_pap"]
        self.senha_pap = kwargs["senha_pap"]
        self.empresa_id = kwargs["empresa_id"]
        self.vendedor_nome = kwargs.get("vendedor_nome", "")
        self.capture_screenshots = kwargs.get("capture_screenshots", False)
        self.optimize_for_credit = kwargs.get("optimize_for_credit", False)
        self.telefone_aviso_mfa = kwargs.get("telefone_aviso_mfa", "")
        self.url_pos_login = kwargs.get("url_pos_login")
        self.erros = []
        self.captured_global_xhrs = []

        self.page = _FakePage()
        self.browser = _FakeBrowser()
        self.context = _FakeContext(self.page)
        self.sessao_iniciada = False
        self.logado = False

        self.iniciar_calls = 0
        self.garantir_calls = 0
        self.persistir_calls = 0
        self.fechar_calls = 0
        self.created_in_thread = threading.get_ident()
        self.events: list[str] = []

    def iniciar_sessao(self):
        self.iniciar_calls += 1
        self.sessao_iniciada = True
        self.logado = True
        self._persistir_storage_state()
        return True, "Sessão iniciada com sucesso!"

    def garantir_sessao_ativa(self, url=None):
        self.garantir_calls += 1
        return True, "Sessão quente ativa."

    def _sessao_pap_autenticada(self) -> bool:
        return self.logado

    def _persistir_storage_state(self) -> None:
        self.persistir_calls += 1
        self.events.append("persistir")
        pap_session_store.gravar_sessao_dados(
            self.empresa_id,
            self.matricula_pap,
            _estado_pap(f"emp{self.empresa_id}-{self.matricula_pap}-{self.persistir_calls}"),
        )

    def _fechar_sessao(self, *, fazer_logout: bool = False):
        self.fechar_calls += 1
        self.events.append("fechar")
        self.sessao_iniciada = False
        self.logado = False


@override_settings(
    CACHES=_CACHE_LOCAL,
    PAP_WORKER_WARM_CONTEXT_ENABLED=True,
    PAP_WORKER_WARM_MAX_CONTEXTS=2,
)
class PapWarmHolderMultitenantLruTests(TestCase):
    def setUp(self):
        cache.clear()
        self._tmpdir = tempfile.TemporaryDirectory()
        self._override = override_settings(
            PAP_SESSIONS_DIR=self._tmpdir.name,
            PAP_SESSIONS_FALLBACK_DIRS="",
        )
        self._override.enable()

        self.criadas: list[_FakeAutomation] = []

        def _factory(**kwargs):
            inst = _FakeAutomation(**kwargs)
            self.criadas.append(inst)
            return inst

        self.holder = PapWarmSessionHolder(automation_factory=_factory, max_contexts=2)

    def tearDown(self):
        self.holder.encerrar()
        self._override.disable()
        self._tmpdir.cleanup()
        cache.clear()

    def test_isolamento_dois_tenants_mesma_matricula_em_thread_dedicada(self):
        main_tid = threading.get_ident()
        self.assertNotEqual(self.holder.worker_thread_id, main_tid)

        auto_a, ok_a, _ = self.holder.obter_ou_iniciar(
            empresa_id=11, matricula_pap="TT400001", senha_pap="s-a"
        )
        auto_b, ok_b, _ = self.holder.obter_ou_iniciar(
            empresa_id=22, matricula_pap="TT400001", senha_pap="s-b"
        )
        self.assertTrue(ok_a and ok_b)
        self.assertIsNot(auto_a, auto_b)
        self.assertEqual(auto_a.created_in_thread, self.holder.worker_thread_id)
        self.assertEqual(auto_b.created_in_thread, self.holder.worker_thread_id)
        self.assertEqual(self.holder.chaves_ativas(), [(11, "TT400001"), (22, "TT400001")])

        # Reuso quente preserva cada tenant separadamente
        auto_a2, ok_a2, _ = self.holder.obter_ou_iniciar(
            empresa_id=11, matricula_pap="TT400001", senha_pap="s-a"
        )
        self.assertTrue(ok_a2)
        self.assertIs(auto_a2, auto_a)
        self.assertEqual(auto_a.garantir_calls, 1)
        self.assertEqual(len(self.criadas), 2)

    def test_lru_eviction_salva_storage_state_antes_de_fechar_contexto_mais_antigo(self):
        # Abre (11, TT1) e (22, TT2). Depois toca (11, TT1) para tornar (22, TT2) o LRU.
        auto_1, _, _ = self.holder.obter_ou_iniciar(
            empresa_id=11, matricula_pap="TT400011", senha_pap="s1"
        )
        auto_2, _, _ = self.holder.obter_ou_iniciar(
            empresa_id=22, matricula_pap="TT400022", senha_pap="s2"
        )
        # Reusa (11, TT400011) -> move para MRU; (22, TT400022) vira o LRU
        self.holder.obter_ou_iniciar(
            empresa_id=11, matricula_pap="TT400011", senha_pap="s1"
        )
        auto_2.events.clear()

        # Abre 3º contexto (33, TT400033) com cap=2 -> despeja (22, TT400022) salvando antes!
        auto_3, ok_3, _ = self.holder.obter_ou_iniciar(
            empresa_id=33, matricula_pap="TT400033", senha_pap="s3"
        )
        self.assertTrue(ok_3)
        self.assertIsNotNone(auto_3)
        self.assertEqual(self.holder.chaves_ativas(), [(11, "TT400011"), (33, "TT400033")])

        # Garantir ordem estrita no despejado: persistir ANTES de fechar!
        self.assertEqual(auto_2.events, ["persistir", "fechar"])
        self.assertEqual(auto_1.fechar_calls, 0)
        # E o storage_state do despejado está salvo e íntegro no disco e cache
        meta_2 = pap_session_store.obter_metadados_sessao_cache(22, "TT400022")
        self.assertIsNotNone(meta_2)
        self.assertTrue(meta_2["has_pap_auth"])
        self.assertTrue(os.path.isfile(pap_session_store.caminho_sessao(22, "TT400022")))

    def test_reload_automatico_quando_redis_updated_at_mais_novo(self):
        auto_1, _, _ = self.holder.obter_ou_iniciar(
            empresa_id=15, matricula_pap="TT400015", senha_pap="s15"
        )
        self.assertEqual(len(self.criadas), 1)

        # Outro serviço gravou sessão mais nova (+60s) no Redis
        cache.set(
            pap_session_store.chave_cache_estado(15, "TT400015"),
            {
                "updated_at": time.time() + 60.0,
                "has_pap_auth": True,
                "state": _estado_pap("novo-outro-servico"),
            },
            timeout=3600,
        )

        auto_2, ok_2, _ = self.holder.obter_ou_iniciar(
            empresa_id=15, matricula_pap="TT400015", senha_pap="s15"
        )
        self.assertTrue(ok_2)
        self.assertIsNot(auto_2, auto_1)
        self.assertEqual(auto_1.fechar_calls, 1)
        self.assertEqual(len(self.criadas), 2)

    def test_sigterm_encerrar_faz_flush_de_todos_contextos_ativos(self):
        auto_1, _, _ = self.holder.obter_ou_iniciar(
            empresa_id=41, matricula_pap="TT400041", senha_pap="s1"
        )
        auto_2, _, _ = self.holder.obter_ou_iniciar(
            empresa_id=42, matricula_pap="TT400042", senha_pap="s2"
        )
        auto_1.events.clear()
        auto_2.events.clear()

        self.holder.encerrar()
        self.assertEqual(auto_1.events, ["persistir", "fechar"])
        self.assertEqual(auto_2.events, ["persistir", "fechar"])
        self.assertEqual(self.holder.chaves_ativas(), [])


@override_settings(
    CACHES=_CACHE_LOCAL,
    PAP_WORKER_WARM_CONTEXT_ENABLED=True,
    PAP_SESSION_RENEW_ENABLED=True,
    PAP_SESSION_RENEW_INTERVAL_MINUTES=45,
)
class AsyncioEventLoopAndTenantBridgeTests(TransactionTestCase):
    """Testes com banco transacional real (multi-thread) e event loop asyncio REAL."""

    def setUp(self):
        cache.clear()
        self._tmpdir = tempfile.TemporaryDirectory()
        self._override = override_settings(
            PAP_SESSIONS_DIR=self._tmpdir.name,
            PAP_SESSIONS_FALLBACK_DIRS="",
        )
        self._override.enable()

        self.emp_a = Empresa.objects.create(nome="Tenant Async A", slug="tenant-async-a-c4", ativo=True)
        self.emp_b = Empresa.objects.create(nome="Tenant Async B", slug="tenant-async-b-c4", ativo=True)
        self.user_b = Usuario.objects.create_user(
            username="vendedor_async_b_c4",
            password="test-password-123",
            empresa=self.emp_b,
            matricula_pap="TT999888",
        )
        with tenant_context(self.emp_a):
            self.cred_a = CredencialRoboPAP.objects.create(
                empresa=self.emp_a,
                funcao="WHATSAPP_BOT",
                matricula="TT500001",
                senha="secret-test-value-a",
                ativo=True,
            )
        with tenant_context(self.emp_b):
            self.cred_b = CredencialRoboPAP.objects.create(
                empresa=self.emp_b,
                funcao="WHATSAPP_BOT",
                matricula="TT500002",
                senha="secret-test-value-b",
                ativo=True,
            )
            SessaoWhatsapp.objects.create(
                telefone="5511999994444",
                etapa="credito_aguardando",
                dados_temp={},
            )

    def tearDown(self):
        self._override.disable()
        self._tmpdir.cleanup()
        cache.clear()

    def test_ponte_orm_preserva_tenant_context_sob_event_loop_asyncio_real(self):
        observado: dict = {}

        async def _dentro_loop_real():
            # Simula estar na thread do Playwright Sync com event loop asyncio ativo
            self.assertEqual(get_current_tenant().pk, self.emp_b.pk)

            def _query_tenant():
                observado["tenant_bridge"] = get_current_tenant().pk if get_current_tenant() else None
                observado["matriculas"] = list(
                    CredencialRoboPAP.objects.values_list("matricula", flat=True)
                )
                return observado["matriculas"]

            return executar_orm_em_thread_limpa(_query_tenant)

        with tenant_context(self.emp_b):
            res = asyncio.run(_dentro_loop_real())

        self.assertEqual(observado["tenant_bridge"], self.emp_b.pk)
        # Enxergou APENAS emp_b — ZERO vazamento de emp_a e ZERO fallback para Matriz!
        self.assertEqual(res, ["TT500002"])

    def test_credito_ciclo_completo_e_erro_contato_sob_event_loop_asyncio_real_zero_sync_error(self):
        """Prova 0 SynchronousOnlyOperation no ciclo completo e no early-return erro_contato
        executando dentro de um event loop asyncio REAL na thread dedicada do warm holder."""
        fake_auto_holder: list[MagicMock] = []

        def _criar_auto_credito(**kwargs):
            auto = _FakeAutomation(**kwargs)
            auto._preparar_novo_pedido_etapa1 = MagicMock(return_value=(True, "ok"))
            auto.listar_matriculas_vendedor_no_pap = MagicMock(return_value=["TT999888"])
            auto.obter_cache_matriculas_pap_dropdown = MagicMock(return_value=["TT999888"])
            auto._concluir_novo_pedido_etapa1 = MagicMock(return_value=(True, "ok"))
            auto.validar_tela_pronta_para_cep = MagicMock(return_value=(True, "ok"))
            auto.etapa3_cadastro_cliente = MagicMock(return_value=(True, "ok", {}))
            auto.etapa4_contato = MagicMock(
                return_value=(True, "APROVADO", "Cartão de Crédito e Boleto", None)
            )
            fake_auto_holder.append(auto)
            return auto

        holder = PapWarmSessionHolder(automation_factory=_criar_auto_credito, max_contexts=2)
        try:
            viab_ok = ResultadoViabilidade(
                sucesso=True,
                mensagem="viável",
                endereco=EnderecoCredito(cep="01001000", numero="100", referencia="Casa", logradouro="Rua A"),
                bloqueios=[],
            )
            mensagens_enviadas: list[str] = []

            class _FakeWpp:
                def enviar_mensagem_texto(self, tel, msg):
                    mensagens_enviadas.append(msg)
                    return True

            async def _rodar_job_com_loop_real():
                _executar_analise_credito_background(
                    "5511999994444",
                    self.user_b.id,
                    "52998224725",  # CPF matematicamente válido para teste sintético
                )

            with tenant_context(self.emp_b), \
                patch("crm_app.whatsapp_service.WhatsAppService", _FakeWpp), \
                patch("crm_app.services.credito_pap_service.consultar_viabilidade_com_fallback", return_value=viab_ok), \
                patch("crm_app.controle_tts_service.obter_matricula_tt_para_credito_pap", return_value="TT999888"), \
                patch("crm_app.controle_tts_service.registrar_uso_tt_credito"):
                # 1) Ciclo completo APROVADO dentro de event loop asyncio REAL na thread dedicada
                holder.executar_na_thread(lambda: asyncio.run(_rodar_job_com_loop_real()))

                # 2) Early-return erro_contato dentro de event loop asyncio REAL na MESMA thread quente!
                self.assertEqual(len(fake_auto_holder), 1)
                fake_auto_holder[0].etapa4_contato.return_value = (
                    False,
                    "Erro simulado etapa4 contato",
                    None,
                    None,
                )
                holder.executar_na_thread(lambda: asyncio.run(_rodar_job_com_loop_real()))

            # Nenhuma SynchronousOnlyOperation: 1 aprovação + 1 erro_contato entregues, contexto reutilizado (1 Chromium só!)
            self.assertEqual(len(fake_auto_holder), 1)
            self.assertEqual(fake_auto_holder[0].garantir_calls, 1)
            self.assertTrue(any("Crédito APROVADO" in m for m in mensagens_enviadas))
            self.assertTrue(any("Erro simulado etapa4 contato" in m for m in mensagens_enviadas))

            with tenant_context(self.emp_b):
                self.cred_b.refresh_from_db()
                self.assertFalse(self.cred_b.em_uso)
                self.assertEqual(AnaliseCreditoHistorico.objects.count(), 2)
        finally:
            holder.encerrar()

    def test_renovacao_preventiva_reaproveita_mesmo_holder_quente_multitenant(self):
        criadas: list[_FakeAutomation] = []

        def _factory(**kwargs):
            a = _FakeAutomation(**kwargs)
            criadas.append(a)
            return a

        holder = PapWarmSessionHolder(automation_factory=_factory, max_contexts=4)
        try:
            # Pré-aquece cred_b no holder
            auto_b, ok_b, _ = holder.obter_ou_iniciar(
                empresa_id=self.emp_b.pk,
                matricula_pap=self.cred_b.matricula,
                senha_pap=self.cred_b.senha,
            )
            self.assertTrue(ok_b)
            self.assertEqual(len(criadas), 1)

            # Renovação preventiva filtrada para emp_b reaproveita o MESMO Chromium (não cria 2º!)
            resumo = pap_session_renewal.renovar_sessoes_pap_pendentes(
                max_bos=1,
                force=True,
                empresa_id=self.emp_b.pk,
                warm_holder=holder,
            )
            self.assertEqual(resumo["ok"], 1)
            self.assertEqual(len(criadas), 1)
            self.assertEqual(auto_b.garantir_calls, 1)
            self.assertTrue(pap_session_renewal.renovacao_recente(self.emp_b.pk, self.cred_b.matricula))
            # emp_a não foi tocada!
            self.assertFalse(pap_session_renewal.renovacao_recente(self.emp_a.pk, self.cred_a.matricula))
        finally:
            holder.encerrar()

    def test_watchdog_ordem_estrita_reciclar_antes_de_liberar_em_uso_e_startup_orfao_por_tenant(self):
        eventos: list[str] = []
        liberar_handler_ev = threading.Event()

        # Coloca ambas credenciais em_uso=True
        with escopo_global():
            CredencialRoboPAP.objects.filter(pk__in=[self.cred_a.pk, self.cred_b.pk]).update(
                em_uso=True,
                ultimo_uso=timezone.now() - timedelta(seconds=5),
            )

        job_b = PapJobFila.objects.create(
            empresa=self.emp_b,
            tipo="status_online",
            payload={"telefone": "5511999994444", "cpf": "12345678901", "empresa_id": self.emp_b.pk},
            status=PapJobFila.STATUS_PROCESSANDO,
            iniciado_em=timezone.now(),
            telefone="5511999994444",
        )

        holder = PapWarmSessionHolder(automation_factory=_FakeAutomation, max_contexts=2)
        orig_reciclar = holder.reciclar

        def _reciclar_rastreado(*args, **kwargs):
            with escopo_global():
                self.cred_b.refresh_from_db()
                # CRÍTICO: ao reciclar, em_uso AINDA precisa estar True!
                self.assertTrue(self.cred_b.em_uso)
            eventos.append("reciclar")
            return orig_reciclar(*args, **kwargs)

        holder.reciclar = _reciclar_rastreado  # type: ignore[method-assign]

        def _handler_lento(_job):
            liberar_handler_ev.wait(timeout=2.0)

        cmd = PapWorkerCommand()
        orig_liberar = cmd._liberar_locks_timeout_job

        def _liberar_rastreado(j):
            eventos.append("liberar_em_uso")
            return orig_liberar(j)

        cmd._liberar_locks_timeout_job = _liberar_rastreado  # type: ignore[method-assign]

        try:
            # Libera a thread logo após o timeout (dentro do grace period)
            threading.Timer(0.25, liberar_handler_ev.set).start()
            with override_settings(
                PAP_WORKER_MIN_WATCHDOG_SECONDS=0.1,
                PAP_WORKER_WATCHDOG_HARD_EXIT_SECONDS=3.0,
            ), patch("crm_app.services.pap_job_processor._executar_handler", side_effect=_handler_lento), \
                patch("crm_app.management.commands.run_pap_worker._notificar_falha_definitiva"):
                travou = cmd._processar_com_timeout(job_b, timeout_seg=0.1, warm_holder=holder)

            self.assertTrue(travou)
            self.assertEqual(eventos, ["reciclar", "liberar_em_uso"])

            # emp_b liberada; emp_a (outro tenant) intacta em_uso=True!
            with escopo_global():
                self.cred_a.refresh_from_db()
                self.cred_b.refresh_from_db()
            self.assertFalse(self.cred_b.em_uso)
            self.assertTrue(self.cred_a.em_uso)

            # Agora simula startup após hard-exit por watchdog: só libera órfã da emp_b (que teve timeout), mantendo emp_a!
            with escopo_global():
                CredencialRoboPAP.objects.filter(pk=self.cred_b.pk).update(
                    em_uso=True,
                    ultimo_uso=timezone.now() - timedelta(minutes=2),
                )
            liberados_startup = cmd._liberar_credencial_orfa_apos_restart()
            self.assertEqual(liberados_startup, 1)
            with escopo_global():
                self.cred_a.refresh_from_db()
                self.cred_b.refresh_from_db()
            self.assertFalse(self.cred_b.em_uso)
            self.assertTrue(self.cred_a.em_uso)
        finally:
            holder.encerrar()
