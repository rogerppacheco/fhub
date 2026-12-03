"""Etapa 4 Esteira — isolamento multi-tenant (jobs/scheduler + PATCH status).

Garante registro dos jobs APScheduler, orquestrações com
``empresas_ativas_para_job`` + ``tenant_context``, e que mudança de
``status_esteira`` não cruza empresas.
"""
from __future__ import annotations

from datetime import datetime
from io import StringIO
from unittest.mock import patch
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management import call_command
from django.test import TestCase
from rest_framework_simplejwt.tokens import AccessToken

from billing.models import Assinatura
from crm_app.models import Cliente, StatusCRM, Venda
from crm_app.scheduler import _registrar_jobs
from tenants.models import Empresa
from tenants.utils import clear_current_tenant, get_current_tenant, tenant_context


def _bearer(usuario):
    return {'HTTP_AUTHORIZATION': f'Bearer {AccessToken.for_user(usuario)}'}


class IsolamentoJobsEsteiraTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme Jobs Est', slug='acme-jobs-est')
        cls.globex = Empresa.objects.create(nome='Globex Jobs Est', slug='globex-jobs-est')
        Assinatura.objects.update(status=Assinatura.Status.ACTIVE)

        cls.cliente_acme = Cliente.all_objects.create(
            nome_razao_social='Cliente Acme Jobs Est',
            cpf_cnpj='61111111118',
            empresa=cls.acme,
        )
        cls.cliente_globex = Cliente.all_objects.create(
            nome_razao_social='Cliente Globex Jobs Est',
            cpf_cnpj='62222222228',
            empresa=cls.globex,
        )
        cls.venda_acme = Venda.all_objects.create(cliente=cls.cliente_acme, empresa=cls.acme)
        cls.venda_globex = Venda.all_objects.create(
            cliente=cls.cliente_globex, empresa=cls.globex
        )

        cls.status_ag_acme = StatusCRM.all_objects.create(
            nome='AGENDADO', tipo='Esteira', empresa=cls.acme
        )
        cls.status_pend_acme = StatusCRM.all_objects.create(
            nome='PENDENTE', tipo='Esteira', empresa=cls.acme
        )
        cls.status_ag_globex = StatusCRM.all_objects.create(
            nome='AGENDADO', tipo='Esteira', empresa=cls.globex
        )

        Usuario = get_user_model()
        cls.usuario_acme = Usuario.objects.get(empresa=cls.acme)
        # Gestor de empresa precisa do grupo Diretoria para PATCH amplo na VendaViewSet.
        grupo_dir, _ = Group.objects.get_or_create(name='Diretoria')
        cls.usuario_acme.groups.add(grupo_dir)
        cls.usuario_global = Usuario.objects.create_user(
            username='dir-esteira-e4', password='x'
        )
        Venda.all_objects.filter(pk=cls.venda_globex.pk).update(
            status_esteira_id=cls.status_ag_globex.pk
        )
        cls.venda_globex.refresh_from_db()

    def setUp(self):
        self.addCleanup(clear_current_tenant)

    def test_jobs_esteira_estao_registrados_no_apscheduler(self):
        from apscheduler.schedulers.background import BackgroundScheduler

        scheduler = BackgroundScheduler(timezone='UTC')
        _registrar_jobs(scheduler)
        ids = {job.id for job in scheduler.get_jobs()}
        esperados = {
            'sync_status_esteira_pap_noturno',
            'lista_agendamento_vendedor_diario',
            'processar_relatorio_esteira_gc',
            'processar_relatorio_pendencia_cliente',
            'encerrar_sessoes_tratamento_ociosas',
        }
        self.assertTrue(esperados.issubset(ids), f'faltam jobs: {esperados - ids}')

    def test_sync_status_esteira_pap_percorre_empresas_com_tenant(self):
        visitados = []

        def fake_auto():
            visitados.append(get_current_tenant().slug)
            return False

        with patch(
            'crm_app.esteira_sync_status_pap_service.tentar_iniciar_automatico',
            side_effect=fake_auto,
        ):
            call_command('sync_status_esteira_pap', modo='automatico', stdout=StringIO())

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertIsNone(get_current_tenant())

    def test_sync_status_esteira_pap_filtra_por_slug(self):
        visitados = []

        def fake_auto():
            visitados.append(get_current_tenant().slug)
            return False

        with patch(
            'crm_app.esteira_sync_status_pap_service.tentar_iniciar_automatico',
            side_effect=fake_auto,
        ):
            call_command(
                'sync_status_esteira_pap',
                modo='automatico',
                empresa=self.globex.slug,
                stdout=StringIO(),
            )

        self.assertEqual(visitados, [self.globex.slug])

    def test_lista_agendamento_percorre_empresas_com_tenant(self):
        from crm_app.esteira_lista_agendamento_vendedor_service import (
            processar_disparo_lista_agendamento,
        )

        visitados = []

        def fake_na_empresa(periodo):
            tenant = get_current_tenant()
            self.assertIsNotNone(tenant)
            visitados.append(tenant.slug)
            return {'ok': True, 'enviados': 0, 'erros': []}

        with patch(
            'crm_app.esteira_lista_agendamento_vendedor_service._processar_disparo_lista_agendamento_na_empresa',
            side_effect=fake_na_empresa,
        ):
            processar_disparo_lista_agendamento('MANHA')

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertIsNone(get_current_tenant())

    def test_lista_agendamento_com_tenant_no_contexto_fica_na_empresa(self):
        from crm_app.esteira_lista_agendamento_vendedor_service import (
            processar_disparo_lista_agendamento,
        )

        visitados = []

        def fake_na_empresa(periodo):
            visitados.append(get_current_tenant().slug)
            return {'ok': True, 'enviados': 0, 'erros': []}

        with patch(
            'crm_app.esteira_lista_agendamento_vendedor_service._processar_disparo_lista_agendamento_na_empresa',
            side_effect=fake_na_empresa,
        ), tenant_context(self.acme):
            processar_disparo_lista_agendamento('TARDE')

        self.assertEqual(visitados, [self.acme.slug])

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

    def test_relatorio_pendencia_cliente_visita_cada_empresa_com_tenant(self):
        from crm_app.services.relatorio_pendencia_cliente_service import (
            processar_envio_relatorio_pendencia_cliente,
        )

        visitados = []

        def fake_na_empresa(agora):
            visitados.append(get_current_tenant().slug)

        agora_util = datetime(2026, 12, 2, 10, 0, tzinfo=ZoneInfo('America/Sao_Paulo'))
        with patch(
            'crm_app.services.relatorio_pendencia_cliente_service._processar_envio_relatorio_pendencia_cliente_na_empresa',
            side_effect=fake_na_empresa,
        ), patch(
            'crm_app.services.relatorio_pendencia_cliente_service.timezone.localtime',
            return_value=agora_util,
        ):
            processar_envio_relatorio_pendencia_cliente()

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertIsNone(get_current_tenant())

    def test_patch_status_esteira_nao_atualiza_venda_de_outra_empresa(self):
        """Membro Acme no tenant Acme não altera venda Globex (404 no queryset)."""
        resposta = self.client.patch(
            f'/api/crm/vendas/{self.venda_globex.pk}/',
            data={'status_esteira': self.status_pend_acme.pk},
            content_type='application/json',
            HTTP_X_TENANT_SLUG=self.acme.slug,
            **_bearer(self.usuario_acme),
        )
        self.assertIn(resposta.status_code, (403, 404))

        self.venda_globex.refresh_from_db()
        self.assertEqual(self.venda_globex.status_esteira_id, self.status_ag_globex.pk)

    def test_patch_status_esteira_atualiza_somente_na_empresa_corrente(self):
        resposta = self.client.patch(
            f'/api/crm/vendas/{self.venda_acme.pk}/',
            data={'status_esteira': self.status_pend_acme.pk},
            content_type='application/json',
            HTTP_X_TENANT_SLUG=self.acme.slug,
            **_bearer(self.usuario_acme),
        )
        self.assertEqual(
            resposta.status_code,
            200,
            msg=getattr(resposta, 'content', b'')[:500],
        )
        self.venda_acme.refresh_from_db()
        self.assertEqual(self.venda_acme.status_esteira_id, self.status_pend_acme.pk)

        self.venda_globex.refresh_from_db()
        self.assertEqual(self.venda_globex.status_esteira_id, self.status_ag_globex.pk)
