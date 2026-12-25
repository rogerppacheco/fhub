"""Testes de isolamento multi-tenant do Commit 3 (envio async + import FPD async + job 09:00)."""
from __future__ import annotations

import threading
from datetime import date
from io import StringIO
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, TransactionTestCase

from crm_app.models import (
    ContratoM10,
    FaturaM10,
    ImportacaoFPD,
    LogImportacaoFPD,
)
from crm_app.services.qualidade_service import (
    FILA_ATRASADOS,
    _chave_lock_envio_atrasados,
    iniciar_envio_atrasados_async,
)
from crm_app.views import ImportarFPDView
from tenants.models import Empresa
from tenants.utils import get_current_tenant, tenant_context

User = get_user_model()


class EnvioAtrasadosAsyncTenantTests(TransactionTestCase):
    def setUp(self):
        cache.clear()
        self.emp_a = Empresa.objects.create(nome="Empresa A Async", slug="emp-a-async")
        self.emp_b = Empresa.objects.create(nome="Empresa B Async", slug="emp-b-async")
        self.user_b = User.objects.create_user(username="user_b_async", password="x", empresa=self.emp_b)

    def tearDown(self):
        cache.clear()

    @patch("crm_app.services.qualidade_service.preview_envio_atrasados")
    @patch("crm_app.services.qualidade_service.enviar_cobranca_atrasados_lote")
    def test_thread_propaga_tenant_context_e_libera_lock(self, mock_lote, mock_preview):
        mock_preview.return_value = {"a_enviar": 3, "elegiveis": 3}
        tenants_vistos: list[int | None] = []
        evento = threading.Event()

        def fake_lote(**kwargs):
            t = get_current_tenant()
            tenants_vistos.append(t.pk if t else None)
            evento.set()
            return {"ok": True, "enviados": 3}

        mock_lote.side_effect = fake_lote

        with tenant_context(self.emp_b):
            res = iniciar_envio_atrasados_async(
                lente="vencimento",
                mes="2026-03",
                user=self.user_b,
                fila=FILA_ATRASADOS,
            )

        self.assertTrue(res["ok"])
        self.assertTrue(res["iniciado"])
        self.assertTrue(evento.wait(timeout=5.0), "Thread de envio atrasados não executou a tempo")
        self.assertEqual(tenants_vistos, [self.emp_b.pk])

        # Aguarda encerramento da thread para conferir liberação do lock
        for th in threading.enumerate():
            if th.name == f"qualidade-envio-atrasados-emp-{self.emp_b.pk}":
                th.join(timeout=5.0)
        lock_key = _chave_lock_envio_atrasados(self.emp_b.pk, "vencimento", "2026-03", FILA_ATRASADOS)
        self.assertIsNone(cache.get(lock_key))

    @patch("crm_app.services.qualidade_service.preview_envio_atrasados")
    @patch("crm_app.services.qualidade_service.enviar_cobranca_atrasados_lote")
    def test_lock_bloqueia_clique_duplo_mesma_empresa_sem_bloquear_outra(self, mock_lote, mock_preview):
        mock_preview.return_value = {"a_enviar": 2, "elegiveis": 2}
        iniciou = threading.Event()
        liberar = threading.Event()

        def fake_lote_lento(**kwargs):
            iniciou.set()
            liberar.wait(timeout=5.0)
            return {"ok": True, "enviados": 2}

        mock_lote.side_effect = fake_lote_lento

        with tenant_context(self.emp_b):
            res1 = iniciar_envio_atrasados_async(
                lente="vencimento",
                mes="2026-04",
                user=self.user_b,
                fila=FILA_ATRASADOS,
            )
        self.assertTrue(res1["iniciado"])
        self.assertTrue(iniciou.wait(timeout=5.0))

        # Segundo clique na mesma empresa -> bloqueado pelo lock!
        with tenant_context(self.emp_b):
            res2 = iniciar_envio_atrasados_async(
                lente="vencimento",
                mes="2026-04",
                user=self.user_b,
                fila=FILA_ATRASADOS,
            )
        self.assertFalse(res2["ok"])
        self.assertFalse(res2["iniciado"])
        self.assertTrue(res2.get("bloqueado_lock"))

        # Outro tenant (emp_a) NÃO fica bloqueado!
        user_a = User.objects.create_user(username="user_a_async", password="x", empresa=self.emp_a)
        with tenant_context(self.emp_a):
            res_a = iniciar_envio_atrasados_async(
                lente="vencimento",
                mes="2026-04",
                user=user_a,
                fila=FILA_ATRASADOS,
            )
        self.assertTrue(res_a["iniciado"])

        liberar.set()
        for th in threading.enumerate():
            if th.name.startswith("qualidade-envio-atrasados-emp-"):
                th.join(timeout=5.0)


