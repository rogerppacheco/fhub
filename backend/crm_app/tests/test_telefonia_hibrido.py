"""Testes do seletor híbrido de telefonia — sem ligação paga e sem segredo em claro."""
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase, override_settings
from rest_framework.test import APIRequestFactory, force_authenticate
from twilio.request_validator import RequestValidator

from crm_app.models import (
    AuditoriaLigacao,
    Cliente,
    EmpresaTelefoniaAuditoria,
    EmpresaTelefoniaConfig,
    FormaPagamento,
    Operadora,
    Plano,
    Venda,
)
from crm_app.platform_telefonia_api import PlatformTenantTelefoniaTesteView, PlatformTenantTelefoniaView
from crm_app.services.telefonia.crypto import decrypt_secret, encrypt_secret
from crm_app.telefonia_config_api import EmpresaTelefoniaConfigView, EmpresaTelefoniaTesteView
from crm_app.twilio_ligacoes_api import TwilioRecordingView, TwilioStatusView, TwilioTwimlView
from tenants.models import Empresa
from tenants.utils import tenant_context

User = get_user_model()

SID_A = "ACaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
SID_B = "ACbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
AUTH_A = "auth-token-empresa-a"
AUTH_B = "auth-token-empresa-b"
BASE = "https://fhub.test"


def _assinar(url, params, token):
    return RequestValidator(token).compute_signature(url, params)


