"""Onda 3 commit 4: bônus 9B, valor ausente e previsão guiada."""
from __future__ import annotations

from datetime import date
from decimal import Decimal
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from billing.models import Assinatura
from crm_app.models import ContratoM10, FaturaM10, QualidadeConfigEmpresa, SafraM10
from crm_app.services.qualidade_service import (
    classificar_status_bonus_m10,
    extrair_data_promessa_texto,
    valor_bonus_m10_empresa,
)
from crm_app.services.whatsapp.nio_templates import (
    body_params_fatura,
    montar_fallback_fatura_reducao_sinal,
    texto_valor_cobranca,
)
from tenants.models import Empresa
from tenants.utils import tenant_context


class BonusM10TresEstadosTests(TestCase):
    def setUp(self):
        self.empresa = Empresa.objects.create(nome="Bonus O3", slug="bonus-o3", ativo=True)

    def _contrato(self, status="ATIVO", downgrade=False):
        return ContratoM10.objects.create(
            numero_contrato=f"CTR-{ContratoM10.objects.count() + 1}",
            ordem_servico=f"OSB-{ContratoM10.objects.count() + 1}",
            cliente_nome="Cliente Bonus",
            cpf_cliente="00000000000",
            data_instalacao=date(2026, 1, 10),
            plano_original="Fibra",
            plano_atual="Fibra",
            valor_plano=Decimal("100.00"),
            status_contrato=status,
            teve_downgrade=downgrade,
        )

    def _faturas(self, contrato, statuses):
        for i, status in enumerate(statuses, start=1):
            fatura = contrato.faturas.get(numero_fatura=i)
            fatura.status = status
            fatura.valor = Decimal("100.00")
            fatura.save(update_fields=["status", "valor"])

    def test_confirmado_potencial_nao_elegivel_e_outros_neutra(self):
        with tenant_context(self.empresa):
            confirmado = self._contrato()
            self._faturas(confirmado, ["PAGO"] * 10)
            self.assertEqual(classificar_status_bonus_m10(confirmado), "CONFIRMADO")

            com_outros = self._contrato()
            self._faturas(com_outros, ["PAGO"] * 9 + ["OUTROS"])
            self.assertEqual(classificar_status_bonus_m10(com_outros), "POTENCIAL")

            potencial = self._contrato()
            self._faturas(potencial, ["PAGO"] * 3 + ["NAO_PAGO"] * 7)
            self.assertEqual(classificar_status_bonus_m10(potencial), "POTENCIAL")

            zero = self._contrato()
            self._faturas(zero, ["NAO_PAGO"] * 10)
            self.assertEqual(classificar_status_bonus_m10(zero), "NAO_ELEGIVEL")

            atrasado = self._contrato()
            self._faturas(atrasado, ["PAGO"] * 4 + ["ATRASADO"] + ["NAO_PAGO"] * 5)
            self.assertEqual(classificar_status_bonus_m10(atrasado), "NAO_ELEGIVEL")

            cancelado = self._contrato(status="CANCELADO")
            self._faturas(cancelado, ["PAGO"] * 10)
            self.assertEqual(classificar_status_bonus_m10(cancelado), "NAO_ELEGIVEL")

    def test_valor_bonus_por_empresa(self):
        outra = Empresa.objects.create(nome="Bonus B", slug="bonus-b-o3", ativo=True)
        QualidadeConfigEmpresa.objects.create(
            empresa=self.empresa,
            meta_fpd_pct=Decimal("11.00"),
            valor_bonus_m10=Decimal("180.00"),
        )
        QualidadeConfigEmpresa.objects.create(
            empresa=outra,
            meta_fpd_pct=Decimal("11.00"),
            valor_bonus_m10=Decimal("90.00"),
        )
        with tenant_context(self.empresa):
            self.assertEqual(valor_bonus_m10_empresa(), 180.0)
        with tenant_context(outra):
            self.assertEqual(valor_bonus_m10_empresa(), 90.0)

    def test_comando_dry_run_so_contagens(self):
        with tenant_context(self.empresa):
            contrato = self._contrato()
            self._faturas(contrato, ["PAGO"] * 10)
        out = StringIO()
        call_command("recalcular_bonus_m10", stdout=out)
        texto = out.getvalue()
        self.assertIn("dry_run=True", texto)
        self.assertIn("CONFIRMADO=", texto)
        self.assertNotIn("Cliente", texto)
        contrato.refresh_from_db()
        self.assertEqual(contrato.status_bonus_m10, "NAO_ELEGIVEL")


