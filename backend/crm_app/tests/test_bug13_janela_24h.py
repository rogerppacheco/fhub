"""BUG-13: texto livre de cobrança só sai com janela de 24h aberta."""
from __future__ import annotations

from datetime import date, timedelta
from unittest.mock import patch

from django.test import TestCase, override_settings
from django.utils import timezone

from crm_app.models import ContratoM10, FaturaM10, HistoricoEnvioQualidade, WhatsAppChannel, WhatsAppConversation
from crm_app.scheduler import _auditoria_fallback_sync_enabled
from crm_app.services.qualidade_service import enviar_cobranca_whatsapp
from crm_app.services.whatsapp.nio_templates import (
    ERRO_JANELA_24H_FECHADA,
    janela_24h_aberta_para_cliente,
    tentar_enviar_ou_texto,
)
from tenants.models import Empresa
from tenants.utils import tenant_context


@override_settings(WHATSAPP_USE_NIO_TEMPLATES=True)
class Bug13Janela24hTests(TestCase):
    def setUp(self):
        self.emp_a = Empresa.objects.create(nome="Empresa A 24h", slug="emp-a-24h", ativo=True)
        self.emp_b = Empresa.objects.create(nome="Empresa B 24h", slug="emp-b-24h", ativo=True)
        self.tel = "31988887777"
        with tenant_context(self.emp_a):
            self.canal_a = WhatsAppChannel.objects.create(
                role=WhatsAppChannel.ROLE_CLIENTE,
                provider=WhatsAppChannel.PROVIDER_WHATSATENDE,
            )
        with tenant_context(self.emp_b):
            self.canal_b = WhatsAppChannel.objects.create(
                role=WhatsAppChannel.ROLE_CLIENTE,
                provider=WhatsAppChannel.PROVIDER_WHATSATENDE,
            )

    def _conversa(self, empresa, canal, janela):
        with tenant_context(empresa):
            return WhatsAppConversation.objects.create(
                channel=canal,
                telefone=self.tel,
                janela_aberta_ate=janela,
            )

    def test_janela_null_e_expirada_ficam_fechadas(self):
        self._conversa(self.emp_a, self.canal_a, None)
        self.assertFalse(janela_24h_aberta_para_cliente(self.emp_a.id, self.tel))
        WhatsAppConversation.all_objects.filter(empresa_id=self.emp_a.id).update(
            janela_aberta_ate=timezone.now() - timedelta(minutes=1)
        )
        self.assertFalse(janela_24h_aberta_para_cliente(self.emp_a.id, self.tel))

    def test_janela_aberta_em_a_nao_libera_b(self):
        self._conversa(self.emp_a, self.canal_a, timezone.now() + timedelta(hours=2))
        self._conversa(self.emp_b, self.canal_b, None)
        self.assertTrue(janela_24h_aberta_para_cliente(self.emp_a.id, self.tel))
        self.assertFalse(janela_24h_aberta_para_cliente(self.emp_b.id, self.tel))

    @patch("crm_app.whatsapp_service.WhatsAppService.para_cliente")
    @patch("crm_app.services.whatsapp.nio_templates.enviar_template_cliente")
    def test_template_falhou_janela_fechada_nao_envia_texto(self, mock_tpl, mock_cli):
        mock_tpl.return_value = (False, {"error": "template recusado pela Meta"})
        self._conversa(self.emp_a, self.canal_a, None)
        with tenant_context(self.emp_a):
            ok, resp, canal = tentar_enviar_ou_texto(
                self.tel,
                "nio_fatura_cobranca_recorrente_v1",
                ["Bom dia", "Cliente", "Fatura 1", "R$ 10,00", "01/01/2026"],
                "texto livre",
                empresa_id=self.emp_a.id,
            )
        self.assertFalse(ok)
        self.assertEqual(canal, "template")
        self.assertEqual(resp.get("error"), "template recusado pela Meta")
        mock_cli.return_value.enviar_mensagem_texto.assert_not_called()

    @patch("crm_app.whatsapp_service.WhatsAppService.para_cliente")
    @patch("crm_app.services.whatsapp.nio_templates.enviar_template_cliente")
    def test_template_falhou_janela_aberta_faz_fallback(self, mock_tpl, mock_cli):
        mock_tpl.return_value = (False, {"error": "template recusado pela Meta"})
        mock_cli.return_value.enviar_mensagem_texto.return_value = (True, {"messages": [{"id": "wamid"}]})
        self._conversa(self.emp_a, self.canal_a, timezone.now() + timedelta(hours=1))
        with tenant_context(self.emp_a):
            ok, resp, canal = tentar_enviar_ou_texto(
                self.tel,
                "nio_fatura_cobranca_recorrente_v1",
                ["Bom dia", "Cliente", "Fatura 1", "R$ 10,00", "01/01/2026"],
                "texto livre",
                empresa_id=self.emp_a.id,
            )
        self.assertTrue(ok)
        self.assertEqual(canal, "texto")
        self.assertIn("template recusado", str(resp.get("erro_template")))
        mock_cli.return_value.enviar_mensagem_texto.assert_called_once()

    def _contrato_cobravel(self, empresa):
        with tenant_context(empresa):
            contrato = ContratoM10.objects.create(
                numero_contrato=f"CTR-{empresa.slug}",
                ordem_servico=f"OS-{empresa.id}",
                cliente_nome="Cliente Teste",
                cpf_cliente="00000000000",
                data_instalacao=date(2026, 1, 10),
                plano_original="Fibra",
                plano_atual="Fibra",
                valor_plano=99.90,
            )
            fatura, _ = FaturaM10.objects.get_or_create(
                contrato=contrato,
                numero_fatura=1,
                defaults={
                    "valor": 99.90,
                    "data_vencimento": date(2026, 2, 10),
                    "codigo_pix": "pix-teste",
                },
            )
            fatura.valor = 99.90
            fatura.codigo_pix = "pix-teste"
            fatura.data_vencimento = date(2026, 2, 10)
            fatura.save()
            return contrato, fatura

    @patch("crm_app.whatsapp_service.WhatsAppService.para_cliente")
    def test_roteiro1_janela_fechada_nao_chama_meta(self, mock_cli):
        contrato, fatura = self._contrato_cobravel(self.emp_a)
        self._conversa(self.emp_a, self.canal_a, None)
        with tenant_context(self.emp_a):
            resultado = enviar_cobranca_whatsapp(
                contrato.id,
                fatura.id,
                user=None,
                telefone_override=self.tel,
                modo="roteiro1",
            )
        self.assertFalse(resultado.get("ok"))
        self.assertEqual(resultado.get("erro"), ERRO_JANELA_24H_FECHADA)
        mock_cli.return_value.enviar_mensagem_texto.assert_not_called()
        hist = HistoricoEnvioQualidade.all_objects.filter(contrato_id=contrato.id).latest("id")
        self.assertFalse(hist.sucesso)
        self.assertEqual(hist.erro, ERRO_JANELA_24H_FECHADA)

    @patch("crm_app.whatsapp_service.WhatsAppService.para_cliente")
    @patch("crm_app.services.whatsapp.nio_templates.enviar_template_cliente")
    def test_historico_grava_erro_original_do_template(self, mock_tpl, mock_cli):
        mock_tpl.return_value = (False, {"error": "template pausado"})
        contrato, fatura = self._contrato_cobravel(self.emp_a)
        self._conversa(self.emp_a, self.canal_a, timezone.now() - timedelta(hours=1))
        with tenant_context(self.emp_a):
            resultado = enviar_cobranca_whatsapp(
                contrato.id,
                fatura.id,
                user=None,
                telefone_override=self.tel,
                modo="template",
            )
        self.assertFalse(resultado.get("ok"))
        self.assertIn("template pausado", str(resultado.get("erro")))
        self.assertNotIn("24-hour window", str(resultado.get("erro")).lower())
        mock_cli.return_value.enviar_mensagem_texto.assert_not_called()
        hist = HistoricoEnvioQualidade.all_objects.filter(contrato_id=contrato.id).latest("id")
        self.assertIn("template pausado", hist.erro or "")


class AuditoriaFallbackFlagTests(TestCase):
    @override_settings(AUDITORIA_FALLBACK_SYNC_ENABLED=True)
    def test_flag_booleana_true(self):
        self.assertTrue(_auditoria_fallback_sync_enabled())

    @override_settings(AUDITORIA_FALLBACK_SYNC_ENABLED=False)
    def test_flag_booleana_false(self):
        self.assertFalse(_auditoria_fallback_sync_enabled())

    @override_settings(AUDITORIA_FALLBACK_SYNC_ENABLED="sim")
    def test_flag_texto_sim(self):
        self.assertTrue(_auditoria_fallback_sync_enabled())
