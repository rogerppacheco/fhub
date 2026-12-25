"""Testes de isolamento multi-tenant do Commit 2 (HistoricoEnvioQualidade + WhatsAppIntegracaoConfig)."""
from __future__ import annotations

from datetime import date

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from crm_app.models import (
    ContratoM10,
    FaturaM10,
    HistoricoEnvioQualidade,
    WhatsAppIntegracaoConfig,
)
from crm_app.qualidade_api import QualidadeGestaoEnviosView
from crm_app.services.qualidade_service import (
    listar_gestao_envios_qualidade,
    resolver_contexto_cobranca_por_telefone,
)
from tenants.models import Empresa
from tenants.utils import tenant_context

User = get_user_model()


class MultitenantQualidadeTests(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.view = QualidadeGestaoEnviosView.as_view()
        self.emp_a = Empresa.objects.create(nome="Empresa Alpha", slug="alpha-mt")
        self.emp_b = Empresa.objects.create(nome="Empresa Beta", slug="beta-mt")

        self.grp_admin, _ = Group.objects.get_or_create(name="Admin")
        self.grp_auditoria, _ = Group.objects.get_or_create(name="Auditoria")
        self.grp_qualidade, _ = Group.objects.get_or_create(name="Qualidade")

        self.admin_a = User.objects.create_user(username="admin_a", password="x", empresa=self.emp_a)
        self.admin_a.groups.add(self.grp_admin)

        self.admin_b = User.objects.create_user(username="admin_b", password="x", empresa=self.emp_b)
        self.admin_b.groups.add(self.grp_admin)

        self.auditor_a = User.objects.create_user(username="auditor_a", password="x", empresa=self.emp_a)
        self.auditor_a.groups.add(self.grp_auditoria)

        self.qual_a = User.objects.create_user(username="qual_a", password="x", empresa=self.emp_a)
        self.qual_a.groups.add(self.grp_qualidade)

        with tenant_context(self.emp_a):
            self.ctr_a = ContratoM10.objects.create(
                numero_contrato="CTR-A-1",
                ordem_servico="10000001",
                cliente_nome="Cliente Alpha",
                cpf_cliente="11111111111",
                data_instalacao=date(2026, 1, 10),
                plano_original="Fibra",
                plano_atual="Fibra",
                valor_plano=99.90,
            )
            self.fat_a, _ = FaturaM10.objects.get_or_create(
                contrato=self.ctr_a,
                numero_fatura=1,
                defaults={"valor": 99.90, "data_vencimento": date(2026, 2, 10)},
            )
            self.hist_a = HistoricoEnvioQualidade.objects.create(
                contrato=self.ctr_a,
                fatura=self.fat_a,
                canal="WHATSAPP",
                origem="MANUAL",
                destinatario="5511999990001",
                mensagem="Cobranca Alpha",
                sucesso=True,
            )

        with tenant_context(self.emp_b):
            self.ctr_b = ContratoM10.objects.create(
                numero_contrato="CTR-B-1",
                ordem_servico="20000001",
                cliente_nome="Cliente Beta",
                cpf_cliente="22222222222",
                data_instalacao=date(2026, 1, 10),
                plano_original="Fibra",
                plano_atual="Fibra",
                valor_plano=119.90,
            )
            self.fat_b, _ = FaturaM10.objects.get_or_create(
                contrato=self.ctr_b,
                numero_fatura=1,
                defaults={"valor": 119.90, "data_vencimento": date(2026, 2, 10)},
            )
            self.hist_b = HistoricoEnvioQualidade.objects.create(
                contrato=self.ctr_b,
                fatura=self.fat_b,
                canal="WHATSAPP",
                origem="MANUAL",
                destinatario="5511999990001",  # Mesmo telefone em outro tenant
                mensagem="Cobranca Beta",
                sucesso=True,
            )

    def test_listar_gestao_envios_isola_por_tenant(self):
        with tenant_context(self.emp_a):
            res_a = listar_gestao_envios_qualidade()
        ids_a = [item["id"] for item in res_a["itens"]]
        self.assertEqual(ids_a, [self.hist_a.id])
        self.assertEqual(res_a["resumo"]["whatsapp_total"], 1)

        with tenant_context(self.emp_b):
            res_b = listar_gestao_envios_qualidade()
        ids_b = [item["id"] for item in res_b["itens"]]
        self.assertEqual(ids_b, [self.hist_b.id])
        self.assertEqual(res_b["resumo"]["whatsapp_total"], 1)

    def test_resolver_contexto_cobranca_isola_mesmo_telefone_por_tenant(self):
        with tenant_context(self.emp_a):
            ctx_a = resolver_contexto_cobranca_por_telefone("5511999990001")
        self.assertIsNotNone(ctx_a)
        self.assertEqual(ctx_a["contrato"].id, self.ctr_a.id)
        self.assertEqual(ctx_a["fatura"].id, self.fat_a.id)

        with tenant_context(self.emp_b):
            ctx_b = resolver_contexto_cobranca_por_telefone("5511999990001")
        self.assertIsNotNone(ctx_b)
        self.assertEqual(ctx_b["contrato"].id, self.ctr_b.id)
        self.assertEqual(ctx_b["fatura"].id, self.fat_b.id)

    def test_whatsapp_config_toggle_isolado_entre_empresas(self):
        with tenant_context(self.emp_a):
            cfg_a = WhatsAppIntegracaoConfig.load()
            self.assertFalse(cfg_a.envios_cliente_ativos)

        with tenant_context(self.emp_b):
            cfg_b = WhatsAppIntegracaoConfig.load()
            self.assertFalse(cfg_b.envios_cliente_ativos)
            self.assertNotEqual(cfg_a.pk, cfg_b.pk)

        # Admin da Empresa A liga o toggle -> só Empresa A muda
        with tenant_context(self.emp_a):
            req = self.factory.post(
                "/api/qualidade/cobranca/envios/",
                {"acao": "toggle_envios_cliente_ativos"},
                format="json",
            )
            req.empresa = self.emp_a
            force_authenticate(req, user=self.admin_a)
            resp = self.view(req)
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.data["envios_cliente_ativos"])

        with tenant_context(self.emp_a):
            self.assertTrue(WhatsAppIntegracaoConfig.load().envios_cliente_ativos)
        with tenant_context(self.emp_b):
            self.assertFalse(WhatsAppIntegracaoConfig.load().envios_cliente_ativos)

    def test_toggle_recusa_auditoria_e_qualidade_com_403(self):
        for usuario in (self.auditor_a, self.qual_a):
            with self.subTest(user=usuario.username):
                with tenant_context(self.emp_a):
                    req = self.factory.post(
                        "/api/qualidade/cobranca/envios/",
                        {"acao": "toggle_envios_cliente_ativos"},
                        format="json",
                    )
                    req.empresa = self.emp_a
                    force_authenticate(req, user=usuario)
                    resp = self.view(req)
                self.assertEqual(resp.status_code, 403)