class ValorAusenteCobrancaTests(TestCase):
    def test_nao_inventa_reais_quando_valor_ausente(self):
        self.assertNotIn("R$", texto_valor_cobranca(None))
        self.assertNotIn("R$", texto_valor_cobranca(0))
        params = body_params_fatura("Ana", "Fatura 1", 0, date(2026, 2, 10))
        self.assertFalse(any(str(p).startswith("R$") for p in params))
        fatura = type("F", (), {"valor": 0, "data_vencimento": date(2026, 2, 10), "numero_fatura": 1, "numero_fatura_operadora": ""})()
        texto = montar_fallback_fatura_reducao_sinal("Ana", fatura)
        self.assertNotIn("R$", texto)
        self.assertIn("boleto", texto.lower())


class PrevisaoGuiadaTests(TestCase):
    def test_formatos_aceitos_e_frase_rejeitada(self):
        hoje = date(2026, 8, 1)
        self.assertEqual(extrair_data_promessa_texto("25/08", hoje=hoje), date(2026, 8, 25))
        self.assertEqual(extrair_data_promessa_texto("25/08/2026", hoje=hoje), date(2026, 8, 25))
        self.assertIsNone(extrair_data_promessa_texto("pago dia 25/08", hoje=hoje))


class DashboardM10TresEstadosApiTests(TestCase):
    def test_dashboard_m10_devolve_tres_estados_e_valor_da_empresa(self):
        empresa = Empresa.objects.create(nome="Bonus API", slug="bonus-api-o3", ativo=True)
        Assinatura.objects.filter(empresa=empresa).update(status=Assinatura.Status.ACTIVE)
        QualidadeConfigEmpresa.objects.create(
            empresa=empresa,
            meta_fpd_pct=Decimal("11.00"),
            valor_bonus_m10=Decimal("175.00"),
        )
        User = get_user_model()
        admin = User.objects.create_superuser(
            username="bonus_api_o3",
            email="bonus_api_o3@example.com",
            password="x",
            empresa=empresa,
        )
        with tenant_context(empresa):
            safra = SafraM10.objects.create(mes_referencia=date(2026, 1, 1))
            contrato = ContratoM10.objects.create(
                numero_contrato="CTR-API-1",
                ordem_servico="OS-API-1",
                cliente_nome="Cliente Bonus",
                cpf_cliente="00000000000",
                data_instalacao=date(2026, 1, 10),
                plano_original="Fibra",
                plano_atual="Fibra",
                valor_plano=Decimal("100.00"),
                status_contrato="ATIVO",
            )
            for i in range(1, 5):
                fatura = contrato.faturas.get(numero_fatura=i)
                fatura.status = "PAGO"
                fatura.save(update_fields=["status"])

        client = APIClient()
        client.force_authenticate(user=admin)
        resposta = client.get(
            f"/api/bonus-m10/dashboard-m10/?safra={safra.id}&page=1&page_size=10",
            HTTP_HOST="127.0.0.1",
            HTTP_X_TENANT_SLUG=empresa.slug,
        )
        self.assertEqual(resposta.status_code, 200)
        dados = resposta.json()
        self.assertEqual(dados["potenciais"], 1)
        self.assertEqual(dados["confirmados"], 0)
        self.assertEqual(dados["nao_elegiveis"], 0)
        self.assertEqual(dados["contratos"][0]["status_bonus_m10"], "POTENCIAL")
        self.assertEqual(dados["valor_bonus_unitario"], 175.0)
