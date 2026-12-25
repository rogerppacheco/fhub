"""Onda 3 commit 3: Dashboard Nio, FPD só vencidas e meta por empresa."""
from __future__ import annotations

from datetime import date
from decimal import Decimal

from django.test import TestCase

from crm_app.models import ImportacaoFPD, QualidadeConfigEmpresa
from crm_app.services.qualidade_service import (
    dashboard_fpd_estilo_nio,
    meta_fpd_pct_empresa,
    taxa_fpd_somente_vencidas,
)
from tenants.models import Empresa
from tenants.utils import tenant_context


class DashboardNioOnda3Tests(TestCase):
    def setUp(self):
        self.empresa = Empresa.objects.create(nome="Emp Dash O3", slug="emp-dash-o3", ativo=True)

    def _imp(self, ordem, sit, dias=0, contrato=None):
        return ImportacaoFPD.objects.create(
            empresa=self.empresa,
            nr_ordem=ordem,
            id_contrato=ordem,
            indicador="FPD",
            dt_venc_orig=date(2026, 11, 10),
            vl_fatura=Decimal("80.00"),
            ds_status_fatura="NAO_PAGO",
            ds_sit_fatura=sit,
            nr_dias_atraso=dias,
            faixa="",
            contrato_m10=contrato,
        )

    def test_sit_vazia_sem_atraso_nao_conta_como_paga(self):
        with tenant_context(self.empresa):
            for i in range(3):
                self._imp(f"OS-VAZIA-{i}", "", dias=0)
            dash = dashboard_fpd_estilo_nio(indicador="FPD", meses=6, mes="2026-11")
        coluna = next(c for c in dash["colunas"] if c["mes_fatura"] == "202611")
        self.assertEqual(coluna["fatura_paga"], 0)
        self.assertEqual(coluna["fatura_aberta"], 3)

    def test_reconciliacao_vinculadas_mais_nao_vinculadas(self):
        with tenant_context(self.empresa):
            self._imp("OS-SEM-1", "ABERTA")
            self._imp("OS-SEM-2", "")
            dash = dashboard_fpd_estilo_nio(indicador="FPD", meses=6, mes="2026-11")
        self.assertEqual(
            dash["linhas_vinculadas_crm"] + dash["linhas_nao_vinculadas_crm"],
            dash["total_planilha"],
        )
        self.assertEqual(dash["total_planilha"], 2)
        self.assertEqual(dash["linhas_nao_vinculadas_crm"], 2)
        self.assertEqual(dash["nao_vinculadas_label"], "Não vinculadas ao CRM")


class FpdSomenteVencidasTests(TestCase):
    def test_noventa_por_cento_a_vencer_nao_infla_fpd(self):
        # 1 paga, 0 atrasada, 9 a vencer: FPD vencidas = 0; em aberto = 90%.
        taxa = taxa_fpd_somente_vencidas(
            pago=1,
            acordo_ajuste=0,
            atrasado=0,
            cancelada_inadimplencia=0,
        )
        self.assertEqual(taxa, 0.0)
        em_aberto_pct = round(9 / 10 * 100, 1)
        self.assertEqual(em_aberto_pct, 90.0)

    def test_acordo_entra_no_denominador_sem_ser_inadimplencia(self):
        taxa = taxa_fpd_somente_vencidas(
            pago=7,
            acordo_ajuste=1,
            atrasado=1,
            cancelada_inadimplencia=1,
        )
        self.assertEqual(taxa, 20.0)


class MetaFpdPorEmpresaTests(TestCase):
    def test_meta_distinta_entre_empresas(self):
        emp_a = Empresa.objects.create(nome="Meta A", slug="meta-a-o3", ativo=True)
        emp_b = Empresa.objects.create(nome="Meta B", slug="meta-b-o3", ativo=True)
        QualidadeConfigEmpresa.objects.create(empresa=emp_a, meta_fpd_pct=Decimal("9.50"))
        QualidadeConfigEmpresa.objects.create(empresa=emp_b, meta_fpd_pct=Decimal("14.00"))
        with tenant_context(emp_a):
            self.assertEqual(meta_fpd_pct_empresa(), 9.5)
        with tenant_context(emp_b):
            self.assertEqual(meta_fpd_pct_empresa(), 14.0)
        emp_c = Empresa.objects.create(nome="Meta C", slug="meta-c-o3", ativo=True)
        with tenant_context(emp_c):
            self.assertEqual(meta_fpd_pct_empresa(), 11.0)
