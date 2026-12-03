"""Etapa 4 Performance — isolamento multi-tenant do job de envio."""
from __future__ import annotations

from unittest.mock import patch

from django.test import TestCase

from billing.models import Assinatura
from crm_app.scheduler import _registrar_jobs
from tenants.models import Empresa
from tenants.utils import clear_current_tenant, get_current_tenant


class IsolamentoJobsPerformanceTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme Jobs Perf', slug='acme-jobs-perf')
        cls.globex = Empresa.objects.create(nome='Globex Jobs Perf', slug='globex-jobs-perf')
        Assinatura.objects.update(status=Assinatura.Status.ACTIVE)

    def setUp(self):
        self.addCleanup(clear_current_tenant)

    def test_job_envio_performance_registrado(self):
        from apscheduler.schedulers.background import BackgroundScheduler

        scheduler = BackgroundScheduler(timezone='UTC')
        _registrar_jobs(scheduler)
        ids = {job.id for job in scheduler.get_jobs()}
        self.assertIn('processar_envio_performance', ids)

    def test_processar_envio_performance_visita_cada_empresa_com_tenant(self):
        from crm_app.tasks import processar_envio_performance

        visitados = []

        def fake_na_empresa():
            tenant = get_current_tenant()
            self.assertIsNotNone(tenant)
            visitados.append(tenant.slug)

        with patch(
            'crm_app.tasks._processar_envio_performance_na_empresa',
            side_effect=fake_na_empresa,
        ):
            processar_envio_performance()

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertIsNone(get_current_tenant())

    def test_processar_envio_performance_filtra_por_empresa_id(self):
        from crm_app.tasks import processar_envio_performance

        visitados = []

        def fake_na_empresa():
            visitados.append(get_current_tenant().slug)

        with patch(
            'crm_app.tasks._processar_envio_performance_na_empresa',
            side_effect=fake_na_empresa,
        ):
            processar_envio_performance(empresa_id=self.globex.id)

        self.assertEqual(visitados, [self.globex.slug])
