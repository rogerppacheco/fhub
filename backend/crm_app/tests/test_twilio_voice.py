"""Testes Twilio Voice com mocks — sem ligação paga e sem credencial de produção."""
from unittest.mock import MagicMock, patch

import jwt
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase, override_settings
from rest_framework.test import APIRequestFactory, force_authenticate
from twilio.request_validator import RequestValidator

from crm_app.models import (
    AuditoriaLigacao,
    Cliente,
    EmpresaTelefoniaConfig,
    FormaPagamento,
    Operadora,
    Plano,
    Venda,
)
from crm_app.services.telefonia.crypto import encrypt_secret
from crm_app.services.telefonia.registry import resolver_provedor_empresa
from crm_app.services.telefonia.twilio_voice_service import provisionar_subconta_twilio
from crm_app.twilio_ligacoes_api import (
    TwilioIniciarView,
    TwilioRecordingView,
    TwilioStatusView,
    TwilioTokenView,
    TwilioTwimlView,
)
from tenants.models import Empresa
from tenants.utils import tenant_context

User = get_user_model()

ACCOUNT_SID = "ACaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
API_KEY_SID = "SKbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
API_KEY_SECRET = "api-key-secret-teste"
AUTH_TOKEN = "auth-token-teste"
TWIML_APP = "APcccccccccccccccccccccccccccccccc"
BASE = "https://fhub.test"


def _assinar(url: str, params: dict, token: str = AUTH_TOKEN) -> str:
    return RequestValidator(token).compute_signature(url, params)


