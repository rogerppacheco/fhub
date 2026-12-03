"""Etapa 4 Funil — isolamento multi-tenant dos jobs/scheduler."""
from __future__ import annotations

from io import StringIO
from unittest.mock import patch

from django.core.management import call_command
from django.test import TestCase

from billing.models import Assinatura
from crm_app.scheduler import _registrar_jobs
from tenants.models import Empresa
from tenants.utils import clear_current_tenant, get_current_tenant, tenant_context


class IsolamentoJobsFunilTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme Jobs Funil', slug='acme-jobs-funil')
        cls.globex = Empresa.objects.create(nome='Globex Jobs Funil', slug='globex-jobs-funil')
        Assinatura.objects.update(status=Assinatura.Status.ACTIVE)

    def setUp(self):
        self.addCleanup(clear_current_tenant)

    def test_jobs_funil_registrados_no_apscheduler(self):
        from apscheduler.schedulers.background import BackgroundScheduler

        scheduler = BackgroundScheduler(timezone='UTC')
        _registrar_jobs(scheduler)
        ids = {job.id for job in scheduler.get_jobs()}
        esperados = {
            'buscar_historico_pap_funil',
            'enviar_relatorio_historico_pap',
            'buscar_repescagem_bio_ged',
        }
        self.assertTrue(esperados.issubset(ids), f'faltam jobs: {esperados - ids}')

    def test_buscar_historico_pap_percorre_empresas_com_tenant(self):
        visitados = []

        def fake_criar(*args, **kwargs):
            visitados.append(get_current_tenant().slug)
            return (1, None)

        with patch(
            'crm_app.historico_pap_service.obter_pausa_rotina_automatica',
            return_value=None,
        ), patch(
            'crm_app.historico_pap_service.busca_em_andamento',
            return_value=None,
        ), patch(
            'crm_app.historico_pap_service.criar_e_iniciar_busca',
            side_effect=fake_criar,
        ):
            call_command('buscar_historico_pap_funil', stdout=StringIO())

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertIsNone(get_current_tenant())

    def test_buscar_historico_pap_filtra_por_slug(self):
        visitados = []

        def fake_criar(*args, **kwargs):
            visitados.append(get_current_tenant().slug)
            return (2, None)

        with patch(
            'crm_app.historico_pap_service.obter_pausa_rotina_automatica',
            return_value=None,
        ), patch(
            'crm_app.historico_pap_service.busca_em_andamento',
            return_value=None,
        ), patch(
            'crm_app.historico_pap_service.criar_e_iniciar_busca',
            side_effect=fake_criar,
        ):
            call_command(
                'buscar_historico_pap_funil',
                empresa=self.globex.slug,
                stdout=StringIO(),
            )

        self.assertEqual(visitados, [self.globex.slug])

    def test_buscar_repescagem_bio_percorre_empresas_com_tenant(self):
        visitados = []

        class FakeImp:
            pk = 9
            etapa = ''
            status = 'EM_ANDAMENTO'

        def fake_iniciar(*args, **kwargs):
            visitados.append(get_current_tenant().slug)
            return FakeImp(), True

        with patch(
            'crm_app.services.repescagem_bio_service.iniciar_importacao',
            side_effect=fake_iniciar,
        ):
            call_command('buscar_repescagem_bio_ged', stdout=StringIO())

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertIsNone(get_current_tenant())

    def test_funil_dispatch_percorre_empresas_com_tenant(self):
        from crm_app.services.funil_dispatch_service import processar_lotes_em_disparo

        visitados = []

        def fake_na_empresa(limite_por_lote=40):
            visitados.append(get_current_tenant().slug)
            return 0

        with patch(
            'crm_app.services.funil_dispatch_service._processar_lotes_em_disparo_na_empresa',
            side_effect=fake_na_empresa,
        ):
            processar_lotes_em_disparo()

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)

    def test_mailing_dispatch_percorre_empresas_com_tenant(self):
        from crm_app.services.mailing_dispatch_service import processar_lotes_em_disparo

        visitados = []

        def fake_na_empresa():
            visitados.append(get_current_tenant().slug)
            return 0

        with patch(
            'crm_app.services.mailing_dispatch_service._processar_lotes_em_disparo_na_empresa',
            side_effect=fake_na_empresa,
        ):
            processar_lotes_em_disparo()

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)

    def test_relatorio_historico_pap_visita_empresas(self):
        from crm_app.services.relatorio_historico_pap_service import (
            processar_envio_relatorio_historico_pap,
        )

        visitados = []

        def fake_enviar(**kwargs):
            visitados.append(get_current_tenant().slug)
            return {'ok': True, 'pulado': True}

        with patch(
            'crm_app.services.relatorio_historico_pap_service.enviar_relatorio',
            side_effect=fake_enviar,
        ):
            processar_envio_relatorio_historico_pap()

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertIsNone(get_current_tenant())

    def test_relatorio_historico_pap_com_tenant_fica_na_empresa(self):
        from crm_app.services.relatorio_historico_pap_service import (
            processar_envio_relatorio_historico_pap,
        )

        visitados = []

        def fake_enviar(**kwargs):
            visitados.append(get_current_tenant().slug)
            return {'ok': True}

        with patch(
            'crm_app.services.relatorio_historico_pap_service.enviar_relatorio',
            side_effect=fake_enviar,
        ), tenant_context(self.acme):
            processar_envio_relatorio_historico_pap()

        self.assertEqual(visitados, [self.acme.slug])
