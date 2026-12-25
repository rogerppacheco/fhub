"""Testes do Commit 2: tenant_context na fila PAP, lookup CredencialRoboPAP e PEDIDO."""

from __future__ import annotations

from datetime import timedelta
from unittest.mock import MagicMock, patch

from django.test import TestCase
from django.utils import timezone

from crm_app.pap_job_fila import PapJobFila, enfileirar_job_pap
from crm_app.pool_bo_pap import _limpar_locks_expirados
from crm_app.services.pap_job_processor import processar_job
from crm_app.whatsapp_webhook_handler import (
    _executar_consulta_pedido_background,
    _obter_credencial_bo_por_id,
)
from tenants.models import Empresa
from tenants.utils import escopo_global, get_current_tenant, tenant_context
from usuarios.models import CredencialRoboPAP, Usuario


class PapCredencialETenantFilaTests(TestCase):
    def setUp(self):
        self.emp_a = Empresa.objects.create(
            nome="Tenant Alpha",
            slug="tenant-alpha-pap-c2",
            ativo=True,
        )
        self.emp_b = Empresa.objects.create(
            nome="Tenant Beta",
            slug="tenant-beta-pap-c2",
            ativo=True,
        )
        with tenant_context(self.emp_a):
            self.cred_a = CredencialRoboPAP.objects.create(
                empresa=self.emp_a,
                funcao="WHATSAPP_BOT",
                matricula="TT200001",
                senha="secret-test-value-a",
                ativo=True,
            )
        with tenant_context(self.emp_b):
            self.cred_b = CredencialRoboPAP.objects.create(
                empresa=self.emp_b,
                funcao="WHATSAPP_BOT",
                matricula="TT200002",
                senha="secret-test-value-b",
                ativo=True,
            )

    def test_obter_credencial_bo_por_id_consulta_credencial_robo_e_respeita_tenant(self):
        with tenant_context(self.emp_a):
            achou_a = _obter_credencial_bo_por_id(self.cred_a.id)
            nao_vaza_b = _obter_credencial_bo_por_id(self.cred_b.id)
        self.assertIsNotNone(achou_a)
        self.assertEqual(achou_a.id, self.cred_a.id)
        self.assertEqual(achou_a.matricula_pap, "TT200001")
        self.assertIsNone(nao_vaza_b)

        with tenant_context(self.emp_b):
            achou_b = _obter_credencial_bo_por_id(self.cred_b.id)
            nao_vaza_a = _obter_credencial_bo_por_id(self.cred_a.id)
        self.assertIsNotNone(achou_b)
        self.assertEqual(achou_b.id, self.cred_b.id)
        self.assertIsNone(nao_vaza_a)

    def test_enfileirar_e_processar_job_propaga_tenant_context_da_empresa_do_job(self):
        with tenant_context(self.emp_b):
            job = enfileirar_job_pap(
                "status_online",
                {"telefone": "5511900001111", "cpf": "12345678901"},
                telefone="5511900001111",
            )
        self.assertEqual(job.empresa_id, self.emp_b.pk)
        self.assertEqual(job.payload.get("empresa_id"), self.emp_b.pk)

        tenant_observado = {}

        def _fake_handler(job_arg):
            tenant_observado["tenant"] = get_current_tenant()
            tenant_observado["cred"] = _obter_credencial_bo_por_id(self.cred_b.id)

        # Fora de qualquer tenant_context (como no processo run_pap_worker)
        self.assertIsNone(get_current_tenant())
        with patch("crm_app.services.pap_job_processor._executar_handler", side_effect=_fake_handler):
            ok = processar_job(job)

        self.assertTrue(ok)
        self.assertIsNotNone(tenant_observado["tenant"])
        self.assertEqual(tenant_observado["tenant"].pk, self.emp_b.pk)
        self.assertIsNotNone(tenant_observado["cred"])
        self.assertEqual(tenant_observado["cred"].pk, self.cred_b.pk)
        # Após terminar, contexto volta limpo (sem vazamento)
        self.assertIsNone(get_current_tenant())

        job.refresh_from_db()
        self.assertEqual(job.status, PapJobFila.STATUS_CONCLUIDO)

    def test_limpar_locks_expirados_respeita_empresa_id(self):
        expirado = timezone.now() - timedelta(minutes=60)
        with escopo_global():
            CredencialRoboPAP.objects.filter(pk__in=[self.cred_a.pk, self.cred_b.pk]).update(
                em_uso=True,
                ultimo_uso=expirado,
            )
        with tenant_context(self.emp_a):
            liberados = _limpar_locks_expirados(empresa_id=self.emp_a.pk)
        self.assertEqual(liberados, 1)

        with escopo_global():
            self.cred_a.refresh_from_db()
            self.cred_b.refresh_from_db()
        self.assertFalse(self.cred_a.em_uso)
        self.assertTrue(self.cred_b.em_uso)