class TestTwilioVoice(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.emp_a = Empresa.objects.create(nome="Twilio A", slug="twilio-a", ativo=True)
        self.emp_b = Empresa.objects.create(nome="Twilio B", slug="twilio-b", ativo=True)
        grp_aud = Group.objects.get_or_create(name="Auditoria")[0]
        grp_admin = Group.objects.get_or_create(name="Admin")[0]

        self.aud = User.objects.create_user(
            username="aud_tw", email="aud_tw@test.local", password="x", empresa=self.emp_a
        )
        self.aud.groups.add(grp_aud)
        self.admin = User.objects.create_user(
            username="adm_tw", email="adm_tw@test.local", password="x", empresa=self.emp_a
        )
        self.admin.groups.add(grp_admin)

        with tenant_context(self.emp_a):
            EmpresaTelefoniaConfig.objects.create(
                empresa=self.emp_a,
                provedor="twilio",
                ativo=True,
                caller_id_e164="+553133330000",
                twilio_account_sid=ACCOUNT_SID,
                twilio_api_key_sid=API_KEY_SID,
                twilio_twiml_app_sid=TWIML_APP,
                twilio_edge="sao-paulo",
                twilio_dual_channel=True,
                twilio_apagar_apos_r2=True,
                twilio_auth_token_enc=encrypt_secret(AUTH_TOKEN),
                twilio_api_key_secret_enc=encrypt_secret(API_KEY_SECRET),
            )
            op = Operadora.objects.create(empresa=self.emp_a, nome="NIO")
            plano = Plano.objects.create(empresa=self.emp_a, operadora=op, nome="NIO 500", valor=100)
            fp = FormaPagamento.objects.create(empresa=self.emp_a, nome="BOLETO")
            cli = Cliente.objects.create(
                empresa=self.emp_a, nome_razao_social="CLI TW", cpf_cnpj="12345678901"
            )
            self.venda = Venda.objects.create(
                empresa=self.emp_a,
                cliente=cli,
                plano=plano,
                forma_pagamento=fp,
                telefone1="31999990000",
            )
            self.aud.operadoras_permitidas.add(op)

        with tenant_context(self.emp_b):
            EmpresaTelefoniaConfig.objects.create(
                empresa=self.emp_b,
                provedor="sonax",
                ativo=True,
            )

    def test_registry_duas_empresas(self):
        self.assertEqual(resolver_provedor_empresa(self.emp_a.id), "twilio")
        self.assertEqual(resolver_provedor_empresa(self.emp_b.id), "sonax")

    def test_token_jwt_voice_grant_usa_api_key_nao_auth_token(self):
        with tenant_context(self.emp_a):
            req = self.factory.post("/api/crm/auditoria/ligacoes/twilio/token/", {}, format="json")
            req.empresa = self.emp_a
            force_authenticate(req, user=self.aud)
            resp = TwilioTokenView.as_view()(req)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["provider"], "twilio")
        self.assertEqual(resp.data["edge"], "sao-paulo")
        self.assertLessEqual(resp.data["expires_in"], 3600)
        self.assertEqual(resp.data["identity"], f"fhub_emp{self.emp_a.id}_usr{self.aud.id}")
        payload = jwt.decode(resp.data["token"], options={"verify_signature": False})
        self.assertTrue(str(payload.get("iss", "")).startswith("SK"))
        self.assertEqual(payload.get("sub"), ACCOUNT_SID)
        voice = (payload.get("grants") or {}).get("voice") or {}
        self.assertEqual((voice.get("outgoing") or {}).get("application_sid"), TWIML_APP)
        self.assertNotIn("incoming", voice)
        dumped = str(resp.data)
        self.assertNotIn(AUTH_TOKEN, dumped)
        self.assertNotIn(API_KEY_SECRET, dumped)

    def test_iniciar_normaliza_e164_e_cria_ligacao(self):
        with tenant_context(self.emp_a):
            req = self.factory.post(
                "/api/crm/auditoria/ligacoes/twilio/iniciar/",
                {"venda_id": self.venda.id, "destination_number": "31988887777"},
                format="json",
            )
            req.empresa = self.emp_a
            force_authenticate(req, user=self.aud)
            resp = TwilioIniciarView.as_view()(req)
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(resp.data["to_e164"], "+5531988887777")
        lig = AuditoriaLigacao.all_objects.get(pk=resp.data["ligacao_id"])
        self.assertEqual(lig.provedor, "TWILIO")
        self.assertEqual(lig.empresa_id, self.emp_a.id)
        self.assertEqual(lig.status, "INICIADA")

    def _criar_ligacao(self):
        with tenant_context(self.emp_a):
            return AuditoriaLigacao.objects.create(
                empresa=self.emp_a,
                venda=self.venda,
                auditor=self.aud,
                provedor="TWILIO",
                status="INICIADA",
                provider_call_id="pending_teste",
                numero_destino="+5531999990000",
            )

    @override_settings(TWILIO_PUBLIC_WEBHOOK_BASE_URL=BASE)
    def test_twiml_assinatura_invalida_403_e_sem_config_503(self):
        lig = self._criar_ligacao()
        params = {
            "AccountSid": ACCOUNT_SID,
            "CallSid": "CAdeadbeefdeadbeefdeadbeefdeadbeef",
            "To": "+5531999990000",
            "fhubLigacaoId": str(lig.id),
        }
        url = f"{BASE}/api/crm/auditoria/ligacoes/twilio/twiml/"
        req = self.factory.post(
            "/api/crm/auditoria/ligacoes/twilio/twiml/",
            params,
            HTTP_X_TWILIO_SIGNATURE="assinatura-invalida",
            HTTP_X_FORWARDED_PROTO="https",
        )
        resp = TwilioTwimlView.as_view()(req)
        self.assertEqual(resp.status_code, 403)

        with tenant_context(self.emp_a):
            cfg = EmpresaTelefoniaConfig.objects.get(empresa=self.emp_a)
            cfg.twilio_auth_token_enc = ""
            cfg.save(update_fields=["twilio_auth_token_enc"])
        req2 = self.factory.post(
            "/api/crm/auditoria/ligacoes/twilio/twiml/",
            params,
            HTTP_X_TWILIO_SIGNATURE=_assinar(url, params),
            HTTP_X_FORWARDED_PROTO="https",
        )
        resp2 = TwilioTwimlView.as_view()(req2)
        self.assertEqual(resp2.status_code, 503)

    @override_settings(TWILIO_PUBLIC_WEBHOOK_BASE_URL=BASE)
    def test_twiml_dual_channel_e_bloqueia_numero_nao_55(self):
        lig = self._criar_ligacao()
        params = {
            "AccountSid": ACCOUNT_SID,
            "CallSid": "CAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            "To": "+5531999990000",
            "fhubLigacaoId": str(lig.id),
        }
        url = f"{BASE}/api/crm/auditoria/ligacoes/twilio/twiml/"
        req = self.factory.post(
            "/api/crm/auditoria/ligacoes/twilio/twiml/",
            params,
            HTTP_X_TWILIO_SIGNATURE=_assinar(url, params),
            HTTP_X_FORWARDED_PROTO="https",
        )
        resp = TwilioTwimlView.as_view()(req)
        self.assertEqual(resp.status_code, 200)
        xml = resp.content.decode("utf-8")
        self.assertIn("record-from-answer-dual", xml)
        self.assertIn("+553133330000", xml)
        self.assertIn("+5531999990000", xml)
        lig.refresh_from_db()
        self.assertEqual(lig.provider_call_id, "CAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")

        params_bad = dict(params)
        params_bad["To"] = "+14155552671"
        params_bad["CallSid"] = "CAbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
        req_bad = self.factory.post(
            "/api/crm/auditoria/ligacoes/twilio/twiml/",
            params_bad,
            HTTP_X_TWILIO_SIGNATURE=_assinar(url, params_bad),
            HTTP_X_FORWARDED_PROTO="https",
        )
        resp_bad = TwilioTwimlView.as_view()(req_bad)
        self.assertEqual(resp_bad.status_code, 400)

    @override_settings(TWILIO_PUBLIC_WEBHOOK_BASE_URL=BASE)
    def test_status_nao_reverte_arquivada(self):
        lig = self._criar_ligacao()
        lig.provider_call_id = "CAcccccccccccccccccccccccccccccccc"
        lig.status = "ARQUIVADA"
        lig.save(update_fields=["provider_call_id", "status"])
        params = {
            "AccountSid": ACCOUNT_SID,
            "CallSid": "CAcccccccccccccccccccccccccccccccc",
            "CallStatus": "completed",
            "CallDuration": "42",
        }
        url = f"{BASE}/api/crm/auditoria/ligacoes/twilio/status/"
        req = self.factory.post(
            "/api/crm/auditoria/ligacoes/twilio/status/",
            params,
            HTTP_X_TWILIO_SIGNATURE=_assinar(url, params),
            HTTP_X_FORWARDED_PROTO="https",
        )
        resp = TwilioStatusView.as_view()(req)
        self.assertEqual(resp.status_code, 200)
        lig.refresh_from_db()
        self.assertEqual(lig.status, "ARQUIVADA")
        self.assertEqual(lig.duracao_segundos, 42)

    @override_settings(TWILIO_PUBLIC_WEBHOOK_BASE_URL=BASE, TWILIO_RECORDING_ASYNC=False)
    @patch("crm_app.twilio_ligacoes_api.apagar_gravacao_twilio")
    @patch("crm_app.auditoria_ligacoes_api.CloudflareR2Storage")
    @patch("crm_app.twilio_ligacoes_api._baixar_gravacao_segura")
    def test_recording_baixa_basic_auth_salva_r2_e_delete_opcional(self, mock_dl, mock_r2, mock_del):
        lig = self._criar_ligacao()
        lig.provider_call_id = "CAdddddddddddddddddddddddddddddddd"
        lig.save(update_fields=["provider_call_id"])
        mock_dl.return_value = (b"ID3fake", "audio/mpeg")
        inst = MagicMock()
        inst.upload_private_key.side_effect = lambda file_obj, object_key: object_key
        mock_r2.return_value = inst

        params = {
            "AccountSid": ACCOUNT_SID,
            "CallSid": "CAdddddddddddddddddddddddddddddddd",
            "RecordingSid": "REeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
            "RecordingStatus": "completed",
            "RecordingUrl": "https://api.twilio.com/2010-04-01/Accounts/ACaaa/Recordings/REeee",
        }
        url = f"{BASE}/api/crm/auditoria/ligacoes/twilio/recording/"
        req = self.factory.post(
            "/api/crm/auditoria/ligacoes/twilio/recording/",
            params,
            HTTP_X_TWILIO_SIGNATURE=_assinar(url, params),
            HTTP_X_FORWARDED_PROTO="https",
        )
        resp = TwilioRecordingView.as_view()(req)
        self.assertEqual(resp.status_code, 200)
        mock_dl.assert_called_once()
        args, kwargs = mock_dl.call_args
        self.assertIn("RequestedChannels=2", args[0])
        self.assertEqual(kwargs.get("auth"), (API_KEY_SID, API_KEY_SECRET))
        uploaded_key = inst.upload_private_key.call_args.kwargs.get("object_key") or inst.upload_private_key.call_args[1].get("object_key")
        if uploaded_key is None:
            uploaded_key = inst.upload_private_key.call_args[0][1] if len(inst.upload_private_key.call_args[0]) > 1 else None
        self.assertTrue(str(uploaded_key).startswith(f"fhub/emp_{self.emp_a.id}/auditoria_ligacoes/venda_{self.venda.id}/"))
        self.assertTrue(str(uploaded_key).endswith(".mp3"))
        lig.refresh_from_db()
        self.assertEqual(lig.status, "ARQUIVADA")
        mock_del.assert_called_once()

    def test_provisionar_subconta_mock(self):
        fake = MagicMock()
        fake.sid = "ACsubxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
        fake.friendly_name = "Fhub sub"
        fake.status = "active"
        client = MagicMock()
        client.api.accounts.create.return_value = fake
        with override_settings(TWILIO_ACCOUNT_SID="ACmaster", TWILIO_AUTH_TOKEN="token-master"):
            with patch("twilio.rest.Client", return_value=client):
                out = provisionar_subconta_twilio(self.emp_a, "Fhub sub")
        self.assertEqual(out["subaccount_sid"], "ACsubxxxxxxxxxxxxxxxxxxxxxxxxxxxxx")
        self.assertNotIn("token-master", str(out))
