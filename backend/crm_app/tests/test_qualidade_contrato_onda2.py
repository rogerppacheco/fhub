"""Testes da Onda 2 (Commit 5) — Contrato backend de Qualidade (fila inválida 400, ?mes=, meta_fpd_pct)."""

from datetime import date
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase
from rest_framework.test import APIRequestFactory, force_authenticate

from crm_app.models import ImportacaoFPD
from crm_app.qualidade_api import (
    QualidadeDashboardFpdNioView,
    QualidadeDashboardView,
    QualidadeEnviarAtrasadosView,
)
from crm_app.services.qualidade_service import _normalizar_fila_envio_atrasados
from tenants.models import Empresa
from tenants.utils import tenant_context


class QualidadeContratoOnda2Tests(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.empresa = Empresa.objects.create(nome='Emp Qualidade C5', slug='emp-qual-c5', ativo=True)
        self.perfil_admin, _ = Group.objects.get_or_create(name='Admin')
        User = get_user_model()
        self.admin = User.objects.create_user(
            username='admin_c5',
            email='admin_c5@test.local',
            password='x',
            empresa=self.empresa,
            is_staff=True,
            is_superuser=True,
        )
        self.admin.groups.add(self.perfil_admin)

    def test_fila_envio_atrasados_valida_enum_e_rejeita_tratamento_com_400(self):
        self.assertEqual(_normalizar_fila_envio_atrasados('atrasados'), 'atrasados')
        self.assertEqual(_normalizar_fila_envio_atrasados('lt60'), 'atrasados_lt60')
        self.assertEqual(_normalizar_fila_envio_atrasados('gte60'), 'atrasados_gte60')
        with self.assertRaises(ValueError):
            _normalizar_fila_envio_atrasados('tratamento')

        req = self.factory.post(
            '/api/qualidade/cobranca/enviar-atrasados/',
            {'mes': '2026-12', 'fila': 'tratamento'},
            format='json',
        )
        req.empresa = self.empresa
        force_authenticate(req, user=self.admin)
        with tenant_context(self.empresa):
            resp = QualidadeEnviarAtrasadosView.as_view()(req)
        self.assertEqual(resp.status_code, 400)
        self.assertIn('inválida', str(resp.data).lower())

    def test_dashboard_qualidade_inclui_meta_fpd_pct(self):
        req = self.factory.get('/api/qualidade/dashboard/?mes=2026-12')
        req.empresa = self.empresa
        force_authenticate(req, user=self.admin)
        with tenant_context(self.empresa):
            with patch(
                'crm_app.qualidade_api.qs.dashboard_qualidade',
                return_value={'kpis': {'total': 0}, 'filas': {}},
            ):
                resp = QualidadeDashboardView.as_view()(req)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data.get('meta_fpd_pct'), 11.0)

    def test_dashboard_fpd_nio_filtra_janela_por_mes(self):
        with tenant_context(self.empresa):
            ImportacaoFPD.objects.create(
                empresa=self.empresa,
                nr_ordem='OS-MES-10',
                indicador='FPD',
                dt_venc_orig=date(2026, 10, 15),
                vl_fatura=Decimal('100.00'),
                ds_sit_fatura='PAGO',
            )
            ImportacaoFPD.objects.create(
                empresa=self.empresa,
                nr_ordem='OS-MES-12',
                indicador='FPD',
                dt_venc_orig=date(2026, 12, 15),
                vl_fatura=Decimal('100.00'),
                ds_sit_fatura='ABERTO',
            )
            req = self.factory.get('/api/qualidade/dashboard-fpd-nio/?mes=2026-10')
            req.empresa = self.empresa
            force_authenticate(req, user=self.admin)
            resp = QualidadeDashboardFpdNioView.as_view()(req)
        self.assertEqual(resp.status_code, 200)
        colunas = [c.get('mes_fatura') for c in (resp.data.get('colunas') or []) if isinstance(c, dict)]
        self.assertIn('202610', colunas)
        self.assertNotIn('202612', colunas)
