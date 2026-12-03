"""Etapa 4 Qualidade — isolamento multi-tenant dos jobs Match Nio."""
from __future__ import annotations

from unittest.mock import patch

from django.test import TestCase

from billing.models import Assinatura
from crm_app.scheduler import (
    _registrar_jobs,
    buscar_faturas_automatico,
    finalizar_match_nio_noturno,
)
from tenants.models import Empresa
from tenants.utils import clear_current_tenant, get_current_tenant


class IsolamentoJobsQualidadeTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme Jobs Qual', slug='acme-jobs-qual')
        cls.globex = Empresa.objects.create(nome='Globex Jobs Qual', slug='globex-jobs-qual')
        Assinatura.objects.update(status=Assinatura.Status.ACTIVE)

    def setUp(self):
        self.addCleanup(clear_current_tenant)

    def test_jobs_nio_registrados_no_apscheduler(self):
        from apscheduler.schedulers.background import BackgroundScheduler

        scheduler = BackgroundScheduler(timezone='UTC')
        _registrar_jobs(scheduler)
        ids = {job.id for job in scheduler.get_jobs()}
        esperados = {
            'buscar_faturas_diario',
            'finalizar_match_nio_noturno',
        }
        self.assertTrue(esperados.issubset(ids), f'faltam jobs: {esperados - ids}')

    def test_buscar_faturas_automatico_percorre_empresas_com_tenant(self):
        visitados = []

        def fake_lote(*args, **kwargs):
            tenant = get_current_tenant()
            self.assertIsNotNone(tenant)
            visitados.append(tenant.slug)
            return {'ok': True, 'processados': 0, 'restam': 0, 'resumo': {}}

        with patch(
            'crm_app.services.nio_match_service.processar_lote_match_noturno',
            side_effect=fake_lote,
        ):
            buscar_faturas_automatico()

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertIsNone(get_current_tenant())

    def test_finalizar_match_nio_percorre_empresas_com_tenant(self):
        visitados = []

        def fake_fin():
            tenant = get_current_tenant()
            self.assertIsNotNone(tenant)
            visitados.append(tenant.slug)
            return {'ok': True, 'finalizados': 0}

        with patch(
            'crm_app.services.nio_match_service.finalizar_janela_noturna',
            side_effect=fake_fin,
        ):
            finalizar_match_nio_noturno()

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertIsNone(get_current_tenant())
