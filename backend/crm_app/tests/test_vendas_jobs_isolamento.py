"""Etapa 4 Vendas — isolamento multi-tenant (models + jobs OSAB/PAP).

Cobre HistoricoAlteracaoVenda TenantAware, unicidade MotivoPendencia,
registro dos jobs no APScheduler e orquestrações com empresas_ativas_para_job
+ tenant_context (nunca Matriz-only silenciosa).
"""
from __future__ import annotations

from datetime import datetime
from io import StringIO
from unittest.mock import patch

from django.core.management import call_command
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.utils import timezone
from rest_framework_simplejwt.tokens import AccessToken

from billing.models import Assinatura
from crm_app.models import Cliente, HistoricoAlteracaoVenda, MotivoPendencia, Venda
from crm_app.scheduler import _registrar_jobs
from crm_app.services.import_osab_bi_pap_service import ResultadoImportOsabBi
from tenants.models import Empresa, TenantAwareModel
from tenants.utils import clear_current_tenant, get_current_tenant, tenant_context


def _bearer(usuario):
    return {'HTTP_AUTHORIZATION': f'Bearer {AccessToken.for_user(usuario)}'}


class IsolamentoModelsVendasTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme Vendas', slug='acme-vendas-e4')
        cls.globex = Empresa.objects.create(nome='Globex Vendas', slug='globex-vendas-e4')
        Assinatura.objects.update(status=Assinatura.Status.ACTIVE)

        cls.cliente_acme = Cliente.all_objects.create(
            nome_razao_social='Cliente Acme V4', cpf_cnpj='81111111111', empresa=cls.acme
        )
        cls.cliente_globex = Cliente.all_objects.create(
            nome_razao_social='Cliente Globex V4', cpf_cnpj='82222222222', empresa=cls.globex
        )
        cls.venda_acme = Venda.all_objects.create(cliente=cls.cliente_acme, empresa=cls.acme)
        cls.venda_globex = Venda.all_objects.create(cliente=cls.cliente_globex, empresa=cls.globex)

        cls.hist_acme = HistoricoAlteracaoVenda.all_objects.create(
            venda=cls.venda_acme,
            alteracoes={'campo': 'valor-acme'},
            empresa=cls.acme,
        )
        cls.hist_globex = HistoricoAlteracaoVenda.all_objects.create(
            venda=cls.venda_globex,
            alteracoes={'campo': 'valor-globex'},
            empresa=cls.globex,
        )
        MotivoPendencia.all_objects.create(
            nome='Endereço divergente', tipo_pendencia='CLIENTE', empresa=cls.acme
        )
        MotivoPendencia.all_objects.create(
            nome='Endereço divergente', tipo_pendencia='CLIENTE', empresa=cls.globex
        )

    def setUp(self):
        self.addCleanup(clear_current_tenant)

    def test_historico_alteracao_venda_e_tenant_aware(self):
        self.assertTrue(issubclass(HistoricoAlteracaoVenda, TenantAwareModel))
        self.assertFalse(HistoricoAlteracaoVenda._meta.get_field('empresa').null)

    def test_historico_isolado_por_empresa(self):
        with tenant_context(self.acme):
            self.assertEqual(list(HistoricoAlteracaoVenda.objects.all()), [self.hist_acme])
            self.assertFalse(
                HistoricoAlteracaoVenda.objects.filter(pk=self.hist_globex.pk).exists()
            )
        with tenant_context(self.globex):
            self.assertEqual(list(HistoricoAlteracaoVenda.objects.all()), [self.hist_globex])

    def test_historico_novo_herda_empresa_do_contexto(self):
        with tenant_context(self.acme):
            hist = HistoricoAlteracaoVenda.objects.create(
                venda=self.venda_acme, alteracoes={'os': '123'}
            )
        self.assertEqual(hist.empresa_id, self.acme.pk)

    def test_cliente_venda_isolados(self):
        with tenant_context(self.acme):
            self.assertEqual(list(Cliente.objects.all()), [self.cliente_acme])
            self.assertEqual(list(Venda.objects.all()), [self.venda_acme])
        with tenant_context(self.globex):
            self.assertEqual(list(Cliente.objects.all()), [self.cliente_globex])
            self.assertEqual(list(Venda.objects.all()), [self.venda_globex])

    def test_motivo_pendencia_unico_por_empresa(self):
        with tenant_context(self.globex):
            MotivoPendencia.objects.create(
                nome='Falta de slot', tipo_pendencia='OPERADORA'
            )
        with tenant_context(self.acme):
            MotivoPendencia.objects.create(
                nome='Falta de slot', tipo_pendencia='OPERADORA'
            )
            with self.assertRaises(IntegrityError), transaction.atomic():
                MotivoPendencia.objects.create(
                    nome='Falta de slot', tipo_pendencia='OPERADORA'
                )


