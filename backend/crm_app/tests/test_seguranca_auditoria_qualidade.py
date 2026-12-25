"""Testes de segurança da Onda 1: webhook fail-closed, anti-SSRF e validação de pdf_url."""
from __future__ import annotations

from datetime import date
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase, override_settings
from rest_framework.test import APIRequestFactory, force_authenticate

from crm_app.auditoria_ligacoes_api import (
    AuditoriaLigacaoWebhookView,
    _baixar_gravacao_segura,
    _validar_url_gravacao_segura,
)
from crm_app.models import (
    AuditoriaLigacao,
    Cliente,
    ContratoM10,
    FaturaM10,
    Venda,
)
from crm_app.qualidade_api import QualidadeFaturaPdfView
from tenants.models import Empresa
from tenants.utils import tenant_context

User = get_user_model()


class AuditoriaWebhookSegurancaTests(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.view = AuditoriaLigacaoWebhookView.as_view()
        self.empresa = Empresa.objects.create(nome="Empresa Sec", slug="empresa-sec")
        with tenant_context(self.empresa):
            self.cliente = Cliente.objects.create(
                nome_razao_social="Cliente Teste",
                cpf_cnpj="12345678901",
            )
            self.venda = Venda.objects.create(cliente=self.cliente)
            self.ligacao = AuditoriaLigacao.objects.create(
                venda=self.venda,
                provedor="SONAX",
                provider_call_id="call-sec-001",
                status="INICIADA",
            )

    @override_settings(SONAX_WEBHOOK_SECRET="", ZENVIA_VOICE_WEBHOOK_SECRET="")
    def test_webhook_sem_secret_configurado_recusa_fail_closed(self):
        req = self.factory.post(
            "/api/crm/auditoria/ligacoes/webhook/",
            {"id_chamada": "call-sec-001", "status": "FINALIZADA"},
            format="json",
        )
        resp = self.view(req)
        self.assertEqual(resp.status_code, 503)
        self.ligacao.refresh_from_db()
        self.assertEqual(self.ligacao.status, "INICIADA")

    @override_settings(SONAX_WEBHOOK_SECRET="segredo-sonax-ok", ZENVIA_VOICE_WEBHOOK_SECRET="")
    def test_webhook_secret_invalido_recusa_401(self):
        req = self.factory.post(
            "/api/crm/auditoria/ligacoes/webhook/",
            {"id_chamada": "call-sec-001", "status": "FINALIZADA"},
            format="json",
            HTTP_X_WEBHOOK_SECRET="segredo-errado",
        )
        resp = self.view(req)
        self.assertEqual(resp.status_code, 401)
        self.ligacao.refresh_from_db()
        self.assertEqual(self.ligacao.status, "INICIADA")

    @override_settings(SONAX_WEBHOOK_SECRET="segredo-sonax-ok", ZENVIA_VOICE_WEBHOOK_SECRET="")
    def test_webhook_secret_ausente_na_requisicao_recusa_401(self):
        req = self.factory.post(
            "/api/crm/auditoria/ligacoes/webhook/",
            {"id_chamada": "call-sec-001", "status": "FINALIZADA"},
            format="json",
        )
        resp = self.view(req)
        self.assertEqual(resp.status_code, 401)

    @override_settings(SONAX_WEBHOOK_SECRET="segredo-sonax-ok", ZENVIA_VOICE_WEBHOOK_SECRET="")
    @patch("crm_app.auditoria_ligacoes_api._try_sonax_download_and_archive")
    def test_webhook_secret_valido_header_aceita_e_atualiza(self, mock_download):
        req = self.factory.post(
            "/api/crm/auditoria/ligacoes/webhook/",
            {"id_chamada": "call-sec-001", "status_chamada": "ATENDIDA", "status_atendimento": "S"},
            format="json",
            HTTP_X_WEBHOOK_SECRET="segredo-sonax-ok",
        )
        resp = self.view(req)
        self.assertEqual(resp.status_code, 200)
        self.ligacao.refresh_from_db()
        self.assertEqual(self.ligacao.status, "FINALIZADA")
        mock_download.assert_called_once()

    @override_settings(SONAX_WEBHOOK_SECRET="", ZENVIA_VOICE_WEBHOOK_SECRET="segredo-zenvia-ok")
    def test_webhook_secret_valido_zenvia_query_aceita(self):
        req = self.factory.post(
            "/api/crm/auditoria/ligacoes/webhook/?secret=segredo-zenvia-ok",
            {"id_chamada": "call-sec-001", "status_chamada": "EM_ANDAMENTO"},
            format="json",
        )
        resp = self.view(req)
        self.assertEqual(resp.status_code, 200)
        self.ligacao.refresh_from_db()
        self.assertEqual(self.ligacao.status, "PROCESSANDO")


class AntiSSRFGravacaoTests(TestCase):
    def test_bloqueia_ip_loopback_e_metadata(self):
        for url in (
            "http://127.0.0.1/audio.mp3",
            "https://127.0.0.1/audio.mp3",
            "http://169.254.169.254/latest/meta-data/",
            "https://169.254.169.254/latest/meta-data/",
            "https://[::1]/audio.mp3",
            "http://api.sonax.net.br/audio.mp3",  # HTTP sem HTTPS
            "https://user:pass@api.sonax.net.br/audio.mp3",
        ):
            with self.subTest(url=url):
                with self.assertRaises(ValueError):
                    _validar_url_gravacao_segura(url)

    def test_bloqueia_host_fora_da_allowlist(self):
        with self.assertRaises(ValueError):
            _validar_url_gravacao_segura("https://evil.example.com/audio.mp3")

    @patch("crm_app.auditoria_ligacoes_api.socket.getaddrinfo")
    def test_bloqueia_dns_resolvendo_para_ip_privado(self, mock_dns):
        mock_dns.return_value = [(2, 1, 6, "", ("10.0.0.5", 443))]
        with self.assertRaises(ValueError):
            _validar_url_gravacao_segura("https://media.sonax.net.br/gravacao.mp3")

    @patch("crm_app.auditoria_ligacoes_api.socket.getaddrinfo")
    def test_bloqueia_dns_resolvendo_para_link_local(self, mock_dns):
        mock_dns.return_value = [(2, 1, 6, "", ("169.254.169.254", 443))]
        with self.assertRaises(ValueError):
            _validar_url_gravacao_segura("https://media.sonax.net.br/gravacao.mp3")

    @patch("crm_app.auditoria_ligacoes_api.requests.get")
    @patch("crm_app.auditoria_ligacoes_api.socket.getaddrinfo")
    def test_bloqueia_redirect_para_ip_interno(self, mock_dns, mock_get):
        mock_dns.return_value = [(2, 1, 6, "", ("8.8.8.8", 443))]
        resp_redirect = MagicMock()
        resp_redirect.status_code = 302
        resp_redirect.headers = {"location": "http://127.0.0.1/secret"}
        resp_redirect.__enter__.return_value = resp_redirect
        mock_get.return_value = resp_redirect

        with self.assertRaises(ValueError):
            _baixar_gravacao_segura("https://media.sonax.net.br/gravacao.mp3")

        mock_get.assert_called_once()
        _, kwargs = mock_get.call_args
        self.assertIs(kwargs.get("allow_redirects"), False)
        self.assertIs(kwargs.get("stream"), True)

    @patch("crm_app.auditoria_ligacoes_api.requests.get")
    @patch("crm_app.auditoria_ligacoes_api.socket.getaddrinfo")
    def test_bloqueia_tamanho_acima_do_limite(self, mock_dns, mock_get):
        mock_dns.return_value = [(2, 1, 6, "", ("8.8.8.8", 443))]
        resp = MagicMock()
        resp.status_code = 200
        resp.headers = {"content-type": "audio/mpeg"}
        resp.iter_content.return_value = [b"a" * 600, b"b" * 600]
        resp.__enter__.return_value = resp
        mock_get.return_value = resp

        with self.assertRaises(ValueError):
            _baixar_gravacao_segura("https://media.sonax.net.br/gravacao.mp3", max_bytes=1000)

    @patch("crm_app.auditoria_ligacoes_api.requests.get")
    @patch("crm_app.auditoria_ligacoes_api.socket.getaddrinfo")
    def test_baixa_gravacao_valida_de_host_confiavel(self, mock_dns, mock_get):
        mock_dns.return_value = [(2, 1, 6, "", ("8.8.8.8", 443))]
        resp = MagicMock()
        resp.status_code = 200
        resp.headers = {"content-type": "audio/mpeg", "content-length": "4"}
        resp.iter_content.return_value = [b"ID3!"]
        resp.__enter__.return_value = resp
        mock_get.return_value = resp

        data, ctype = _baixar_gravacao_segura("https://media.sonax.net.br/gravacao.mp3")
        self.assertEqual(data, b"ID3!")
        self.assertEqual(ctype, "audio/mpeg")

    def _resp_redirect(self, location: str, status_code: int = 307):
        resp = MagicMock()
        resp.status_code = status_code
        resp.headers = {"location": location}
        resp.__enter__.return_value = resp
        return resp

    def _resp_ok(self, body: bytes = b"ID3!"):
        resp = MagicMock()
        resp.status_code = 200
        resp.headers = {"content-type": "audio/mpeg", "content-length": str(len(body))}
        resp.iter_content.return_value = [body]
        resp.__enter__.return_value = resp
        return resp

    @patch("crm_app.auditoria_ligacoes_api.requests.get")
    @patch("crm_app.auditoria_ligacoes_api.socket.getaddrinfo")
    def test_redirect_twilio_cdn_remove_auth_no_segundo_hop(self, mock_dns, mock_get):
        mock_dns.return_value = [(2, 1, 6, "", ("8.8.8.8", 443))]
        mock_get.side_effect = [
            self._resp_redirect("https://media.twiliocdn.com/recordings/RExxx.mp3"),
            self._resp_ok(),
        ]
        data, ctype = _baixar_gravacao_segura(
            "https://api.twilio.com/2010-04-01/Accounts/ACxxx/Recordings/RExxx.mp3",
            auth=("SKteste", "secret-teste"),
            headers={"Authorization": "Basic abc", "Cookie": "sid=1", "Accept": "audio/mpeg"},
        )
        self.assertEqual(data, b"ID3!")
        self.assertEqual(ctype, "audio/mpeg")
        self.assertEqual(mock_get.call_count, 2)
        primeiro = mock_get.call_args_list[0]
        segundo = mock_get.call_args_list[1]
        self.assertEqual(primeiro.kwargs.get("auth"), ("SKteste", "secret-teste"))
        self.assertEqual(primeiro.kwargs.get("headers", {}).get("Authorization"), "Basic abc")
        self.assertIsNone(segundo.kwargs.get("auth"))
        headers_2 = segundo.kwargs.get("headers") or {}
        self.assertFalse(any(str(k).lower() == "authorization" for k in headers_2))
        self.assertFalse(any(str(k).lower() == "cookie" for k in headers_2))
        self.assertEqual(headers_2.get("Accept"), "audio/mpeg")
        self.assertIn("media.twiliocdn.com", segundo.args[0])

    @patch("crm_app.auditoria_ligacoes_api.socket.getaddrinfo")
    def test_allowlist_twiliocdn_rejeita_sufixo_falso_http_s3_e_ip(self, mock_dns):
        mock_dns.return_value = [(2, 1, 6, "", ("8.8.8.8", 443))]
        _validar_url_gravacao_segura("https://media.twiliocdn.com/ok.mp3")
        for url in (
            "https://eviltwiliocdn.com/x.mp3",
            "http://media.twiliocdn.com/x.mp3",
            "https://bucket.amazonaws.com/x.mp3",
            "https://127.0.0.1/x.mp3",
        ):
            with self.subTest(url=url):
                with self.assertRaises(ValueError):
                    _validar_url_gravacao_segura(url)

    @patch("crm_app.auditoria_ligacoes_api.requests.get")
    @patch("crm_app.auditoria_ligacoes_api.socket.getaddrinfo")
    def test_redirect_bloqueia_evil_http_s3_e_ip_interno(self, mock_dns, mock_get):
        mock_dns.return_value = [(2, 1, 6, "", ("8.8.8.8", 443))]
        for location in (
            "https://eviltwiliocdn.com/x.mp3",
            "http://media.twiliocdn.com/x.mp3",
            "https://files.amazonaws.com/x.mp3",
            "https://169.254.169.254/latest/meta-data/",
        ):
            with self.subTest(location=location):
                mock_get.reset_mock()
                mock_get.return_value = self._resp_redirect(location)
                with self.assertRaises(ValueError):
                    _baixar_gravacao_segura(
                        "https://api.twilio.com/2010-04-01/Accounts/ACxxx/Recordings/RExxx.mp3",
                        auth=("SKteste", "secret-teste"),
                    )

    @patch("crm_app.auditoria_ligacoes_api.requests.get")
    @patch("crm_app.auditoria_ligacoes_api.socket.getaddrinfo")
    def test_redirect_same_origin_preserva_auth(self, mock_dns, mock_get):
        mock_dns.return_value = [(2, 1, 6, "", ("8.8.8.8", 443))]
        mock_get.side_effect = [
            self._resp_redirect("/2010-04-01/Accounts/ACxxx/Recordings/RExxx.mp3?final=1"),
            self._resp_ok(),
        ]
        data, _ctype = _baixar_gravacao_segura(
            "https://api.twilio.com/2010-04-01/Accounts/ACxxx/Recordings/RExxx.mp3",
            auth=("SKteste", "secret-teste"),
            headers={"Authorization": "Basic abc"},
        )
        self.assertEqual(data, b"ID3!")
        self.assertEqual(mock_get.call_count, 2)
        segundo = mock_get.call_args_list[1]
        self.assertEqual(segundo.kwargs.get("auth"), ("SKteste", "secret-teste"))
        self.assertEqual((segundo.kwargs.get("headers") or {}).get("Authorization"), "Basic abc")
        self.assertIn("api.twilio.com", segundo.args[0])


class QualidadeFaturaPdfRedirectTests(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.view = QualidadeFaturaPdfView.as_view()
        self.empresa = Empresa.objects.create(nome="Empresa PDF", slug="empresa-pdf")
        self.user = User.objects.create_user(username="qual_pdf", password="x", empresa=self.empresa)
        grupo, _ = Group.objects.get_or_create(name="Qualidade")
        self.user.groups.add(grupo)

        with tenant_context(self.empresa):
            self.contrato = ContratoM10.objects.create(
                numero_contrato="CTR-PDF-1",
                cliente_nome="Cliente PDF",
                cpf_cliente="12345678901",
                data_instalacao=date(2026, 1, 10),
                plano_original="Fibra",
                plano_atual="Fibra",
                valor_plano=99.90,
            )
            self.fatura, _ = FaturaM10.objects.get_or_create(
                contrato=self.contrato,
                numero_fatura=1,
                defaults={
                    "valor": 99.90,
                    "data_vencimento": date(2026, 2, 10),
                },
            )

    def _get_pdf(self, url: str):
        with tenant_context(self.empresa):
            self.fatura.pdf_url = url
            self.fatura.save(update_fields=["pdf_url"])
            req = self.factory.get(f"/api/qualidade/faturas/{self.fatura.id}/pdf/")
            req.empresa = self.empresa
            force_authenticate(req, user=self.user)
            return self.view(req, pk=self.fatura.id)

    def test_bloqueia_urls_maliciosas_ou_nao_confiaveis(self):
        for bad_url in (
            "javascript:alert(1)",
            "//evil.com/fatura.pdf",
            "https://evil.com/fatura.pdf",
            "http://127.0.0.1/fatura.pdf",
            "http://169.254.169.254/latest/meta-data/",
            "data:text/html,<script>alert(1)</script>",
            "https://user:pass@pub-123.r2.dev/fatura.pdf",
        ):
            with self.subTest(bad_url=bad_url):
                resp = self._get_pdf(bad_url)
                self.assertEqual(resp.status_code, 400)

    def test_permite_redirect_para_dominio_confiavel(self):
        resp = self._get_pdf("https://pub-abc123.r2.dev/faturas/fatura1.pdf")
        self.assertEqual(resp.status_code, 302)
        self.assertEqual(resp["Location"], "https://pub-abc123.r2.dev/faturas/fatura1.pdf")
