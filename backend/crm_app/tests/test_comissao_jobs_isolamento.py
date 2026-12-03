"""Etapa 4 Comissão — isolamento multi-tenant do job de pré-aquecimento da folha."""
from __future__ import annotations

from unittest.mock import patch

from django.test import TestCase
from django.utils import timezone

from billing.models import Assinatura
from crm_app.scheduler import _registrar_jobs, preaquecer_cache_folha_comissionamento
from tenants.models import Empresa
from tenants.utils import clear_current_tenant, get_current_tenant


class IsolamentoJobsComissaoTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme Jobs Comissao', slug='acme-jobs-comissao')
        cls.globex = Empresa.objects.create(nome='Globex Jobs Comissao', slug='globex-jobs-comissao')
        Assinatura.objects.update(status=Assinatura.Status.ACTIVE)

    def setUp(self):
        self.addCleanup(clear_current_tenant)

    def test_jobs_folha_registrados_no_apscheduler(self):
        from apscheduler.schedulers.background import BackgroundScheduler

        scheduler = BackgroundScheduler(timezone='UTC')
        _registrar_jobs(scheduler)
        ids = {job.id for job in scheduler.get_jobs()}
        esperados = {
            'preaquecer_cache_folha',
            'preaquecer_cache_folha_meiodia',
        }
        self.assertTrue(esperados.issubset(ids), f'faltam jobs: {esperados - ids}')

    def test_preaquecer_folha_percorre_empresas_com_tenant(self):
        visitados = []

        def fake_calcular(ano, mes, *args, **kwargs):
            tenant = get_current_tenant()
            self.assertIsNotNone(tenant)
            visitados.append(tenant.slug)
            return {'periodo': f'{mes}/{ano}', 'vendedores': []}

        with patch(
            'crm_app.services.folha_comissionamento_cache.calcular_folha_mes_com_cache',
            side_effect=fake_calcular,
        ):
            preaquecer_cache_folha_comissionamento()

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertIsNone(get_current_tenant())

    def test_preaquecer_folha_usa_mes_corrente(self):
        chamadas = []

        def fake_calcular(ano, mes, *args, **kwargs):
            chamadas.append((ano, mes, get_current_tenant().slug))
            return {}

        hoje = timezone.now()
        with patch(
            'crm_app.services.folha_comissionamento_cache.calcular_folha_mes_com_cache',
            side_effect=fake_calcular,
        ):
            preaquecer_cache_folha_comissionamento()

        self.assertTrue(chamadas)
        for ano, mes, _slug in chamadas:
            self.assertEqual(ano, hoje.year)
            self.assertEqual(mes, hoje.month)
