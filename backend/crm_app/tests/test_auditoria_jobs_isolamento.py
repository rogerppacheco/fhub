"""Etapa 4 — isolamento multi-tenant dos jobs/scheduler da Auditoria.

Garante que orquestrações percorrem empresas com ``tenant_context`` e que
operações por empresa não vazam registros entre Acme e Globex.
"""
from __future__ import annotations

from datetime import datetime, time, timedelta
from unittest.mock import patch
from zoneinfo import ZoneInfo

from django.test import TestCase, override_settings
from django.utils import timezone

from billing.models import Assinatura
from crm_app.models import (
    AuditoriaLigacao,
    Cliente,
    RelatorioTratamentoConfig,
    SessaoTratamento,
    Venda,
)
from crm_app.scheduler import (
    encerrar_sessoes_tratamento_ociosas,
    _registrar_jobs,
)
from crm_app.services.auditoria_gravacao_sync_service import sincronizar_todas_gravacoes_r2
from crm_app.services.relatorio_tratamento_service import processar_envio_relatorio
from crm_app.services.tempo_tratamento_service import encerrar_sessoes_ociosas
from crm_app.tasks import processar_fallback_auditoria_ligacoes_sonax
from tenants.models import Empresa
from tenants.utils import clear_current_tenant, get_current_tenant, tenant_context


class IsolamentoJobsAuditoriaTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme Jobs', slug='acme-jobs-aud')
        cls.globex = Empresa.objects.create(nome='Globex Jobs', slug='globex-jobs-aud')
        Assinatura.objects.update(status=Assinatura.Status.ACTIVE)

        cls.cliente_acme = Cliente.all_objects.create(
            nome_razao_social='Cliente Acme Jobs', cpf_cnpj='71111111111', empresa=cls.acme
        )
        cls.cliente_globex = Cliente.all_objects.create(
            nome_razao_social='Cliente Globex Jobs', cpf_cnpj='72222222222', empresa=cls.globex
        )
        cls.venda_acme = Venda.all_objects.create(cliente=cls.cliente_acme, empresa=cls.acme)
        cls.venda_globex = Venda.all_objects.create(cliente=cls.cliente_globex, empresa=cls.globex)

        agora = timezone.now()
        cls.sessao_acme = SessaoTratamento.all_objects.create(
            venda=cls.venda_acme,
            modulo=SessaoTratamento.MODULO_AUDITORIA,
            iniciado_em=agora - timedelta(minutes=40),
            ultimo_ping=agora - timedelta(minutes=40),
            empresa=cls.acme,
        )
        cls.sessao_globex = SessaoTratamento.all_objects.create(
            venda=cls.venda_globex,
            modulo=SessaoTratamento.MODULO_AUDITORIA,
            iniciado_em=agora,
            ultimo_ping=agora,
            empresa=cls.globex,
        )

        RelatorioTratamentoConfig.all_objects.create(
            empresa=cls.acme,
            ativo=True,
            timeout_ociosidade_minutos=10,
            horario_envio=time(9, 0),
        )
        RelatorioTratamentoConfig.all_objects.create(
            empresa=cls.globex,
            ativo=False,
            timeout_ociosidade_minutos=10,
            horario_envio=time(9, 0),
        )

        AuditoriaLigacao.all_objects.create(
            venda=cls.venda_acme, provider_call_id='jobs-acme-1', empresa=cls.acme
        )
        AuditoriaLigacao.all_objects.create(
            venda=cls.venda_globex, provider_call_id='jobs-globex-1', empresa=cls.globex
        )

    def setUp(self):
        self.addCleanup(clear_current_tenant)

    def test_jobs_auditoria_estao_registrados_no_apscheduler(self):
        from apscheduler.schedulers.background import BackgroundScheduler

        scheduler = BackgroundScheduler(timezone='UTC')
        _registrar_jobs(scheduler)
        ids = {job.id for job in scheduler.get_jobs()}
        esperados = {
            'processar_fallback_sonax_auditoria',
            'processar_relatorio_tratamento',
            'encerrar_sessoes_tratamento_ociosas',
            'processar_relatorio_esteira_gc',
        }
        self.assertTrue(esperados.issubset(ids), f'faltam jobs: {esperados - ids}')
        # Scheduler nunca foi startado — só validamos o registro dos job ids.

    def test_encerrar_sessoes_ociosas_respeita_tenant_atual(self):
        with tenant_context(self.acme):
            n = encerrar_sessoes_ociosas(10)
        self.assertEqual(n, 1)
        self.sessao_acme.refresh_from_db()
        self.sessao_globex.refresh_from_db()
        self.assertIsNotNone(self.sessao_acme.finalizado_em)
        self.assertEqual(self.sessao_acme.motivo_fim, SessaoTratamento.MOTIVO_TIMEOUT)
        self.assertIsNone(self.sessao_globex.finalizado_em)

    def test_scheduler_encerrar_sessoes_percorre_empresas_sem_cruzar(self):
        # Recria sessão ociosa Acme (teste anterior pode ter fechado).
        SessaoTratamento.all_objects.filter(pk=self.sessao_acme.pk).update(
            finalizado_em=None,
            motivo_fim='',
            duracao_segundos=None,
            ultimo_ping=timezone.now() - timedelta(minutes=40),
        )
        encerrar_sessoes_tratamento_ociosas()
        self.sessao_acme.refresh_from_db()
        self.sessao_globex.refresh_from_db()
        self.assertIsNotNone(self.sessao_acme.finalizado_em)
        self.assertIsNone(self.sessao_globex.finalizado_em)

    def test_processar_envio_relatorio_visita_cada_empresa_com_tenant(self):
        visitados = []

        def fake_na_empresa(agora):
            tenant = get_current_tenant()
            self.assertIsNotNone(tenant)
            visitados.append(tenant.slug)

        # Quarta 2026-12-02 10:00 (dia útil) — evita early-return de fim de semana.
        agora_util = datetime(2026, 12, 2, 10, 0, tzinfo=ZoneInfo('America/Sao_Paulo'))
        with patch(
            'crm_app.services.relatorio_tratamento_service._processar_envio_relatorio_na_empresa',
            side_effect=fake_na_empresa,
        ), patch(
            'crm_app.services.relatorio_tratamento_service.timezone.localtime',
            return_value=agora_util,
        ):
            processar_envio_relatorio()

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertEqual(get_current_tenant(), None)

    @override_settings(AUDITORIA_FALLBACK_SYNC_ENABLED=True)
    def test_fallback_sonax_percorre_empresas_com_tenant(self):
        visitados = []

        def fake_na_empresa(**kwargs):
            tenant = get_current_tenant()
            self.assertIsNotNone(tenant)
            visitados.append(tenant.slug)
            return {'verificadas': 1, 'atualizadas': 0, 'gravacoes': 0}

        with patch(
            'crm_app.tasks._processar_fallback_auditoria_ligacoes_sonax_na_empresa',
            side_effect=fake_na_empresa,
        ):
            totais = processar_fallback_auditoria_ligacoes_sonax()

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertGreaterEqual(totais['empresas'], 2)
        self.assertEqual(totais['verificadas'], totais['empresas'])
        self.assertEqual(get_current_tenant(), None)

    @override_settings(AUDITORIA_FALLBACK_SYNC_ENABLED=True)
    def test_fallback_sonax_com_tenant_no_contexto_fica_na_empresa(self):
        visitados = []

        def fake_na_empresa(**kwargs):
            visitados.append(get_current_tenant().slug)
            return {'verificadas': 1, 'atualizadas': 0, 'gravacoes': 0}

        with patch(
            'crm_app.tasks._processar_fallback_auditoria_ligacoes_sonax_na_empresa',
            side_effect=fake_na_empresa,
        ), tenant_context(self.acme):
            totais = processar_fallback_auditoria_ligacoes_sonax()

        self.assertEqual(visitados, [self.acme.slug])
        self.assertEqual(totais['empresas'], 1)

    def test_sync_gravacoes_r2_percorre_empresas_com_tenant(self):
        visitados = []

        def fake_na_empresa(**kwargs):
            visitados.append(get_current_tenant().slug)
            return {
                'ok': 0,
                'skip': 0,
                'erro': 0,
                'lotes': 0,
                'processadas': 0,
                'restantes': 0,
                'erros_unicos_sessao': 0,
            }

        with patch(
            'crm_app.services.auditoria_gravacao_sync_service._sincronizar_gravacoes_r2_na_empresa',
            side_effect=fake_na_empresa,
        ):
            totais = sincronizar_todas_gravacoes_r2(pausa_segundos=0)

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertGreaterEqual(totais['empresas'], 2)

    def test_sync_gravacoes_r2_filtra_por_slug(self):
        visitados = []

        def fake_na_empresa(**kwargs):
            visitados.append(get_current_tenant().slug)
            return {
                'ok': 0,
                'skip': 0,
                'erro': 0,
                'lotes': 0,
                'processadas': 0,
                'restantes': 0,
                'erros_unicos_sessao': 0,
            }

        with patch(
            'crm_app.services.auditoria_gravacao_sync_service._sincronizar_gravacoes_r2_na_empresa',
            side_effect=fake_na_empresa,
        ):
            totais = sincronizar_todas_gravacoes_r2(
                empresa_slug=self.globex.slug, pausa_segundos=0
            )

        self.assertEqual(visitados, [self.globex.slug])
        self.assertEqual(totais['empresas'], 1)