class TestTelefoniaHibrido(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.emp_a = Empresa.objects.create(nome="Hibrida A", slug="hibrida-a", ativo=True)
        self.emp_b = Empresa.objects.create(nome="Hibrida B", slug="hibrida-b", ativo=True)
        self.grp_admin = Group.objects.get_or_create(name="Admin")[0]
        self.admin_a = User.objects.create_user(
            username="adm_hib_a", email="adm_hib_a@test.local", password="x", empresa=self.emp_a
        )
        self.admin_a.groups.add(self.grp_admin)
        self.platform = User.objects.create_user(
            username="plat_hib",
            email="plat_hib@test.local",
            password="x",
            empresa=None,
            platform_role="PLATFORM_ADMIN",
        )
        self.support = User.objects.create_user(
            username="sup_hib",
            email="sup_hib@test.local",
            password="x",
            empresa=None,
            platform_role="PLATFORM_SUPPORT",
        )
        with tenant_context(self.emp_a):
            self.cfg_a = EmpresaTelefoniaConfig.objects.create(
                empresa=self.emp_a,
                provedor="twilio",
                ativo=True,
                caller_id_e164="+553133330000",
                twilio_account_sid=SID_A,
                twilio_api_key_sid="SKaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                twilio_twiml_app_sid="APaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                twilio_auth_token_enc=encrypt_secret(AUTH_A),
                twilio_api_key_secret_enc=encrypt_secret("secret-a"),
            )

    def _platform(self, method, path, data=None, user=None):
        factory = getattr(self.factory, method)
        req = factory(path, data or {}, format="json")
        force_authenticate(req, user=user or self.platform)
        return req

    def test_platform_admin_get_put_testar_e_nao_admin_403(self):
        req = self._platform("get", f"/api/platform/tenants/{self.emp_a.id}/telefonia/")
        resp = PlatformTenantTelefoniaView.as_view()(req, tenant_ref=str(self.emp_a.id))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["provedor"], "twilio")
        self.assertTrue(resp.data["has_auth_token"])
        self.assertNotIn(AUTH_A, str(resp.data))

        req_sup = self._platform(
            "get",
            f"/api/platform/tenants/{self.emp_a.id}/telefonia/",
            user=self.support,
        )
        resp_sup = PlatformTenantTelefoniaView.as_view()(req_sup, tenant_ref=str(self.emp_a.id))
        self.assertEqual(resp_sup.status_code, 403)

        req_put = self._platform(
            "put",
            f"/api/platform/tenants/{self.emp_a.id}/telefonia/",
            {
                "modo_conta": "byoc",
                "permitir_cliente_editar": True,
                "provedores_permitidos": ["desativado", "twilio"],
                "twilio_auth_token": "",
            },
        )
        resp_put = PlatformTenantTelefoniaView.as_view()(req_put, tenant_ref=str(self.emp_a.id))
        self.assertEqual(resp_put.status_code, 200)
        self.cfg_a.refresh_from_db()
        self.assertEqual(decrypt_secret(self.cfg_a.twilio_auth_token_enc), AUTH_A)
        self.assertEqual(self.cfg_a.modo_conta, "byoc")

        with patch("twilio.rest.Client") as client_cls:
            client_cls.return_value.api.accounts.return_value.fetch.return_value = MagicMock()
            req_test = self._platform(
                "post",
                f"/api/platform/tenants/{self.emp_a.id}/telefonia/testar/",
            )
            resp_test = PlatformTenantTelefoniaTesteView.as_view()(req_test, tenant_ref=str(self.emp_a.id))
        self.assertEqual(resp_test.status_code, 200)
        self.assertTrue(resp_test.data["ok"])
        self.assertNotIn(AUTH_A, str(resp_test.data))

    def test_tenant_bloqueado_em_gerenciado_e_byoc_sem_permissao(self):
        with tenant_context(self.emp_a):
            req = self.factory.put(
                "/api/crm/auditoria/ligacoes/config-telefonia/",
                {"ativo": False},
                format="json",
            )
            req.empresa = self.emp_a
            force_authenticate(req, user=self.admin_a)
            resp = EmpresaTelefoniaConfigView.as_view()(req)
        self.assertEqual(resp.status_code, 403)

        self.cfg_a.modo_conta = "byoc"
        self.cfg_a.permitir_cliente_editar = False
        self.cfg_a.save(update_fields=["modo_conta", "permitir_cliente_editar"])
        with tenant_context(self.emp_a):
            req = self.factory.put(
                "/api/crm/auditoria/ligacoes/config-telefonia/",
                {"ativo": False},
                format="json",
            )
            req.empresa = self.emp_a
            force_authenticate(req, user=self.admin_a)
            resp = EmpresaTelefoniaConfigView.as_view()(req)
        self.assertEqual(resp.status_code, 403)

    def test_tenant_byoc_edita_so_provedor_permitido_e_nao_escala(self):
        self.cfg_a.modo_conta = "byoc"
        self.cfg_a.permitir_cliente_editar = True
        self.cfg_a.provedores_permitidos = ["desativado", "sonax"]
        self.cfg_a.provedor = "desativado"
        self.cfg_a.ativo = False
        self.cfg_a.save()

        with tenant_context(self.emp_a):
            req = self.factory.put(
                "/api/crm/auditoria/ligacoes/config-telefonia/",
                {
                    "provedor": "twilio",
                    "modo_conta": "fhub_gerenciado",
                    "provedores_permitidos": ["twilio"],
                    "permitir_cliente_editar": True,
                },
                format="json",
            )
            req.empresa = self.emp_a
            force_authenticate(req, user=self.admin_a)
            resp = EmpresaTelefoniaConfigView.as_view()(req)
        self.assertEqual(resp.status_code, 403)
        self.cfg_a.refresh_from_db()
        self.assertEqual(self.cfg_a.modo_conta, "byoc")
        self.assertEqual(self.cfg_a.provedores_permitidos, ["desativado", "sonax"])

        with tenant_context(self.emp_a):
            req_ok = self.factory.put(
                "/api/crm/auditoria/ligacoes/config-telefonia/",
                {"provedor": "sonax", "ativo": True, "sonax_token": "sonax-token-ok"},
                format="json",
            )
            req_ok.empresa = self.emp_a
            force_authenticate(req_ok, user=self.admin_a)
            resp_ok = EmpresaTelefoniaConfigView.as_view()(req_ok)
        self.assertEqual(resp_ok.status_code, 200)
        self.assertEqual(resp_ok.data["provedor"], "sonax")
        self.assertNotIn("sonax-token-ok", str(resp_ok.data))

        with tenant_context(self.emp_a):
            req_test = self.factory.post("/api/crm/auditoria/ligacoes/config-telefonia/testar/", {}, format="json")
            req_test.empresa = self.emp_a
            force_authenticate(req_test, user=self.admin_a)
            resp_test = EmpresaTelefoniaTesteView.as_view()(req_test)
        self.assertEqual(resp_test.status_code, 200)
        self.assertTrue(resp_test.data["ok"])

    def test_segredo_vazio_preserva_limpar_apaga_e_auditoria_mascara(self):
        req = self._platform(
            "put",
            f"/api/platform/tenants/{self.emp_a.id}/telefonia/",
            {"twilio_auth_token": "", "caller_id_e164": "+553133330000"},
        )
        resp = PlatformTenantTelefoniaView.as_view()(req, tenant_ref=str(self.emp_a.id))
        self.assertEqual(resp.status_code, 200)
        self.cfg_a.refresh_from_db()
        self.assertEqual(decrypt_secret(self.cfg_a.twilio_auth_token_enc), AUTH_A)

        req_novo = self._platform(
            "put",
            f"/api/platform/tenants/{self.emp_a.id}/telefonia/",
            {"twilio_auth_token": "token-novo-secreto"},
        )
        resp_novo = PlatformTenantTelefoniaView.as_view()(req_novo, tenant_ref=str(self.emp_a.id))
        self.assertEqual(resp_novo.status_code, 200)
        evento = EmpresaTelefoniaAuditoria.all_objects.filter(empresa=self.emp_a).latest("id")
        dumped = str(evento.alteracoes)
        self.assertNotIn("token-novo-secreto", dumped)
        self.assertNotIn(AUTH_A, dumped)
        self.assertEqual(evento.alteracoes["depois"]["twilio_auth_token"], "[atualizado]")

        req_limpar = self._platform(
            "put",
            f"/api/platform/tenants/{self.emp_a.id}/telefonia/",
            {"ativo": False, "limpar_twilio_auth_token": True},
        )
        resp_limpar = PlatformTenantTelefoniaView.as_view()(req_limpar, tenant_ref=str(self.emp_a.id))
        self.assertEqual(resp_limpar.status_code, 200)
        self.cfg_a.refresh_from_db()
        self.assertEqual(self.cfg_a.twilio_auth_token_enc, "")
        evento = EmpresaTelefoniaAuditoria.all_objects.filter(empresa=self.emp_a).latest("id")
        self.assertEqual(evento.alteracoes["depois"]["twilio_auth_token"], "[removido]")
        self.assertNotIn("token-novo-secreto", str(evento.alteracoes))

    @override_settings(TELEFONIA_FERNET_KEY="")
    def test_fernet_ausente_retorna_erro_limpo(self):
        enc_antes = self.cfg_a.twilio_auth_token_enc
        req = self._platform(
            "put",
            f"/api/platform/tenants/{self.emp_a.id}/telefonia/",
            {"twilio_auth_token": "nao-deve-persistir"},
        )
        resp = PlatformTenantTelefoniaView.as_view()(req, tenant_ref=str(self.emp_a.id))
        self.assertEqual(resp.status_code, 503)
        self.assertIn("TELEFONIA_FERNET_KEY", str(resp.data["detail"]))
        self.assertNotIn("Traceback", str(resp.data))
        self.assertNotIn("nao-deve-persistir", str(resp.data))
        self.cfg_a.refresh_from_db()
        self.assertEqual(self.cfg_a.twilio_auth_token_enc, enc_antes)

    def test_troca_provedor_com_chamada_ativa_409_e_confirma(self):
        lig = self._ligar(self.emp_a, "CAativa")
        lig.status = "EM_ANDAMENTO"
        lig.save(update_fields=["status"])
        req = self._platform(
            "put",
            f"/api/platform/tenants/{self.emp_a.id}/telefonia/",
            {"provedor": "desativado", "ativo": False},
        )
        resp = PlatformTenantTelefoniaView.as_view()(req, tenant_ref=str(self.emp_a.id))
        self.assertEqual(resp.status_code, 409)
        self.assertGreaterEqual(resp.data["chamadas_ativas_count"], 1)

        req_ok = self._platform(
            "put",
            f"/api/platform/tenants/{self.emp_a.id}/telefonia/",
            {
                "provedor": "desativado",
                "ativo": False,
                "confirmar_troca_com_chamada_ativa": True,
            },
        )
        resp_ok = PlatformTenantTelefoniaView.as_view()(req_ok, tenant_ref=str(self.emp_a.id))
        self.assertEqual(resp_ok.status_code, 200)
        self.cfg_a.refresh_from_db()
        self.assertEqual(self.cfg_a.provedor, "desativado")

    def _venda(self, empresa):
        cache = getattr(self, "_vendas", {})
        if empresa.id in cache:
            return cache[empresa.id]
        with tenant_context(empresa):
            op = Operadora.objects.create(empresa=empresa, nome=f"OP {empresa.slug}")
            plano = Plano.objects.create(empresa=empresa, operadora=op, nome="Plano", valor=100)
            fp = FormaPagamento.objects.create(empresa=empresa, nome="BOLETO")
            cli = Cliente.objects.create(
                empresa=empresa,
                nome_razao_social=f"CLI {empresa.slug}",
                cpf_cnpj="12345678901",
            )
            venda = Venda.objects.create(
                empresa=empresa,
                cliente=cli,
                plano=plano,
                forma_pagamento=fp,
                telefone1="31999990000",
            )
        cache[empresa.id] = venda
        self._vendas = cache
        return venda

    def _ligar(self, empresa, call_sid):
        venda = self._venda(empresa)
        with tenant_context(empresa):
            return AuditoriaLigacao.objects.create(
                empresa=empresa,
                venda=venda,
                provedor="TWILIO",
                status="CHAMANDO",
                provider_call_id=call_sid,
                numero_destino="+5531999990000",
            )

    @override_settings(TWILIO_PUBLIC_WEBHOOK_BASE_URL=BASE)
    def test_webhook_duas_empresas_sid_distinto_e_mesmo_sid(self):
        with tenant_context(self.emp_b):
            EmpresaTelefoniaConfig.objects.create(
                empresa=self.emp_b,
                provedor="twilio",
                ativo=True,
                caller_id_e164="+553133330001",
                twilio_account_sid=SID_B,
                twilio_api_key_sid="SKbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
                twilio_twiml_app_sid="APbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
                twilio_auth_token_enc=encrypt_secret(AUTH_B),
                twilio_api_key_secret_enc=encrypt_secret("secret-b"),
            )
        lig_b = self._ligar(self.emp_b, "CAbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb")
        params_b = {
            "AccountSid": SID_B,
            "CallSid": lig_b.provider_call_id,
            "CallStatus": "completed",
        }
        url = f"{BASE}/api/crm/auditoria/ligacoes/twilio/status/"
        req = self.factory.post(
            "/api/crm/auditoria/ligacoes/twilio/status/",
            params_b,
            HTTP_X_TWILIO_SIGNATURE=_assinar(url, params_b, AUTH_B),
            HTTP_X_FORWARDED_PROTO="https",
        )
        resp = TwilioStatusView.as_view()(req)
        self.assertEqual(resp.status_code, 200)
        lig_b.refresh_from_db()
        self.assertEqual(lig_b.status, "FINALIZADA")

        cfg_b = EmpresaTelefoniaConfig.all_objects.get(empresa=self.emp_b)
        cfg_b.twilio_account_sid = SID_A
        cfg_b.save(update_fields=["twilio_account_sid"])
        lig_a = self._ligar(self.emp_a, "CAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
        params_amb = {
            "AccountSid": SID_A,
            "CallSid": "CAsemligacao000000000000000000000",
            "CallStatus": "ringing",
        }
        req_amb = self.factory.post(
            "/api/crm/auditoria/ligacoes/twilio/status/",
            params_amb,
            HTTP_X_TWILIO_SIGNATURE=_assinar(url, params_amb, AUTH_A),
            HTTP_X_FORWARDED_PROTO="https",
        )
        resp_amb = TwilioStatusView.as_view()(req_amb)
        self.assertEqual(resp_amb.status_code, 403)

        params_a = {
            "AccountSid": SID_A,
            "CallSid": lig_a.provider_call_id,
            "CallStatus": "in-progress",
        }
        req_a = self.factory.post(
            f"/api/crm/auditoria/ligacoes/twilio/status/?emp={self.emp_a.id}",
            params_a,
            HTTP_X_TWILIO_SIGNATURE=_assinar(f"{url}?emp={self.emp_a.id}", params_a, AUTH_A),
            HTTP_X_FORWARDED_PROTO="https",
        )
        resp_a = TwilioStatusView.as_view()(req_a)
        self.assertEqual(resp_a.status_code, 200)
        lig_a.refresh_from_db()
        self.assertEqual(lig_a.empresa_id, self.emp_a.id)
        self.assertEqual(lig_a.status, "EM_ANDAMENTO")

    @override_settings(TWILIO_PUBLIC_WEBHOOK_BASE_URL=BASE)
    def test_twiml_callback_inclui_emp(self):
        lig = self._ligar(self.emp_a, "pending_twiml")
        params = {
            "AccountSid": SID_A,
            "CallSid": "CAcccccccccccccccccccccccccccccccc",
            "To": "+5531999990000",
            "fhubLigacaoId": str(lig.id),
        }
        url = f"{BASE}/api/crm/auditoria/ligacoes/twilio/twiml/"
        req = self.factory.post(
            "/api/crm/auditoria/ligacoes/twilio/twiml/",
            params,
            HTTP_X_TWILIO_SIGNATURE=_assinar(url, params, AUTH_A),
            HTTP_X_FORWARDED_PROTO="https",
        )
        resp = TwilioTwimlView.as_view()(req)
        self.assertEqual(resp.status_code, 200)
        xml = resp.content.decode("utf-8")
        self.assertIn(f"?emp={self.emp_a.id}", xml)

    def _cfg_b_mesmo_sid(self):
        with tenant_context(self.emp_b):
            return EmpresaTelefoniaConfig.objects.create(
                empresa=self.emp_b,
                provedor="twilio",
                ativo=True,
                caller_id_e164="+553133330001",
                twilio_account_sid=SID_A,
                twilio_api_key_sid="SKbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
                twilio_twiml_app_sid="APbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
                twilio_auth_token_enc=encrypt_secret(AUTH_B),
                twilio_api_key_secret_enc=encrypt_secret("secret-b"),
            )

    def _post_assinado(self, view, path, params, token=AUTH_A):
        url = f"{BASE}{path}"
        req = self.factory.post(
            path,
            params,
            HTTP_X_TWILIO_SIGNATURE=_assinar(url, params, token),
            HTTP_X_FORWARDED_PROTO="https",
        )
        return view.as_view()(req)

    @override_settings(TWILIO_PUBLIC_WEBHOOK_BASE_URL=BASE, TWILIO_RECORDING_ASYNC=False)
    def test_webhook_divergencia_cross_tenant_403(self):
        self._cfg_b_mesmo_sid()
        lig_a = self._ligar(self.emp_a, "CAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
        lig_b = self._ligar(self.emp_b, "CAbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb")
        path_status = f"/api/crm/auditoria/ligacoes/twilio/status/?emp={self.emp_a.id}"
        path_twiml = f"/api/crm/auditoria/ligacoes/twilio/twiml/?emp={self.emp_a.id}"
        path_rec = f"/api/crm/auditoria/ligacoes/twilio/recording/?emp={self.emp_a.id}"

        resp_status = self._post_assinado(
            TwilioStatusView,
            path_status,
            {"AccountSid": SID_A, "CallSid": lig_b.provider_call_id, "CallStatus": "completed"},
        )
        self.assertEqual(resp_status.status_code, 403)
        self.assertEqual(resp_status.data.get("detail"), "Divergência de tenant no webhook.")
        lig_b.refresh_from_db()
        self.assertEqual(lig_b.status, "CHAMANDO")

        resp_twiml = self._post_assinado(
            TwilioTwimlView,
            path_twiml,
            {
                "AccountSid": SID_A,
                "CallSid": "CAcccccccccccccccccccccccccccccccc",
                "To": "+5531999990000",
                "fhubLigacaoId": str(lig_b.id),
            },
        )
        self.assertEqual(resp_twiml.status_code, 403)
        lig_b.refresh_from_db()
        self.assertEqual(lig_b.provider_call_id, "CAbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb")

        resp_rec = self._post_assinado(
            TwilioRecordingView,
            path_rec,
            {
                "AccountSid": SID_A,
                "CallSid": lig_b.provider_call_id,
                "RecordingStatus": "completed",
                "RecordingSid": "REbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
                "RecordingUrl": "https://api.twilio.com/2010-04-01/Accounts/ACaaa/Recordings/REbbb",
            },
        )
        self.assertEqual(resp_rec.status_code, 403)
        lig_b.refresh_from_db()
        self.assertFalse(lig_b.provider_recording_id)
        self.assertEqual(lig_b.status, "CHAMANDO")

        resp_misto = self._post_assinado(
            TwilioStatusView,
            path_status,
            {
                "AccountSid": SID_A,
                "CallSid": lig_a.provider_call_id,
                "CallStatus": "completed",
                "fhubLigacaoId": str(lig_b.id),
            },
        )
        self.assertEqual(resp_misto.status_code, 403)
        lig_a.refresh_from_db()
        lig_b.refresh_from_db()
        self.assertEqual(lig_a.status, "CHAMANDO")
        self.assertEqual(lig_b.status, "CHAMANDO")

        resp_abc = self._post_assinado(
            TwilioTwimlView,
            path_twiml,
            {
                "AccountSid": SID_A,
                "CallSid": "CAdddddddddddddddddddddddddddddddd",
                "To": "+5531999990000",
                "fhubLigacaoId": "abc",
            },
        )
        self.assertEqual(resp_abc.status_code, 403)

        with patch("crm_app.twilio_ligacoes_api._validar_pertinencia_ligacao_webhook") as mock_helper:
            params_bad = {
                "AccountSid": SID_A,
                "CallSid": lig_b.provider_call_id,
                "CallStatus": "completed",
            }
            req_bad = self.factory.post(
                path_status,
                params_bad,
                HTTP_X_TWILIO_SIGNATURE="assinatura-invalida",
                HTTP_X_FORWARDED_PROTO="https",
            )
            resp_bad = TwilioStatusView.as_view()(req_bad)
            self.assertEqual(resp_bad.status_code, 403)
            mock_helper.assert_not_called()
        lig_b.refresh_from_db()
        self.assertEqual(lig_b.status, "CHAMANDO")

        resp_ausente = self._post_assinado(
            TwilioStatusView,
            path_status,
            {
                "AccountSid": SID_A,
                "CallSid": "CAsemregistro00000000000000000000",
                "CallStatus": "ringing",
            },
        )
        self.assertEqual(resp_ausente.status_code, 404)

        resp_rec_ausente = self._post_assinado(
            TwilioRecordingView,
            path_rec,
            {
                "AccountSid": SID_A,
                "CallSid": "CAsemregistro00000000000000000000",
                "RecordingStatus": "completed",
                "RecordingSid": "REeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
                "RecordingUrl": "https://api.twilio.com/2010-04-01/Accounts/ACaaa/Recordings/REeee",
            },
        )
        self.assertEqual(resp_rec_ausente.status_code, 200)