class PedidoIniciarSessaoEFinallyTests(TestCase):
    def setUp(self):
        self.emp = Empresa.objects.create(
            nome="Tenant Pedido",
            slug="tenant-pedido-pap-c2",
            ativo=True,
        )
        self.usuario = Usuario.objects.create_user(
            username="vendedor_pedido_c2",
            password="test-password-123",
            empresa=self.emp,
        )
        with tenant_context(self.emp):
            self.cred = CredencialRoboPAP.objects.create(
                empresa=self.emp,
                funcao="WHATSAPP_BOT",
                matricula="TT210001",
                senha="secret-test-value-p",
                ativo=True,
            )

    def test_pedido_chama_iniciar_sessao_e_fecha_em_finally_no_sucesso(self):
        chamadas = []
        fake_auto = MagicMock()

        def _iniciar():
            chamadas.append("iniciar_sessao")
            return True, "OK"

        def _consultar(cpf, os_prioridade_crm=None):
            chamadas.append("consulta_os")
            return True, "no_results", [], None

        def _fechar():
            chamadas.append("fechar_sessao")

        fake_auto.iniciar_sessao.side_effect = _iniciar
        fake_auto.consulta_os_por_cpf_com_resultado.side_effect = _consultar
        fake_auto._fechar_sessao.side_effect = _fechar

        with tenant_context(self.emp), \
            patch("crm_app.pool_bo_pap.obter_login_bo", return_value=(self.cred, None)), \
            patch("crm_app.pool_bo_pap.liberar_bo") as mock_liberar, \
            patch("crm_app.services_pap_nio.PAPNioAutomation", return_value=fake_auto) as mock_cls, \
            patch("crm_app.whatsapp_service.WhatsAppService") as mock_wpp, \
            patch("crm_app.whatsapp_webhook_handler._resetar_sessao_pedido"), \
            patch("crm_app.pool_bo_pap.atualizar_historico_consulta_pap_resultado"), \
            patch("crm_app.utils.obter_os_prioridade_crm_por_cpf", return_value=set()):
            _executar_consulta_pedido_background("5511900002222", self.usuario.id, "12345678901")

        self.assertEqual(chamadas, ["iniciar_sessao", "consulta_os", "fechar_sessao"])
        self.assertEqual(mock_cls.call_args.kwargs.get("empresa_id"), self.emp.pk)
        mock_liberar.assert_called_once_with(self.cred.id, "5511900002222")
        mock_wpp.return_value.enviar_mensagem_texto.assert_called_once()

    def test_pedido_fecha_sessao_no_finally_mesmo_quando_consulta_lanca_excecao(self):
        fake_auto = MagicMock()
        fake_auto.iniciar_sessao.return_value = (True, "OK")
        fake_auto.consulta_os_por_cpf_com_resultado.side_effect = RuntimeError("erro rede simulado")

        with tenant_context(self.emp), \
            patch("crm_app.pool_bo_pap.obter_login_bo", return_value=(self.cred, None)), \
            patch("crm_app.pool_bo_pap.liberar_bo") as mock_liberar, \
            patch("crm_app.services_pap_nio.PAPNioAutomation", return_value=fake_auto), \
            patch("crm_app.whatsapp_service.WhatsAppService") as mock_wpp, \
            patch("crm_app.whatsapp_webhook_handler._resetar_sessao_pedido"), \
            patch("crm_app.pool_bo_pap.atualizar_historico_consulta_pap_resultado"), \
            patch("crm_app.utils.obter_os_prioridade_crm_por_cpf", return_value=set()):
            _executar_consulta_pedido_background("5511900003333", self.usuario.id, "12345678901")

        fake_auto.iniciar_sessao.assert_called_once()
        fake_auto._fechar_sessao.assert_called_once()
        mock_liberar.assert_called_once_with(self.cred.id, "5511900003333")
        mock_wpp.return_value.enviar_mensagem_texto.assert_called_once()
