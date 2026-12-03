"""Etapa 4 Antecipar — isolamento multi-tenant do relatório esteira GC."""
from __future__ import annotations

from datetime import datetime
from unittest.mock import patch
from zoneinfo import ZoneInfo

from django.test import TestCase

from billing.models import Assinatura
from crm_app.scheduler import _registrar_jobs
from tenants.models import Empresa
from tenants.utils import clear_current_tenant, get_current_tenant


class IsolamentoJobsAnteciparTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme Jobs Ant', slug='acme-jobs-ant')
        cls.globex = Empresa.objects.create(nome='Globex Jobs Ant', slug='globex-jobs-ant')
        Assinatura.objects.update(status=Assinatura.Status.ACTIVE)

    def setUp(self):
        self.addCleanup(clear_current_tenant)

    def test_job_relatorio_esteira_gc_registrado(self):
        from apscheduler.schedulers.background import BackgroundScheduler

        scheduler = BackgroundScheduler(timezone='UTC')
        _registrar_jobs(scheduler)
        ids = {job.id for job in scheduler.get_jobs()}
        self.assertIn('processar_relatorio_esteira_gc', ids)

    def test_relatorio_esteira_gc_visita_cada_empresa_com_tenant(self):
        from crm_app.services.relatorio_esteira_gc_service import (
            processar_envio_relatorio_esteira_gc,
        )

        visitados = []

        def fake_na_empresa(agora):
            tenant = get_current_tenant()
            self.assertIsNotNone(tenant)
            visitados.append(tenant.slug)

        agora_util = datetime(2026, 12, 2, 10, 0, tzinfo=ZoneInfo('America/Sao_Paulo'))
        with patch(
            'crm_app.services.relatorio_esteira_gc_service._processar_envio_relatorio_esteira_gc_na_empresa',
            side_effect=fake_na_empresa,
        ), patch(
            'crm_app.services.relatorio_esteira_gc_service.timezone.localtime',
            return_value=agora_util,
        ):
            processar_envio_relatorio_esteira_gc()

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertIsNone(get_current_tenant())
