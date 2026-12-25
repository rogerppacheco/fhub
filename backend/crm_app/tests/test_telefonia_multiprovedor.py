"""Testes da arquitetura multi-provedor (Etapa 1): registry, opcoes e CRUD."""
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase, override_settings
from rest_framework.test import APIRequestFactory, force_authenticate

from crm_app.auditoria_ligacoes_api import AuditoriaLigacaoOpcoesView
from crm_app.models import EmpresaTelefoniaConfig
from crm_app.services.telefonia.crypto import decrypt_secret, encrypt_secret
from crm_app.services.telefonia.registry import resolver_adaptador_empresa, resolver_provedor_empresa
from crm_app.telefonia_config_api import EmpresaTelefoniaConfigView
from tenants.models import Empresa
from tenants.utils import tenant_context

User = get_user_model()


class TestTelefoniaMultiProvedor(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.emp_a = Empresa.objects.create(nome="Tel A", slug="tel-a", ativo=True)
        self.emp_b = Empresa.objects.create(nome="Tel B", slug="tel-b", ativo=True)
        self.grp_aud = Group.objects.get_or_create(name="Auditoria")[0]
        self.grp_admin = Group.objects.get_or_create(name="Admin")[0]
        self.grp_dir = Group.objects.get_or_create(name="Diretoria")[0]

        self.aud_a = User.objects.create_user(
            username="aud_a", email="aud_a@test.local", password="x", empresa=self.emp_a
        )
        self.aud_a.groups.add(self.grp_aud)
        self.admin_a = User.objects.create_user(
            username="adm_a", email="adm_a@test.local", password="x", empresa=self.emp_a
        )
        self.admin_a.groups.add(self.grp_admin)
        self.aud_b = User.objects.create_user(
            username="aud_b", email="aud_b@test.local", password="x", empresa=self.emp_b
        )
        self.aud_b.groups.add(self.grp_aud)
        self.admin_b = User.objects.create_user(
            username="adm_b", email="adm_b@test.local", password="x", empresa=self.emp_b
        )
        self.admin_b.groups.add(self.grp_admin)

        with tenant_context(self.emp_a):
            EmpresaTelefoniaConfig.objects.create(
                empresa=self.emp_a,
                provedor="sonax",
                ativo=True,
            )
        with tenant_context(self.emp_b):
            EmpresaTelefoniaConfig.objects.create(
                empresa=self.emp_b,
                provedor="zenvia",
                ativo=True,
            )

    def test_registry_duas_empresas_provedores_diferentes(self):
        self.assertEqual(resolver_provedor_empresa(self.emp_a.id), "sonax")
        self.assertEqual(resolver_provedor_empresa(self.emp_b.id), "zenvia")
        self.assertFalse(resolver_adaptador_empresa(self.emp_a.id).suporta_webrtc())
        self.assertEqual(resolver_adaptador_empresa(self.emp_b.id).provider, "zenvia")

    def test_crypto_roundtrip_sem_vazar_no_log(self):
        token = encrypt_secret("segredo-teste")
        self.assertTrue(token)
        self.assertNotEqual(token, "segredo-teste")
        self.assertEqual(decrypt_secret(token), "segredo-teste")

    @override_settings(
        TELEFONIA_ALLOW_ENV_FALLBACK=True,
        TWILIO_ACCOUNT_SID="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
        TWILIO_API_KEY_SID="SKxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
        TWILIO_API_KEY_SECRET="env-secret-nao-deve-vazar",
        TWILIO_TWIML_APP_SID="APxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
        TWILIO_AUTH_TOKEN="env-auth-nao-deve-vazar",
    )
    def test_fallback_env_nao_sobrescreve_config_de_outro_tenant(self):
        self.assertEqual(resolver_provedor_empresa(self.emp_a.id), "sonax")
        self.assertEqual(resolver_provedor_empresa(self.emp_b.id), "zenvia")

    def test_opcoes_sem_credenciais_e_webrtc_false_para_sonax(self):
        with tenant_context(self.emp_a):
            req = self.factory.get("/api/crm/auditoria/ligacoes/opcoes/")
            req.empresa = self.emp_a
            force_authenticate(req, user=self.aud_a)
            resp = AuditoriaLigacaoOpcoesView.as_view()(req)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["voice_provider"], "sonax")
        self.assertEqual(resp.data["provider"], "sonax")
        self.assertFalse(resp.data["suporta_webrtc"])
        dumped = str(resp.data).lower()
        for needle in ("auth_token", "api_key_secret", "twilio_auth", "secret"):
            self.assertNotIn(needle, dumped)

    def test_crud_403_para_auditor_e_sem_vazamento_para_admin(self):
        with tenant_context(self.emp_a):
            req = self.factory.get("/api/crm/auditoria/ligacoes/config-telefonia/")
            req.empresa = self.emp_a
            force_authenticate(req, user=self.aud_a)
            resp = EmpresaTelefoniaConfigView.as_view()(req)
            self.assertEqual(resp.status_code, 403)

            req_put = self.factory.put(
                "/api/crm/auditoria/ligacoes/config-telefonia/",
                {
                    "provedor": "twilio",
                    "ativo": True,
                    "caller_id_e164": "+5531999990000",
                    "twilio_account_sid": "ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
                    "twilio_api_key_sid": "SKxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
                    "twilio_twiml_app_sid": "APxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
                    "twilio_edge": "sao-paulo",
                    "twilio_auth_token": "token-claro-nao-deve-voltar",
                    "twilio_api_key_secret": "secret-claro-nao-deve-voltar",
                },
                format="json",
            )
            req_put.empresa = self.emp_a
            force_authenticate(req_put, user=self.admin_a)
            resp_put = EmpresaTelefoniaConfigView.as_view()(req_put)

        self.assertEqual(resp_put.status_code, 403)

        cfg_byoc = EmpresaTelefoniaConfig.all_objects.get(empresa=self.emp_a)
        cfg_byoc.modo_conta = "byoc"
        cfg_byoc.permitir_cliente_editar = True
        cfg_byoc.provedores_permitidos = ["desativado", "twilio", "sonax"]
        cfg_byoc.save(update_fields=["modo_conta", "permitir_cliente_editar", "provedores_permitidos"])

        with tenant_context(self.emp_a):
            req_put = self.factory.put(
                "/api/crm/auditoria/ligacoes/config-telefonia/",
                {
                    "provedor": "twilio",
                    "ativo": True,
                    "caller_id_e164": "+5531999990000",
                    "twilio_account_sid": "ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
                    "twilio_api_key_sid": "SKxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
                    "twilio_twiml_app_sid": "APxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
                    "twilio_edge": "sao-paulo",
                    "twilio_auth_token": "token-claro-nao-deve-voltar",
                    "twilio_api_key_secret": "secret-claro-nao-deve-voltar",
                },
                format="json",
            )
            req_put.empresa = self.emp_a
            force_authenticate(req_put, user=self.admin_a)
            resp_put = EmpresaTelefoniaConfigView.as_view()(req_put)

        self.assertEqual(resp_put.status_code, 200)
        self.assertTrue(resp_put.data["has_auth_token"])
        self.assertTrue(resp_put.data["has_api_key_secret"])
        dumped = str(resp_put.data)
        self.assertNotIn("token-claro-nao-deve-voltar", dumped)
        self.assertNotIn("secret-claro-nao-deve-voltar", dumped)
        self.assertNotIn("twilio_auth_token_enc", dumped)
        self.assertNotIn("twilio_api_key_secret_enc", dumped)

        cfg = EmpresaTelefoniaConfig.all_objects.get(empresa=self.emp_a)
        self.assertEqual(decrypt_secret(cfg.twilio_auth_token_enc), "token-claro-nao-deve-voltar")
        self.assertNotEqual(cfg.twilio_auth_token_enc, "token-claro-nao-deve-voltar")

    def test_crud_nao_altera_config_de_outra_empresa(self):
        with tenant_context(self.emp_b):
            req = self.factory.get("/api/crm/auditoria/ligacoes/config-telefonia/")
            req.empresa = self.emp_b
            force_authenticate(req, user=self.admin_b)
            resp = EmpresaTelefoniaConfigView.as_view()(req)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["provedor"], "zenvia")
        self.assertEqual(resp.data["empresa_id"], self.emp_b.id)
