"""Etapa 4 Boas-vindas — isolamento multi-tenant da fila de envio."""
from __future__ import annotations

from io import StringIO
from unittest.mock import patch

from django.core.management import call_command
from django.test import TestCase

from billing.models import Assinatura
from crm_app.scheduler import _registrar_jobs
from tenants.models import Empresa
from tenants.utils import clear_current_tenant, get_current_tenant


class IsolamentoJobsBoasVindasTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme Jobs BV', slug='acme-jobs-bv')
        cls.globex = Empresa.objects.create(nome='Globex Jobs BV', slug='globex-jobs-bv')
        Assinatura.objects.update(status=Assinatura.Status.ACTIVE)

    def setUp(self):
        self.addCleanup(clear_current_tenant)

    def test_job_fila_boas_vindas_registrado(self):
        from apscheduler.schedulers.background import BackgroundScheduler

        scheduler = BackgroundScheduler(timezone='UTC')
        _registrar_jobs(scheduler)
        ids = {job.id for job in scheduler.get_jobs()}
        self.assertIn('processar_fila_boas_vindas', ids)

    def test_comando_percorre_empresas_com_tenant(self):
        visitados = []

        def fake_processar(*, dry_run, limite):
            tenant = get_current_tenant()
            self.assertIsNotNone(tenant)
            visitados.append(tenant.slug)

        with patch(
            'crm_app.management.commands.processar_fila_boas_vindas.Command._processar_empresa',
            side_effect=fake_processar,
        ):
            call_command('processar_fila_boas_vindas', limite=1, stdout=StringIO())

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertIsNone(get_current_tenant())

    def test_comando_filtra_por_slug(self):
        visitados = []

        def fake_processar(*, dry_run, limite):
            visitados.append(get_current_tenant().slug)

        with patch(
            'crm_app.management.commands.processar_fila_boas_vindas.Command._processar_empresa',
            side_effect=fake_processar,
        ):
            call_command(
                'processar_fila_boas_vindas',
                empresa_slug=self.globex.slug,
                limite=1,
                stdout=StringIO(),
            )

        self.assertEqual(visitados, [self.globex.slug])