class ImportacaoFPDAsyncTenantTests(TestCase):
    def setUp(self):
        self.emp_a = Empresa.objects.create(nome="Empresa A FPD", slug="emp-a-fpd")
        self.emp_b = Empresa.objects.create(nome="Empresa B FPD", slug="emp-b-fpd")
        self.user_b = User.objects.create_user(username="user_b_fpd", password="x", empresa=self.emp_b)

    def test_processar_fpd_interno_propaga_tenant_b_e_isola_da_empresa_a(self):
        with tenant_context(self.emp_b):
            log_b = LogImportacaoFPD.objects.create(
                nome_arquivo="fpd_b.csv",
                usuario=self.user_b,
                status="PROCESSANDO",
            )

        csv_bytes = (
            "NR_ORDEM,ID_CONTRATO,NR_FATURA,DT_VENC_ORIG,DS_STATUS_FATURA,DS_SIT_FATURA,VL_FATURA,INDICADOR\n"
            "88776655,CTR8877,FAT001,2026-03-10,NAO_PAGO,ABERTA,99.90,FPD\n"
        ).encode("utf-8")

        view = ImportarFPDView()
        # Simula execução em thread sem tenant_context prévio
        view._processar_fpd_interno(
            log_b.id,
            csv_bytes,
            "fpd_b.csv",
            self.user_b.id,
            empresa_id=self.emp_b.pk,
        )

        with tenant_context(self.emp_b):
            log_b.refresh_from_db()
            self.assertIn(log_b.status, ("SUCESSO", "PARCIAL"))
            self.assertEqual(ImportacaoFPD.objects.filter(nr_ordem="88776655").count(), 1)

        with tenant_context(self.emp_a):
            self.assertEqual(ImportacaoFPD.objects.filter(nr_ordem="88776655").count(), 0)

    def test_processar_fpd_interno_marca_erro_em_excecao(self):
        with tenant_context(self.emp_b):
            log_b = LogImportacaoFPD.objects.create(
                nome_arquivo="quebrado.csv",
                usuario=self.user_b,
                status="PROCESSANDO",
            )

        view = ImportarFPDView()
        with patch.object(
            ImportarFPDView,
            "_executar_processamento_fpd_no_tenant",
            side_effect=RuntimeError("Erro simulado FPD"),
        ):
            view._processar_fpd_interno(
                log_b.id,
                b"invalido",
                "quebrado.csv",
                self.user_b.id,
                empresa_id=self.emp_b.pk,
            )

        log_atualizado = LogImportacaoFPD.all_objects.get(id=log_b.id)
        self.assertEqual(log_atualizado.status, "ERRO")
        self.assertIn("Erro simulado FPD", log_atualizado.mensagem_erro or "")


class EnviarTemplatesCobrancaCommandTenantTests(TestCase):
    def setUp(self):
        self.emp_a = Empresa.objects.create(nome="Empresa A Job", slug="emp-a-job", ativo=True)
        self.emp_b = Empresa.objects.create(nome="Empresa B Job", slug="emp-b-job", ativo=True)

    @patch("crm_app.management.commands.enviar_templates_cobranca_nio.listar_alvos_cobranca_templates")
    def test_command_itera_todas_empresas_e_isola_falha_de_uma(self, mock_alvos):
        tenants_processados: list[int] = []

        def fake_alvos(apenas="todos"):
            t = get_current_tenant()
            assert t is not None, "Command executou sem tenant_context!"
            tenants_processados.append(t.pk)
            if t.pk == self.emp_a.pk:
                raise RuntimeError("Falha simulada na Empresa A")
            return []

        mock_alvos.side_effect = fake_alvos

        out = StringIO()
        err = StringIO()
        call_command("enviar_templates_cobranca_nio", "--dry-run", stdout=out, stderr=err)

        self.assertIn(self.emp_a.pk, tenants_processados)
        self.assertIn(self.emp_b.pk, tenants_processados)
        self.assertIn("Falha simulada na Empresa A", err.getvalue())
        self.assertIn("empresas_com_erro=1", out.getvalue())