class IsolamentoRotasVendasTests(TestCase):
    """Paths da UI crm_vendas ampliados na Etapa 2 exigem tenant."""

    # ViaCEP exige CEP no path (`/api/crm/viacep/<cep>/`) — sem CEP dá 404 de URL;
    # tenant_required sem slug ainda cobre o prefixo migrado.
    ROTAS_SEM_SLUG = (
        '/api/crm/vendas/',
        '/api/crm/clientes/',
        '/api/crm/duplicar-venda/',
        '/api/crm/dashboard-resumo/',
        '/api/crm/formas-pagamento/',
        '/api/crm/status/',
        '/api/crm/motivos-pendencia/',
        '/api/crm/lista-vendedores/',
        '/api/crm/viacep/',
    )
    ROTAS_CROSS_TENANT = (
        '/api/crm/vendas/',
        '/api/crm/clientes/',
        '/api/crm/duplicar-venda/',
        '/api/crm/dashboard-resumo/',
        '/api/crm/formas-pagamento/',
        '/api/crm/status/',
        '/api/crm/motivos-pendencia/',
        '/api/crm/lista-vendedores/',
        '/api/crm/viacep/01310100/',
    )

    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme Rotas V', slug='acme-rotas-v')
        cls.globex = Empresa.objects.create(nome='Globex Rotas V', slug='globex-rotas-v')
        Assinatura.objects.update(status=Assinatura.Status.ACTIVE)
        from django.contrib.auth import get_user_model

        Usuario = get_user_model()
        cls.usuario_acme = Usuario.objects.get(empresa=cls.acme)
        cls.usuario_global = Usuario.objects.create_user(username='dir-vendas-e4', password='x')

    def setUp(self):
        self.addCleanup(clear_current_tenant)

    def test_rotas_vendas_sem_slug_retornam_400(self):
        for rota in self.ROTAS_SEM_SLUG:
            with self.subTest(rota=rota):
                resposta = self.client.get(rota, **_bearer(self.usuario_global))
                self.assertEqual(resposta.status_code, 400)
                self.assertEqual(resposta.json()['code'], 'tenant_required')

    def test_rotas_vendas_recusam_usuario_de_outra_empresa(self):
        for rota in self.ROTAS_CROSS_TENANT:
            with self.subTest(rota=rota):
                resposta = self.client.get(
                    rota, HTTP_X_TENANT_SLUG='globex-rotas-v', **_bearer(self.usuario_acme)
                )
                self.assertEqual(resposta.status_code, 403)


class IsolamentoJobsVendasTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme Jobs V', slug='acme-jobs-v')
        cls.globex = Empresa.objects.create(nome='Globex Jobs V', slug='globex-jobs-v')
        Assinatura.objects.update(status=Assinatura.Status.ACTIVE)

        cls.cliente_acme = Cliente.all_objects.create(
            nome_razao_social='Cliente Acme Jobs V', cpf_cnpj='91111111111', empresa=cls.acme
        )
        cls.cliente_globex = Cliente.all_objects.create(
            nome_razao_social='Cliente Globex Jobs V', cpf_cnpj='92222222222', empresa=cls.globex
        )
        cls.venda_acme = Venda.all_objects.create(
            cliente=cls.cliente_acme,
            empresa=cls.acme,
            ordem_servico='OS-ACME-1',
            data_abertura=timezone.make_aware(datetime(2026, 1, 10, 8, 30)),
        )
        cls.venda_globex = Venda.all_objects.create(
            cliente=cls.cliente_globex,
            empresa=cls.globex,
            ordem_servico='OS-GLOBEX-1',
            data_abertura=timezone.make_aware(datetime(2026, 1, 11, 9, 0)),
        )

    def setUp(self):
        self.addCleanup(clear_current_tenant)

    def test_jobs_vendas_osab_pap_registrados_no_apscheduler(self):
        from apscheduler.schedulers.background import BackgroundScheduler

        scheduler = BackgroundScheduler(timezone='UTC')
        _registrar_jobs(scheduler)
        ids = {job.id for job in scheduler.get_jobs()}
        esperados = {
            'importar_osab_bi_pap_0730',
            'importar_osab_bi_pap_1300',
            'importar_osab_bi_pap_1900',
            'sync_status_esteira_pap_noturno',
            'processar_fila_boas_vindas',
        }
        self.assertTrue(esperados.issubset(ids), f'faltam jobs: {esperados - ids}')

    def test_importar_osab_bi_pap_percorre_empresas_com_tenant(self):
        visitados = []

        def fake_export(**kwargs):
            tenant = get_current_tenant()
            self.assertIsNotNone(tenant)
            visitados.append(tenant.slug)
            return ResultadoImportOsabBi(
                ok=True,
                detail='ok-fake',
                matricula='TT000',
                arquivo='x.xlsx',
                bytes_arquivo=1,
                log_id=1,
                log_status='OK',
            )

        out = StringIO()
        with patch(
            'crm_app.management.commands.importar_osab_bi_pap.exportar_e_importar_osab_bi',
            side_effect=fake_export,
        ):
            call_command('importar_osab_bi_pap', stdout=out)

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertIsNone(get_current_tenant())

    def test_importar_osab_bi_pap_filtra_por_slug(self):
        visitados = []

        def fake_export(**kwargs):
            visitados.append(get_current_tenant().slug)
            return ResultadoImportOsabBi(ok=True, detail='ok', matricula='T')

        with patch(
            'crm_app.management.commands.importar_osab_bi_pap.exportar_e_importar_osab_bi',
            side_effect=fake_export,
        ):
            call_command('importar_osab_bi_pap', empresa=self.globex.slug)

        self.assertEqual(visitados, [self.globex.slug])

    def test_sync_status_esteira_pap_percorre_empresas_com_tenant(self):
        visitados = []

        def fake_auto():
            visitados.append(get_current_tenant().slug)
            return False

        with patch(
            'crm_app.esteira_sync_status_pap_service.tentar_iniciar_automatico',
            side_effect=fake_auto,
        ):
            call_command('sync_status_esteira_pap', modo='automatico')

        self.assertIn(self.acme.slug, visitados)
        self.assertIn(self.globex.slug, visitados)
        self.assertIsNone(get_current_tenant())

    def test_sincronizar_data_abertura_respeita_tenant_e_nao_cruza(self):
        """Sob tenant Acme, só vendas/OSAB da Acme entram no escopo do comando."""
        from crm_app.models import ImportacaoOsab

        ImportacaoOsab.all_objects.create(
            documento='OS-ACME-1',
            data_abertura=timezone.make_aware(datetime(2026, 1, 10, 14, 0)),
            empresa=self.acme,
        )
        ImportacaoOsab.all_objects.create(
            documento='OS-GLOBEX-1',
            data_abertura=timezone.make_aware(datetime(2026, 1, 11, 15, 0)),
            empresa=self.globex,
        )

        call_command(
            'sincronizar_data_abertura_osab_crm',
            empresa=self.acme.slug,
            aplicar=True,
        )

        self.venda_acme.refresh_from_db()
        self.venda_globex.refresh_from_db()
        # Acme alinhada ao espelho 14:00
        self.assertEqual(
            timezone.localtime(self.venda_acme.data_abertura).hour,
            14,
        )
        # Globex intacta (não visitada)
        self.assertEqual(
            timezone.localtime(self.venda_globex.data_abertura).hour,
            9,
        )
        with tenant_context(self.acme):
            self.assertTrue(
                HistoricoAlteracaoVenda.objects.filter(venda=self.venda_acme).exists()
            )
        with tenant_context(self.globex):
            self.assertFalse(
                HistoricoAlteracaoVenda.objects.filter(venda=self.venda_acme).exists()
            )
