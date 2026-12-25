import ast
import importlib
import json
import threading
from datetime import date
from io import BytesIO, StringIO
from pathlib import Path
from types import SimpleNamespace

import openpyxl
from django.apps import apps as django_apps
from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.models import AnonymousUser, Group, Permission
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import IntegrityError, connection, models, transaction
from django.http import HttpResponse
from django.test import RequestFactory, SimpleTestCase, TestCase, TransactionTestCase, override_settings
from django.test.utils import CaptureQueriesContext, isolate_apps
from django.urls import path, resolve
from django.utils import timezone
from rest_framework import serializers as drf_serializers
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.settings import api_settings
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from billing.models import Assinatura
from crm_app.models import (
    AgendamentoDisparo,
    AnteciparInstalacaoConfig,
    AnteciparInstalacaoSolicitacao,
    AreaVenda,
    AssertivaNomeCache,
    AuditoriaLigacao,
    AuditoriaSemSlotGC,
    CdoiSolicitacao,
    CicloPagamento,
    ChurnConsultaDebitoLote,
    ChurnConsultaDebitoNio,
    Campanha,
    CidadeOfertaEspecial,
    Cliente,
    ComissaoOperadora,
    Comunicado,
    ConfigComissaoVendedor,
    ConfigIsencaoBoletoVolume,
    ConfigDisparoFunil,
    ContratoM10,
    ControleTTCreditoCursorPap,
    ControleTTCreditoUsoDiario,
    ControleTTDiaTratado,
    DemandaInclusaoViabilidade,
    DocumentoConhecimentoIA,
    EsteiraVendasConfig,
    EtapaErroAjudaGc,
    FaturaM10,
    FhubApoia,
    FormaPagamento,
    HistoricoBuscaFatura,
    HistoricoConsultaAutomacaoPAP,
    FunilDisparoLote,
    LancamentoFinanceiro,
    BoasVindasEnviado,
    FilaEnvioBoasVindas,
    ImportacaoFPD,
    LogImportacaoFPD,
    MensagemClienteBoasVindas,
    QualidadeFocoTratamento,
    StatusBoasVindas,
    FunilTemplateEnvio,
    FunilTratamento,
    FunilVendaWppEvento,
    FunilVendaWppTentativa,
    GrupoDisparo,
    HistoricoPapBusca,
    HistoricoPapPedido,
    ImportacaoChurn,
    ImportacaoOsab,
    LogImportacaoAgendamento,
    LogImportacaoChurn,
    LogImportacaoDFV,
    LogImportacaoGdpPreco,
    LogImportacaoLegado,
    LogImportacaoOSAB,
    LogImportacaoRecompra,
    ListaAgendamentoVendedorEnviado,
    ListaAgendamentoVendedorSessao,
    LogEnvioPerformance,
    MailingContato,
    MailingEnvio,
    MailingLote,
    MotivoPendencia,
    NioReagendamentoExecucao,
    NioReagendamentoItem,
    Operadora,
    PagamentoComissao,
    PagamentoComissaoItem,
    PapBoEmUso,
    PedidoAjudaGc,
    PendenciaIndevidaAnexo,
    PendenciaIndevidaRegistro,
    Plano,
    PlanoValoresComissao,
    RegraComissao,
    RegraComissaoFaixa,
    RegraComissaoFaixaPlano,
    RepescagemBioImportacao,
    RepescagemBioPedidoPap,
    RepescagemBioRegistro,
    RelatorioTratamentoConfig,
    SafraM10,
    SessaoTratamento,
    StatusAgendamento,
    StatusCRM,
    SyncStatusEsteiraExecucao,
    UrlConhecimentoIA,
    Venda,
    VendaEsteiraEvento,
    ConversacaoEvento,
    ConversacaoNota,
    ConversacaoTarefa,
    WhatsAppChannel,
    WhatsAppConversation,
    WhatsAppIaConfig,
    WhatsAppTag,
    WhatsAppTelefoneSemIa,
)
from core.models import DiaFiscal, RegraAutomacao
from presenca.models import MotivoAusencia, Presenca
from crm_app.services.catalogos_iniciais import copiar_catalogos_da_matriz
from crm_app.services.catalogos_padrao import (
    FORMAS_DE_PAGAMENTO_PADRAO,
    MOTIVOS_DE_PENDENCIA_PADRAO,
    STATUS_PADRAO,
    MatrizInexistente,
    semear_catalogos_da_matriz,
)
from usuarios.models import CredencialRoboPAP, Perfil
from usuarios.permissions import CatalogoDaEmpresa, administra_a_empresa, administra_a_plataforma

from . import enforcement
from .auth import identificar_usuario
from .matriz import MATRIZ_NOME, MATRIZ_SLUG, obter_ou_criar_matriz
from .middleware import TenantMiddleware, exige_tenant, restrita_a_matriz
from .models import Empresa, ReferenciaDeOutraEmpresa, TenantAwareModel
from .permissions import IsTenantMember
from .testing import ativar_empresa_matriz
from .utils import (
    TenantNaoDefinido,
    ativar_escopo_global,
    clear_current_tenant,
    eh_usuario_global,
    em_escopo_global,
    escopo_global,
    get_current_tenant,
    limpar_contexto,
    opera_na_matriz,
    set_current_tenant,
    tenant_context,
)

Usuario = get_user_model()

# Rotas dos catálogos de vendas, na ordem dos models em MODELOS_DE_CATALOGO.
ROTAS_DE_CATALOGO = (
    '/api/crm/operadoras/',
    '/api/crm/planos/',
    '/api/crm/formas-pagamento/',
    '/api/crm/status/',
    '/api/crm/motivos-pendencia/',
    '/api/crm/status-agendamento/',
)
MODELOS_DE_CATALOGO = (Operadora, Plano, FormaPagamento, StatusCRM, MotivoPendencia, StatusAgendamento)


class ContextoTenantTests(SimpleTestCase):
    def tearDown(self):
        limpar_contexto()

    def test_sem_escopo_global_por_padrao(self):
        self.assertFalse(em_escopo_global())

    def test_escopo_global_vale_so_dentro_do_bloco(self):
        with escopo_global():
            self.assertTrue(em_escopo_global())
        self.assertFalse(em_escopo_global())

    def test_escopo_global_suspende_a_empresa_do_contexto_e_a_restaura(self):
        tenant = object()
        set_current_tenant(tenant)
        with escopo_global():
            self.assertIsNone(get_current_tenant())
            self.assertTrue(em_escopo_global())
        self.assertIs(get_current_tenant(), tenant)
        self.assertFalse(em_escopo_global())

    def test_empresa_definida_prevalece_sobre_o_escopo_global(self):
        ativar_escopo_global()
        with tenant_context(object()):
            self.assertFalse(em_escopo_global())
        self.assertTrue(em_escopo_global())

    def test_escopo_global_nao_vaza_para_outra_thread(self):
        ativar_escopo_global()
        visto = []
        thread = threading.Thread(target=lambda: visto.append(em_escopo_global()))
        thread.start()
        thread.join()
        self.assertEqual(visto, [False])

    def test_limpar_contexto_remove_empresa_e_escopo_global(self):
        set_current_tenant(object())
        ativar_escopo_global()
        limpar_contexto()
        self.assertIsNone(get_current_tenant())
        self.assertFalse(em_escopo_global())

    def test_sem_tenant_por_padrao(self):
        self.assertIsNone(get_current_tenant())

    def test_set_get_clear(self):
        tenant = object()
        set_current_tenant(tenant)
        self.assertIs(get_current_tenant(), tenant)
        clear_current_tenant()
        self.assertIsNone(get_current_tenant())

    def test_tenant_nao_vaza_para_outra_thread(self):
        set_current_tenant(object())
        visto = []
        thread = threading.Thread(target=lambda: visto.append(get_current_tenant()))
        thread.start()
        thread.join()
        self.assertEqual(visto, [None])

    def test_tenant_context_restaura_o_anterior(self):
        externo, interno = object(), object()
        set_current_tenant(externo)
        with tenant_context(interno):
            self.assertIs(get_current_tenant(), interno)
        self.assertIs(get_current_tenant(), externo)

    def test_tenant_context_limpa_mesmo_com_excecao(self):
        with self.assertRaises(ValueError):
            with tenant_context(object()):
                raise ValueError
        self.assertIsNone(get_current_tenant())


@isolate_apps('tenants')
class TenantAwareModelTests(TransactionTestCase):
    """Usa um modelo concreto criado só para o teste, já que a base é abstrata."""

    def setUp(self):
        class Nota(TenantAwareModel):
            titulo = models.CharField(max_length=50)

            class Meta:
                app_label = 'tenants'

        self.Nota = Nota
        with connection.schema_editor() as editor:
            editor.create_model(Nota)
        self.addCleanup(self._remover_tabela)
        self.addCleanup(clear_current_tenant)

        self.acme = Empresa.objects.create(nome='Acme', slug='acme')
        self.globex = Empresa.objects.create(nome='Globex', slug='globex')
        Nota.all_objects.create(titulo='da acme', empresa=self.acme)
        Nota.all_objects.create(titulo='da globex', empresa=self.globex)

    def _remover_tabela(self):
        with connection.schema_editor() as editor:
            editor.delete_model(self.Nota)

    def test_objects_filtra_pela_empresa_do_contexto(self):
        with tenant_context(self.acme):
            self.assertEqual(list(self.Nota.objects.values_list('titulo', flat=True)), ['da acme'])
        with tenant_context(self.globex):
            self.assertEqual(list(self.Nota.objects.values_list('titulo', flat=True)), ['da globex'])

    def test_objects_nao_alcanca_registro_de_outra_empresa(self):
        nota_globex = self.Nota.all_objects.get(titulo='da globex')
        with tenant_context(self.acme):
            with self.assertRaises(self.Nota.DoesNotExist):
                self.Nota.objects.get(pk=nota_globex.pk)

    @override_settings(TENANT_SEM_CONTEXTO_USA_MATRIZ=True)
    def test_sem_tenant_so_alcanca_a_matriz_quando_a_transicao_esta_ligada(self):
        matriz = obter_ou_criar_matriz(Empresa)
        self.Nota.all_objects.create(titulo='da matriz', empresa=matriz)
        self.assertEqual(list(self.Nota.objects.values_list('titulo', flat=True)), ['da matriz'])
        self.assertEqual(self.Nota.objects.filter(titulo='da acme').update(titulo='x'), 0)
        self.assertEqual(self.Nota.objects.all().delete()[0], 1)
        self.assertEqual(self.Nota.all_objects.count(), 2)

    @override_settings(TENANT_SEM_CONTEXTO_USA_MATRIZ=True)
    def test_sem_tenant_e_sem_matriz_cadastrada_nao_alcanca_nada(self):
        Empresa.objects.filter(slug=MATRIZ_SLUG).delete()
        self.assertEqual(self.Nota.objects.count(), 0)

    @override_settings(TENANT_SEM_CONTEXTO_USA_MATRIZ=False)
    def test_sem_tenant_e_com_a_transicao_desligada_nao_filtra(self):
        self.assertEqual(self.Nota.objects.count(), 2)

    @override_settings(TENANT_SEM_CONTEXTO_USA_MATRIZ=True)
    def test_escopo_global_alcanca_todas_as_empresas(self):
        with escopo_global():
            self.assertEqual(self.Nota.objects.count(), 2)
        self.assertEqual(self.Nota.objects.count(), 0)

    def test_escopo_global_nao_supera_a_empresa_definida_dentro_dele(self):
        with escopo_global(), tenant_context(self.acme):
            self.assertEqual(list(self.Nota.objects.values_list('titulo', flat=True)), ['da acme'])

    def test_all_objects_ignora_o_contexto(self):
        with tenant_context(self.acme):
            self.assertEqual(self.Nota.all_objects.count(), 2)

    def test_save_preenche_empresa_com_o_tenant_do_contexto(self):
        with tenant_context(self.globex):
            nota = self.Nota(titulo='nova')
            nota.save()
        self.assertEqual(nota.empresa_id, self.globex.pk)

    def test_save_respeita_empresa_informada(self):
        with tenant_context(self.globex):
            nota = self.Nota.objects.create(titulo='explicita', empresa=self.acme)
        self.assertEqual(nota.empresa_id, self.acme.pk)

    @override_settings(TENANT_SEM_CONTEXTO_USA_MATRIZ=False)
    def test_save_sem_empresa_e_sem_tenant_falha(self):
        obter_ou_criar_matriz(Empresa)
        with self.assertRaises(TenantNaoDefinido):
            self.Nota(titulo='orfa').save()
        with self.assertRaises(TenantNaoDefinido):
            self.Nota.objects.bulk_create([self.Nota(titulo='orfa')])

    @override_settings(TENANT_SEM_CONTEXTO_USA_MATRIZ=True)
    def test_sem_tenant_grava_na_matriz_quando_a_transicao_esta_ligada(self):
        matriz = obter_ou_criar_matriz(Empresa)
        nota = self.Nota(titulo='herdada')
        nota.save()
        self.assertEqual(nota.empresa_id, matriz.pk)

    @override_settings(TENANT_SEM_CONTEXTO_USA_MATRIZ=True)
    def test_transicao_ligada_sem_matriz_cadastrada_falha(self):
        Empresa.objects.filter(slug=MATRIZ_SLUG).delete()
        with self.assertRaises(TenantNaoDefinido):
            self.Nota(titulo='orfa').save()

    @override_settings(TENANT_SEM_CONTEXTO_USA_MATRIZ=True)
    def test_tenant_do_contexto_prevalece_sobre_a_matriz(self):
        obter_ou_criar_matriz(Empresa)
        with tenant_context(self.acme):
            nota = self.Nota.objects.create(titulo='da acme 2')
        self.assertEqual(nota.empresa_id, self.acme.pk)

    def test_bulk_create_preenche_a_empresa_do_contexto(self):
        with tenant_context(self.globex):
            self.Nota.objects.bulk_create(
                [self.Nota(titulo='lote 1'), self.Nota(titulo='lote 2', empresa=self.acme)]
            )
        self.assertEqual(self.Nota.all_objects.get(titulo='lote 1').empresa_id, self.globex.pk)
        self.assertEqual(self.Nota.all_objects.get(titulo='lote 2').empresa_id, self.acme.pk)

    @override_settings(TENANT_SEM_CONTEXTO_USA_MATRIZ=True)
    def test_bulk_create_sem_tenant_grava_na_matriz(self):
        matriz = obter_ou_criar_matriz(Empresa)
        self.Nota.objects.bulk_create([self.Nota(titulo='lote')])
        self.assertEqual(self.Nota.all_objects.get(titulo='lote').empresa_id, matriz.pk)

    def test_matriz_criada_pelo_helper_e_unica(self):
        matriz = obter_ou_criar_matriz(Empresa)
        self.assertEqual((matriz.slug, matriz.nome), (MATRIZ_SLUG, MATRIZ_NOME))
        self.assertEqual(obter_ou_criar_matriz(Empresa), matriz)
        self.assertEqual(Empresa.objects.filter(slug=MATRIZ_SLUG).count(), 1)


class RegrasDeRotaTests(SimpleTestCase):
    def test_rota_nova_de_api_exige_tenant(self):
        self.assertTrue(exige_tenant('/api/v1/vendas/'))

    def test_rotas_publicas_nao_exigem(self):
        for path in ('/admin/', '/admin/login/', '/health/', '/static/favicon.svg', '/favicon.ico',
                     '/api/auth/login/', '/api/crm/webhook-whatsapp/', '/api/crm/webhook-whatsapp/token/'):
            with self.subTest(path=path):
                self.assertFalse(exige_tenant(path))

    def test_apis_herdadas_ainda_nao_exigem(self):
        for path in ('/api/crm/vendas-status-count/', '/api/usuarios/',
                     '/api/osab/importar/'):
            with self.subTest(path=path):
                self.assertFalse(exige_tenant(path))

    def test_rotas_migradas_exigem_mesmo_sob_prefixo_herdado(self):
        for path in ('/api/crm/vendas/', '/api/crm/vendas/15/', '/api/crm/vendas/enviar-boas-vindas/',
                     '/api/crm/clientes/', '/api/crm/clientes/7/',
                     '/api/crm/atendimento-whatsapp/conversas/',
                     '/api/crm/atendimento-whatsapp/conversas/5511999990000/responder/',
                     '/api/crm/auditoria/ligacoes/historico/',
                     '/api/crm/auditoria/sem-slot/enviar/',
                     '/api/crm/auditoria/inclusao-viabilidade/',
                     '/api/crm/tratamento/iniciar/',
                     '/api/crm/pedido-ajuda-gc/enviar/',
                     '/api/crm/etapas-erro-ajuda-gc/',
                     '/api/crm/antecipar-instalacao/config/',
                     '/api/crm/esteira/config/',
                     '/api/crm/esteira/sync-status-pap/status/',
                     '/api/crm/funil-venda-wpp/tentativas/',
                     '/api/crm/funil-templates/config-disparo/',
                     '/api/crm/mailings/',
                     '/api/crm/comissionamento/',
                     '/api/crm/regras-comissao/',
                     '/api/crm/controle-tts/',
                     '/api/crm/performance-painel/',
                     '/api/crm/import/osab/',
                     '/api/crm/cdoi/listar/',
                     '/api/crm/fhub-apoia/list/',
                     '/api/crm/conhecimento-ia/list/',
                     '/api/crm/comunicados/',
                     '/api/bonus-m10/safras/',
                     '/api/presenca/registros/',
                     '/api/qualidade/dashboard/',
                     '/api/contas-servico-pap/',
                     *ROTAS_DE_CATALOGO, '/api/crm/planos/7/', '/api/crm/status/3/'):
            with self.subTest(path=path):
                self.assertTrue(exige_tenant(path))

    def test_webhook_auditoria_permanece_publico(self):
        self.assertFalse(exige_tenant('/api/crm/auditoria/ligacoes/webhook/'))
        self.assertFalse(restrita_a_matriz('/api/crm/auditoria/ligacoes/webhook/'))
        self.assertFalse(exige_tenant('/api/crm/auditoria/ligacoes/twilio/twiml/'))
        self.assertTrue(exige_tenant('/api/crm/auditoria/ligacoes/twilio/token/'))
        self.assertTrue(exige_tenant('/api/crm/auditoria/ligacoes/twilio/iniciar/'))

    def test_rota_migrada_nao_arrasta_vizinha_de_nome_parecido(self):
        # "/api/crm/status/" foi migrada; uma rota herdada cujo nome só começa igual, não.
        self.assertFalse(exige_tenant('/api/crm/status-de-outro-modulo/'))
        self.assertTrue(restrita_a_matriz('/api/crm/status-de-outro-modulo/'))

    def test_rota_publica_prevalece_sobre_rota_migrada(self):
        with override_settings(TENANT_MIGRATED_PATHS=('/api/crm/',)):
            self.assertFalse(exige_tenant('/api/crm/webhook-whatsapp/'))
            self.assertTrue(exige_tenant('/api/crm/comunicados/'))

    def test_paginas_fora_da_api_nao_exigem(self):
        self.assertFalse(exige_tenant('/'))
        self.assertFalse(exige_tenant('/area-interna/'))

    def test_caminho_exato_nao_vale_como_prefixo(self):
        self.assertTrue(exige_tenant('/api/favicon.ico'))

    # --- Contenção: o que só atende a Empresa Matriz ---

    def test_apis_herdadas_nao_migradas_e_admin_sao_restritos_a_matriz(self):
        for path in ('/api/osab/importar/', '/api/relatorios/x/', '/api/core/x/',
                     '/api/whatsapp/status/',
                     '/api/usuarios/nio-terceiros/', '/api/usuarios/nio-terceiros/importar/',
                     '/admin/', '/admin/crm_app/plano/'):
            with self.subTest(path=path):
                self.assertTrue(restrita_a_matriz(path))

    def test_rotas_isoladas_migradas_novas_publicas_e_paginas_atendem_qualquer_empresa(self):
        for path in ('/api/usuarios/', '/api/usuarios/7/', '/api/usuarios/lideres/', '/api/me/',
                     '/api/perfis/', '/api/grupos/', '/api/permissoes/', '/api/recursos/',
                     '/api/gestao-acessos/usuarios/',
                     '/api/crm/clientes/', '/api/crm/vendas/15/', '/api/crm/atendimento-whatsapp/conversas/',
                     '/api/crm/auditoria/ligacoes/historico/',
                     '/api/crm/tratamento/iniciar/',
                     '/api/crm/pedido-ajuda-gc/enviar/',
                     '/api/crm/etapas-erro-ajuda-gc/',
                     '/api/crm/antecipar-instalacao/config/',
                     '/api/crm/esteira/config/',
                     '/api/crm/esteira/churn-tratamento/',
                     '/api/crm/funil-venda-wpp/tentativas/',
                     '/api/crm/funil-templates/config-disparo/',
                     '/api/crm/mailings/',
                     '/api/crm/comissionamento/',
                     '/api/crm/regras-comissao/',
                     '/api/crm/boas-vindas/fila-status/',
                     '/api/qualidade/dashboard/',
                     '/api/presenca/',
                     '/api/crm/controle-tts/',
                     '/api/crm/performance-painel/',
                     '/api/crm/import/osab/',
                     '/api/crm/cdoi/listar/',
                     '/api/crm/fhub-apoia/list/',
                     '/api/crm/conhecimento-ia/list/',
                     '/api/crm/comunicados/',
                     '/api/bonus-m10/safras/',
                     '/api/contas-servico-pap/',
                     *ROTAS_DE_CATALOGO, '/api/crm/planos/7/',
                     '/api/v1/vendas/', '/api/billing/assinatura/',
                     '/api/auth/login/', '/api/crm/webhook-whatsapp/', '/api/crm/prevenda/publica/x/',
                     '/api/crm/auditoria/ligacoes/webhook/',
                     '/health/', '/static/favicon.svg', '/', '/area-interna/', '/governanca/'):
            with self.subTest(path=path):
                self.assertFalse(restrita_a_matriz(path))


class TenantMiddlewareTests(TestCase):
    ROTA_PROTEGIDA = '/api/v1/qualquer-recurso/'

    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme', slug='acme')
        cls.inativa = Empresa.objects.create(nome='Inativa', slug='inativa', ativo=False)

    def setUp(self):
        self.factory = RequestFactory()
        self.visto = {}
        self.addCleanup(clear_current_tenant)

    def _view(self, request):
        self.visto['tenant'] = get_current_tenant()
        self.visto['empresa'] = request.empresa
        self.visto['path_info'] = request.path_info
        return HttpResponse('ok')

    def _chamar(self, path, **extra):
        return TenantMiddleware(self._view)(self.factory.get(path, **extra))

    @staticmethod
    def _corpo(resposta):
        return json.loads(resposta.content)

    def test_header_valido_define_a_empresa_durante_a_requisicao(self):
        resposta = self._chamar(self.ROTA_PROTEGIDA, HTTP_X_TENANT_SLUG='acme')
        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(self.visto['tenant'], self.acme)
        self.assertEqual(self.visto['empresa'], self.acme)

    def test_tenant_e_limpo_depois_da_resposta(self):
        self._chamar(self.ROTA_PROTEGIDA, HTTP_X_TENANT_SLUG='acme')
        self.assertIsNone(get_current_tenant())

    def test_tenant_e_limpo_mesmo_se_a_view_falhar(self):
        def view_com_erro(request):
            raise RuntimeError('falha na view')

        with self.assertRaises(RuntimeError):
            TenantMiddleware(view_com_erro)(self.factory.get(self.ROTA_PROTEGIDA, HTTP_X_TENANT_SLUG='acme'))
        self.assertIsNone(get_current_tenant())

    def test_tenant_residual_da_thread_e_descartado(self):
        set_current_tenant(self.acme)
        self._chamar('/health/')
        self.assertIsNone(self.visto['tenant'])

    def test_rota_protegida_sem_slug_retorna_400(self):
        resposta = self._chamar(self.ROTA_PROTEGIDA)
        self.assertEqual(resposta.status_code, 400)
        self.assertEqual(resposta.headers['Content-Type'], 'application/json')
        self.assertEqual(self._corpo(resposta)['code'], 'tenant_required')
        self.assertEqual(self.visto, {})

    def test_rota_protegida_com_slug_inexistente_retorna_404(self):
        resposta = self._chamar(self.ROTA_PROTEGIDA, HTTP_X_TENANT_SLUG='nao-existe')
        self.assertEqual(resposta.status_code, 404)
        self.assertEqual(self._corpo(resposta)['code'], 'tenant_not_found')
        self.assertEqual(self.visto, {})

    def test_rota_protegida_com_empresa_inativa_retorna_404(self):
        resposta = self._chamar(self.ROTA_PROTEGIDA, HTTP_X_TENANT_SLUG='inativa')
        self.assertEqual(resposta.status_code, 404)

    def test_slug_malformado_retorna_404_sem_consultar_o_banco(self):
        with self.assertNumQueries(0):
            resposta = self._chamar(self.ROTA_PROTEGIDA, HTTP_X_TENANT_SLUG="acme' OR 1=1")
        self.assertEqual(resposta.status_code, 404)

    def test_rota_publica_passa_sem_tenant(self):
        resposta = self._chamar('/admin/login/')
        self.assertEqual(resposta.status_code, 200)
        self.assertIsNone(self.visto['empresa'])

    def test_rota_publica_com_header_invalido_passa_sem_tenant(self):
        resposta = self._chamar('/health/', HTTP_X_TENANT_SLUG='nao-existe')
        self.assertEqual(resposta.status_code, 200)
        self.assertIsNone(self.visto['tenant'])

    def test_rota_publica_com_header_valido_define_a_empresa(self):
        self._chamar('/health/', HTTP_X_TENANT_SLUG='acme')
        self.assertEqual(self.visto['tenant'], self.acme)

    def test_slug_na_url_define_a_empresa_e_remove_o_prefixo(self):
        resposta = self._chamar('/t/acme/api/v1/qualquer-recurso/')
        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(self.visto['tenant'], self.acme)
        self.assertEqual(self.visto['path_info'], self.ROTA_PROTEGIDA)

    def test_slug_inexistente_na_url_retorna_404_ate_em_rota_publica(self):
        resposta = self._chamar('/t/nao-existe/health/')
        self.assertEqual(resposta.status_code, 404)

    def test_slug_da_url_diferente_do_header_retorna_400(self):
        resposta = self._chamar('/t/acme/api/v1/x/', HTTP_X_TENANT_SLUG='inativa')
        self.assertEqual(resposta.status_code, 400)
        self.assertEqual(self._corpo(resposta)['code'], 'tenant_conflict')

    # --- Integração com a pilha real de middlewares e o roteamento ---

    def test_integracao_rota_protegida_sem_tenant(self):
        resposta = self.client.get(self.ROTA_PROTEGIDA)
        self.assertEqual(resposta.status_code, 400)
        self.assertEqual(resposta.json()['code'], 'tenant_required')

    def test_integracao_health_publico(self):
        self.assertEqual(self.client.get('/health/').status_code, 200)

    def test_integracao_prefixo_de_url_roteia_para_a_view_real(self):
        self.assertEqual(self.client.get('/t/acme/health/').status_code, 200)
        self.assertEqual(self.client.get('/t/nao-existe/health/').status_code, 404)

    def test_integracao_login_continua_acessivel_sem_tenant(self):
        resposta = self.client.post(
            '/api/auth/login/', {'username': 'ninguem', 'password': 'x'}, content_type='application/json'
        )
        self.assertNotIn(resposta.json().get('code'), ('tenant_required', 'tenant_not_found'))

    def test_integracao_erro_de_tenant_sai_com_cors(self):
        resposta = self.client.get(self.ROTA_PROTEGIDA, HTTP_ORIGIN='http://localhost:3000')
        self.assertEqual(resposta.status_code, 400)
        self.assertEqual(resposta.headers['Access-Control-Allow-Origin'], 'http://localhost:3000')

    def test_integracao_preflight_libera_o_header_de_tenant(self):
        resposta = self.client.options(
            self.ROTA_PROTEGIDA,
            HTTP_ORIGIN='http://localhost:3000',
            HTTP_ACCESS_CONTROL_REQUEST_METHOD='GET',
            HTTP_ACCESS_CONTROL_REQUEST_HEADERS='x-tenant-slug',
        )
        self.assertEqual(resposta.status_code, 200)
        self.assertIn('x-tenant-slug', resposta.headers['Access-Control-Allow-Headers'].lower())


class OnboardingEmpresaTests(TestCase):
    def test_criar_empresa_cria_gestor_vinculado(self):
        empresa = Empresa.objects.create(nome='Acme Telecom', slug='acme')
        gestor = Usuario.objects.get(empresa=empresa)
        self.assertEqual(gestor.username, 'gestor.acme')
        self.assertEqual(gestor.perfil.cod_perfil, 'gestor')
        self.assertTrue(gestor.is_active)
        self.assertTrue(gestor.has_usable_password())
        self.assertTrue(gestor.obriga_troca_senha)
        self.assertFalse(gestor.is_staff)
        self.assertFalse(gestor.is_superuser)

    def test_acesso_inicial_fica_na_instancia_e_autentica(self):
        empresa = Empresa.objects.create(nome='Acme', slug='acme')
        acesso = empresa.acesso_inicial
        self.assertEqual(acesso.username, 'gestor.acme')
        self.assertGreaterEqual(len(acesso.senha), 16)
        self.assertIsNotNone(authenticate(username=acesso.username, password=acesso.senha))

    def test_a_senha_nao_vai_para_o_log(self):
        with self.assertLogs('tenants.signals', level='INFO') as logs:
            with self.captureOnCommitCallbacks(execute=True):
                empresa = Empresa.objects.create(nome='Acme', slug='acme')
        self.assertEqual(len(logs.output), 1)
        self.assertIn('Acesso inicial criado para o gestor gestor.acme', logs.output[0])
        self.assertNotIn(empresa.acesso_inicial.senha, logs.output[0])

    def test_email_nao_sai_antes_do_commit(self):
        with self.assertNoLogs('tenants.signals', level='INFO'):
            Empresa.objects.create(nome='Acme', slug='acme')

    def test_cada_empresa_recebe_senha_diferente(self):
        acme = Empresa.objects.create(nome='Acme', slug='acme')
        globex = Empresa.objects.create(nome='Globex', slug='globex')
        self.assertNotEqual(acme.acesso_inicial.senha, globex.acesso_inicial.senha)

    def test_atualizar_empresa_nao_cria_outro_gestor(self):
        empresa = Empresa.objects.create(nome='Acme', slug='acme')
        empresa.nome = 'Acme S.A.'
        empresa.save()
        self.assertEqual(Usuario.objects.filter(empresa=empresa).count(), 1)

    def test_reaproveita_perfil_gestor_existente(self):
        existente = Perfil.objects.create(cod_perfil='GESTOR_ANTIGO', nome='Gestor')
        empresa = Empresa.objects.create(nome='Acme', slug='acme')
        self.assertEqual(Usuario.objects.get(empresa=empresa).perfil, existente)
        self.assertEqual(Perfil.objects.filter(nome__iexact='gestor').count(), 1)

    def test_username_em_uso_recebe_sufixo(self):
        Usuario.objects.create_user(username='gestor.acme', password='x')
        empresa = Empresa.objects.create(nome='Acme', slug='acme')
        self.assertEqual(Usuario.objects.get(empresa=empresa).username, 'gestor.acme-2')


class PingView(APIView):
    """View sem permission_classes: usa o padrão configurado em REST_FRAMEWORK."""

    def get(self, request):
        return Response({'empresa': request.empresa.slug})


class AbertaView(APIView):
    """Como as views herdadas, declara as próprias permissões e ignora o padrão."""

    permission_classes = [AllowAny]

    def get(self, request):
        return Response({'empresa': getattr(request.empresa, 'slug', None)})


class SoLoginView(AbertaView):
    permission_classes = [IsAuthenticated]


# URLconf usado só pelos testes de integração da permissão.
urlpatterns = [
    path('api/v1/ping/', PingView.as_view()),
    path('api/v1/aberta/', AbertaView.as_view()),
    path('api/v1/so-login/', SoLoginView.as_view()),
    # Prefixo herdado (LEGACY_UNSCOPED_PATHS) aberto a qualquer empresa (ISOLATED_LEGACY_PATHS)
    path('api/me/aberta/', AbertaView.as_view()),
    path('api/me/so-login/', SoLoginView.as_view()),
    # Prefixo herdado ainda não migrado: só a Empresa Matriz
    path('api/crm/so-login/', SoLoginView.as_view()),
    path('api/auth/aberta/', AbertaView.as_view()),  # prefixo público (PUBLIC_PATHS)
]


class IsTenantMemberTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme', slug='acme')
        cls.globex = Empresa.objects.create(nome='Globex', slug='globex')
        cls.usuario_acme = Usuario.objects.get(empresa=cls.acme)
        cls.usuario_global = Usuario.objects.create_user(username='diretoria', password='x')
        cls.superusuario_acme = Usuario.objects.create_superuser(
            username='root', password='x', empresa=cls.acme
        )

    def _permite(self, usuario, empresa, path='/api/v1/ping/'):
        request = SimpleNamespace(user=usuario, empresa=empresa, path_info=path)
        return IsTenantMember().has_permission(request, view=None)

    def test_usuario_da_propria_empresa(self):
        self.assertTrue(self._permite(self.usuario_acme, self.acme))

    def test_usuario_de_outra_empresa(self):
        self.assertFalse(self._permite(self.usuario_acme, self.globex))

    def test_usuario_global_acessa_qualquer_empresa(self):
        self.assertTrue(self._permite(self.usuario_global, self.acme))
        self.assertTrue(self._permite(self.usuario_global, self.globex))

    def test_superusuario_acessa_qualquer_empresa(self):
        self.assertTrue(self._permite(self.superusuario_acme, self.globex))

    def test_anonimo_com_empresa_resolvida(self):
        self.assertFalse(self._permite(AnonymousUser(), self.acme))

    def test_sem_empresa_em_rota_protegida(self):
        self.assertFalse(self._permite(self.usuario_acme, None))
        self.assertFalse(self._permite(self.usuario_global, None))

    def test_sem_empresa_em_rota_publica_ou_herdada(self):
        self.assertTrue(self._permite(AnonymousUser(), None, path='/api/auth/login/'))
        self.assertTrue(self._permite(self.usuario_acme, None, path='/api/osab/importar/'))
        self.assertFalse(self._permite(self.usuario_acme, None, path='/api/crm/comunicados/'))

    def test_rota_migrada_com_slug_de_outra_empresa(self):
        self.assertFalse(self._permite(self.usuario_acme, self.globex, path='/api/crm/comunicados/'))


@override_settings(ROOT_URLCONF='tenants.tests')
class IsTenantMemberIntegracaoTests(TestCase):
    """Pilha completa: middlewares, autenticação do DRF e permissão padrão."""

    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme', slug='acme')
        cls.globex = Empresa.objects.create(nome='Globex', slug='globex')
        # Empresas novas nascem bloqueadas pelo paywall; aqui o foco é a permissão.
        Assinatura.objects.update(status=Assinatura.Status.ACTIVE)
        cls.usuario_acme = Usuario.objects.get(empresa=cls.acme)
        cls.usuario_global = Usuario.objects.create_user(username='diretoria', password='x')

    def test_permissao_padrao_do_drf(self):
        self.assertEqual(api_settings.DEFAULT_PERMISSION_CLASSES, [IsAuthenticated, IsTenantMember])
        self.assertEqual(PingView.permission_classes, [IsAuthenticated, IsTenantMember])

    def test_membro_acessa_a_propria_empresa(self):
        self.client.force_login(self.usuario_acme)
        resposta = self.client.get('/api/v1/ping/', HTTP_X_TENANT_SLUG='acme')
        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(resposta.json(), {'empresa': 'acme'})

    def test_membro_nao_acessa_outra_empresa_pelo_header(self):
        self.client.force_login(self.usuario_acme)
        resposta = self.client.get('/api/v1/ping/', HTTP_X_TENANT_SLUG='globex')
        self.assertEqual(resposta.status_code, 403)

    def test_membro_nao_acessa_outra_empresa_pela_url(self):
        self.client.force_login(self.usuario_acme)
        resposta = self.client.get('/t/globex/api/v1/ping/')
        self.assertEqual(resposta.status_code, 403)

    def test_usuario_global_acessa_qualquer_empresa(self):
        self.client.force_login(self.usuario_global)
        for slug in ('acme', 'globex'):
            with self.subTest(slug=slug):
                resposta = self.client.get('/api/v1/ping/', HTTP_X_TENANT_SLUG=slug)
                self.assertEqual(resposta.json(), {'empresa': slug})

    def test_anonimo_recebe_401(self):
        resposta = self.client.get('/api/v1/ping/', HTTP_X_TENANT_SLUG='acme')
        self.assertEqual(resposta.status_code, 401)


def _bearer(usuario):
    """Cabeçalho Authorization com um token JWT de acesso válido para ``usuario``."""
    return {'HTTP_AUTHORIZATION': f'Bearer {AccessToken.for_user(usuario)}'}


class _CenarioDuasEmpresas(TestCase):
    """Duas empresas com assinatura ativa, um gestor em cada e um usuário global."""

    @classmethod
    def setUpTestData(cls):
        cls.acme = Empresa.objects.create(nome='Acme', slug='acme')
        cls.globex = Empresa.objects.create(nome='Globex', slug='globex')
        Assinatura.objects.update(status=Assinatura.Status.ACTIVE)
        cls.usuario_acme = Usuario.objects.get(empresa=cls.acme)
        cls.usuario_global = Usuario.objects.create_user(username='diretoria', password='x')
        cls.superusuario_acme = Usuario.objects.create_superuser(
            username='root', password='x', empresa=cls.acme
        )

    def setUp(self):
        self.addCleanup(clear_current_tenant)


class UsuarioGlobalTests(_CenarioDuasEmpresas):
    def test_quem_e_global(self):
        self.assertTrue(eh_usuario_global(self.usuario_global))
        self.assertTrue(eh_usuario_global(self.superusuario_acme))
        self.assertFalse(eh_usuario_global(self.usuario_acme))
        self.assertFalse(eh_usuario_global(AnonymousUser()))
        self.assertFalse(eh_usuario_global(None))


class IdentificarUsuarioTests(_CenarioDuasEmpresas):
    def setUp(self):
        super().setUp()
        self.factory = RequestFactory()

    def test_token_jwt_valido(self):
        request = self.factory.get('/api/crm/x/', **_bearer(self.usuario_acme))
        self.assertEqual(identificar_usuario(request), self.usuario_acme)

    def test_token_invalido_e_tratado_como_anonimo(self):
        request = self.factory.get('/api/crm/x/', HTTP_AUTHORIZATION='Bearer nao-e-um-token')
        self.assertIsNone(identificar_usuario(request))

    def test_token_de_usuario_inativo_e_tratado_como_anonimo(self):
        cabecalho = _bearer(self.usuario_acme)
        Usuario.objects.filter(pk=self.usuario_acme.pk).update(is_active=False)
        self.assertIsNone(identificar_usuario(self.factory.get('/api/crm/x/', **cabecalho)))

    def test_sem_credencial(self):
        self.assertIsNone(identificar_usuario(self.factory.get('/api/crm/x/')))

    def test_sessao(self):
        self.client.force_login(self.usuario_acme)
        request = self.factory.get('/api/crm/x/')
        request.session = self.client.session
        self.assertEqual(identificar_usuario(request), self.usuario_acme)

    def test_resultado_fica_em_cache_na_requisicao(self):
        request = self.factory.get('/api/crm/x/', **_bearer(self.usuario_acme))
        identificar_usuario(request)
        with self.assertNumQueries(0):
            self.assertEqual(identificar_usuario(request), self.usuario_acme)


class TenantImplicitoTests(_CenarioDuasEmpresas):
    """Rota de API herdada sem slug: o usuário de empresa opera dentro da própria empresa."""

    ROTA_HERDADA = '/api/usuarios/'

    def setUp(self):
        super().setUp()
        self.factory = RequestFactory()
        self.visto = {}

    def _view(self, request):
        self.visto['tenant'] = get_current_tenant()
        self.visto['empresa'] = request.empresa
        self.visto['global'] = em_escopo_global()
        return HttpResponse('ok')

    def _chamar(self, path, **extra):
        return TenantMiddleware(self._view)(self.factory.get(path, **extra))

    def test_usuario_de_empresa_recebe_a_propria_empresa(self):
        resposta = self._chamar(self.ROTA_HERDADA, **_bearer(self.usuario_acme))
        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(self.visto['empresa'], self.acme)
        self.assertEqual(self.visto['tenant'], self.acme)
        self.assertFalse(self.visto['global'])
        self.assertIsNone(get_current_tenant())

    def test_usuario_global_segue_sem_tenant_e_em_escopo_global(self):
        for usuario in (self.usuario_global, self.superusuario_acme):
            with self.subTest(usuario=usuario.username):
                self._chamar(self.ROTA_HERDADA, **_bearer(usuario))
                self.assertIsNone(self.visto['empresa'])
                self.assertIsNone(self.visto['tenant'])
                self.assertTrue(self.visto['global'])
                self.assertFalse(em_escopo_global())  # não sobra para a próxima requisição

    def test_usuario_global_com_slug_fica_restrito_a_empresa_do_slug(self):
        self._chamar(self.ROTA_HERDADA, HTTP_X_TENANT_SLUG='globex', **_bearer(self.usuario_global))
        self.assertEqual(self.visto['tenant'], self.globex)
        self.assertFalse(self.visto['global'])

    def test_anonimo_segue_sem_tenant_e_sem_escopo_global(self):
        self._chamar(self.ROTA_HERDADA)
        self.assertIsNone(self.visto['empresa'])
        self.assertIsNone(self.visto['tenant'])
        self.assertFalse(self.visto['global'])

    def test_slug_explicito_prevalece(self):
        self._chamar(self.ROTA_HERDADA, HTTP_X_TENANT_SLUG='globex', **_bearer(self.usuario_acme))
        self.assertEqual(self.visto['empresa'], self.globex)

    def test_rota_publica_nao_identifica_o_usuario(self):
        rotas = ('/api/auth/login/', '/health/', '/api/crm/webhook-whatsapp/', '/api/crm/prevenda/publica/x/')
        for usuario in (self.usuario_acme, self.usuario_global):
            for path in rotas:
                with self.subTest(path=path, usuario=usuario.username):
                    with self.assertNumQueries(0):
                        self._chamar(path, **_bearer(usuario))
                    self.assertIsNone(self.visto['empresa'])
                    self.assertIsNone(self.visto['tenant'])
                    self.assertFalse(self.visto['global'])

    def test_pagina_e_admin_dao_escopo_global_so_a_diretoria(self):
        for path in ('/painel-performance/', '/admin/crm_app/plano/'):
            with self.subTest(path=path):
                self._chamar(path, **_bearer(self.usuario_global))
                self.assertTrue(self.visto['global'])
                self.assertIsNone(self.visto['tenant'])

    def test_pagina_e_admin_restringem_o_usuario_de_empresa_aos_dados_dela(self):
        for path in ('/painel-performance/', '/admin/crm_app/plano/'):
            with self.subTest(path=path):
                self._chamar(path, **_bearer(self.usuario_acme))
                self.assertEqual(self.visto['tenant'], self.acme)
                self.assertFalse(self.visto['global'])
                # Fora da API não há paywall nem verificação de vínculo: só o escopo de dados.
                self.assertIsNone(self.visto['empresa'])
        self.assertIsNone(get_current_tenant())

    def test_pagina_de_usuario_de_empresa_inativa_continua_restrita_a_ela(self):
        Empresa.objects.filter(pk=self.acme.pk).update(ativo=False)
        resposta = self._chamar('/painel-performance/', **_bearer(self.usuario_acme))
        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(self.visto['tenant'], self.acme)

    def test_pagina_identifica_o_usuario_pela_sessao(self):
        self.client.force_login(self.usuario_global)
        request = self.factory.get('/admin/')
        request.session = self.client.session
        TenantMiddleware(self._view)(request)
        self.assertTrue(self.visto['global'])

    def test_rota_protegida_continua_exigindo_slug(self):
        resposta = self._chamar('/api/v1/qualquer-recurso/', **_bearer(self.usuario_acme))
        self.assertEqual(resposta.status_code, 400)
        self.assertEqual(json.loads(resposta.content)['code'], 'tenant_required')

    def test_usuario_de_empresa_inativa_e_barrado(self):
        Empresa.objects.filter(pk=self.acme.pk).update(ativo=False)
        resposta = self._chamar(self.ROTA_HERDADA, **_bearer(self.usuario_acme))
        self.assertEqual(resposta.status_code, 404)
        self.assertEqual(json.loads(resposta.content)['code'], 'tenant_not_found')
        self.assertEqual(self.visto, {})


@override_settings(ROOT_URLCONF='tenants.tests')
class VerificacaoCentralTests(_CenarioDuasEmpresas):
    """IsTenantMember roda em toda view do DRF, mesmo nas que declaram outras permissões."""

    def test_instalacao_e_idempotente(self):
        instalado = APIView.check_permissions
        enforcement.instalar()
        self.assertIs(APIView.check_permissions, instalado)

    def test_view_aberta_recusa_anonimo_com_empresa_resolvida(self):
        resposta = self.client.get('/api/v1/aberta/', HTTP_X_TENANT_SLUG='acme')
        self.assertEqual(resposta.status_code, 401)

    def test_view_aberta_recusa_usuario_de_outra_empresa(self):
        resposta = self.client.get(
            '/api/v1/aberta/', HTTP_X_TENANT_SLUG='globex', **_bearer(self.usuario_acme)
        )
        self.assertEqual(resposta.status_code, 403)
        self.assertEqual(resposta.json()['detail'], IsTenantMember.message)

    def test_view_com_permissao_propria_recusa_usuario_de_outra_empresa(self):
        for rota in ('/api/v1/so-login/', '/api/me/so-login/', '/t/globex/api/me/so-login/'):
            with self.subTest(rota=rota):
                extra = {} if rota.startswith('/t/') else {'HTTP_X_TENANT_SLUG': 'globex'}
                resposta = self.client.get(rota, **extra, **_bearer(self.usuario_acme))
                self.assertEqual(resposta.status_code, 403)

    def test_membro_e_usuario_global_passam(self):
        for usuario in (self.usuario_acme, self.usuario_global, self.superusuario_acme):
            with self.subTest(usuario=usuario.username):
                resposta = self.client.get(
                    '/api/v1/so-login/', HTTP_X_TENANT_SLUG='acme', **_bearer(usuario)
                )
                self.assertEqual(resposta.status_code, 200)
                self.assertEqual(resposta.json(), {'empresa': 'acme'})

    def test_autenticacao_por_sessao(self):
        self.client.force_login(self.usuario_acme)
        self.assertEqual(
            self.client.get('/api/v1/so-login/', HTTP_X_TENANT_SLUG='acme').status_code, 200
        )
        self.assertEqual(
            self.client.get('/api/v1/so-login/', HTTP_X_TENANT_SLUG='globex').status_code, 403
        )

    def test_rota_herdada_sem_slug_usa_a_empresa_do_usuario(self):
        resposta = self.client.get('/api/me/so-login/', **_bearer(self.usuario_acme))
        self.assertEqual(resposta.json(), {'empresa': 'acme'})

    def test_rota_herdada_sem_slug_fica_sem_empresa_para_usuario_global(self):
        resposta = self.client.get('/api/me/so-login/', **_bearer(self.usuario_global))
        self.assertEqual(resposta.json(), {'empresa': None})

    def test_rota_herdada_aberta_sem_slug_atende_anonimo(self):
        resposta = self.client.get('/api/me/aberta/')
        self.assertEqual(resposta.json(), {'empresa': None})

    def test_rota_publica_atende_anonimo_mesmo_com_slug(self):
        resposta = self.client.get('/api/auth/aberta/', HTTP_X_TENANT_SLUG='acme')
        self.assertEqual(resposta.status_code, 200)
        self.assertEqual(resposta.json(), {'empresa': 'acme'})


class ModelosMigradosTests(_CenarioDuasEmpresas):
    """Cliente, Venda e WhatsAppConversation isolados por empresa."""

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.matriz = obter_ou_criar_matriz(Empresa)
        cls.cliente_acme = Cliente.all_objects.create(
            nome_razao_social='Cliente da Acme', cpf_cnpj='11111111111', empresa=cls.acme
        )
        cls.cliente_globex = Cliente.all_objects.create(
            nome_razao_social='Cliente da Globex', cpf_cnpj='22222222222', empresa=cls.globex
        )
        cls.venda_acme = Venda.all_objects.create(cliente=cls.cliente_acme, empresa=cls.acme)
        cls.venda_globex = Venda.all_objects.create(cliente=cls.cliente_globex, empresa=cls.globex)
        cls.canal_acme = WhatsAppChannel.all_objects.create(
            role=WhatsAppChannel.ROLE_CLIENTE, empresa=cls.acme
        )
        cls.canal_globex = WhatsAppChannel.all_objects.create(
            role=WhatsAppChannel.ROLE_CLIENTE, empresa=cls.globex
        )
        cls.conversa_acme = WhatsAppConversation.all_objects.create(
            channel=cls.canal_acme, telefone='5511999990001', empresa=cls.acme
        )
        cls.conversa_globex = WhatsAppConversation.all_objects.create(
            channel=cls.canal_globex, telefone='5511999990002', empresa=cls.globex
        )

    def test_os_modelos_do_nucleo_e_do_inbox_herdam_de_tenant_aware_model(self):
        for modelo in (
            Cliente, Venda, WhatsAppConversation,
            WhatsAppChannel, WhatsAppTag, ConversacaoNota, ConversacaoTarefa, ConversacaoEvento,
            AuditoriaLigacao, AuditoriaSemSlotGC, DemandaInclusaoViabilidade,
            SessaoTratamento, RelatorioTratamentoConfig,
            PedidoAjudaGc, EtapaErroAjudaGc,
            AnteciparInstalacaoConfig, AnteciparInstalacaoSolicitacao,
        ):
            with self.subTest(modelo=modelo.__name__):
                self.assertTrue(issubclass(modelo, TenantAwareModel))
                self.assertFalse(modelo._meta.get_field('empresa').null)

    def test_canal_e_unico_por_empresa(self):
        with tenant_context(self.globex):
            WhatsAppChannel.objects.create(role=WhatsAppChannel.ROLE_FUNIL)
        with tenant_context(self.acme):
            WhatsAppChannel.objects.create(role=WhatsAppChannel.ROLE_FUNIL)
            with self.assertRaises(IntegrityError), transaction.atomic():
                WhatsAppChannel.objects.create(role=WhatsAppChannel.ROLE_CLIENTE)

    def test_satelites_da_conversa_ficam_na_empresa_dela(self):
        with tenant_context(self.acme):
            nota = ConversacaoNota.objects.create(conversa=self.conversa_acme, texto='ok')
            tarefa = ConversacaoTarefa.objects.create(conversa=self.conversa_acme, titulo='ligar')
            evento = ConversacaoEvento.objects.create(
                conversa=self.conversa_acme, tipo=ConversacaoEvento.TIPO_SISTEMA
            )
            tag = WhatsAppTag.objects.create(nome='quente')
            self.conversa_acme.tags.add(tag)
        self.assertEqual(nota.empresa, self.acme)
        self.assertEqual(tarefa.empresa, self.acme)
        self.assertEqual(evento.empresa, self.acme)
        self.assertEqual(tag.empresa, self.acme)
        with tenant_context(self.globex):
            self.assertFalse(ConversacaoNota.objects.filter(pk=nota.pk).exists())
            with self.assertRaises(ReferenciaDeOutraEmpresa):
                ConversacaoNota.objects.create(conversa=self.conversa_acme, texto='cruzado')

    def test_cada_empresa_so_enxerga_os_proprios_registros(self):
        casos = (
            (Cliente, self.cliente_acme, self.cliente_globex),
            (Venda, self.venda_acme, self.venda_globex),
            (WhatsAppConversation, self.conversa_acme, self.conversa_globex),
        )
        for modelo, da_acme, da_globex in casos:
            with self.subTest(modelo=modelo.__name__):
                with tenant_context(self.acme):
                    self.assertEqual(list(modelo.objects.all()), [da_acme])
                    self.assertFalse(modelo.objects.filter(pk=da_globex.pk).exists())
                with tenant_context(self.globex):
                    self.assertEqual(list(modelo.objects.all()), [da_globex])
                with escopo_global():
                    self.assertEqual(modelo.objects.count(), 2)
                self.assertEqual(modelo.objects.count(), 0)  # sem contexto: só a Matriz

    # --- Rotinas sem contexto (webhooks, Celery, comandos): só a Matriz ---

    def test_leitura_sem_contexto_so_alcanca_a_matriz(self):
        da_matriz = Cliente.objects.create(nome_razao_social='Herdado', cpf_cnpj='44444444444')
        venda_da_matriz = Venda.objects.create(cliente=da_matriz)
        self.assertEqual(list(Cliente.objects.all()), [da_matriz])
        self.assertEqual(list(Venda.objects.all()), [venda_da_matriz])
        self.assertFalse(Cliente.objects.filter(pk=self.cliente_acme.pk).exists())
        self.assertEqual(Venda.objects.filter(cliente__cpf_cnpj='11111111111').count(), 0)

    def test_get_or_create_sem_contexto_ignora_o_mesmo_cpf_em_outras_empresas(self):
        with tenant_context(self.globex):
            Cliente.objects.create(nome_razao_social='Homônimo', cpf_cnpj='11111111111')
        # Acme e Globex têm esse CPF; a rotina sem contexto não esbarra em nenhum dos dois.
        cliente, criado = Cliente.objects.get_or_create(
            cpf_cnpj='11111111111', defaults={'nome_razao_social': 'Da Matriz'}
        )
        self.assertTrue(criado)
        self.assertEqual(cliente.empresa, self.matriz)
        mesmo, criado = Cliente.objects.get_or_create(cpf_cnpj='11111111111')
        self.assertFalse(criado)
        self.assertEqual(mesmo, cliente)

    def test_thread_aberta_dentro_de_uma_requisicao_nao_herda_o_contexto_e_cai_na_matriz(self):
        # A thread só monta a consulta (não abre outra conexão com o banco de teste).
        consultas = []
        for contexto in (tenant_context(self.acme), escopo_global()):
            with contexto:
                thread = threading.Thread(target=lambda: consultas.append(str(Cliente.objects.all().query)))
                thread.start()
                thread.join()
        self.assertEqual(len(consultas), 2)
        for sql in consultas:
            self.assertIn(MATRIZ_SLUG, sql)

    def _clientes_vistos_em(self, path, **extra):
        vistos = []

        def view(request):
            vistos.extend(Cliente.objects.order_by('cpf_cnpj').values_list('cpf_cnpj', flat=True))
            return HttpResponse('ok')

        TenantMiddleware(view)(RequestFactory().post(path, **extra))
        return vistos

    def test_webhook_e_link_publico_so_leem_a_matriz(self):
        Cliente.objects.create(nome_razao_social='Herdado', cpf_cnpj='44444444444')
        for path in ('/api/crm/webhook-whatsapp/', '/api/crm/prevenda/publica/abc/'):
            for extra in ({}, _bearer(self.usuario_acme), _bearer(self.usuario_global)):
                with self.subTest(path=path, extra=bool(extra)):
                    self.assertEqual(self._clientes_vistos_em(path, **extra), ['44444444444'])

    def test_rota_herdada_sem_slug_le_conforme_quem_chama(self):
        Cliente.objects.create(nome_razao_social='Herdado', cpf_cnpj='44444444444')
        rota = '/api/usuarios/'
        self.assertEqual(self._clientes_vistos_em(rota), ['44444444444'])  # anônimo
        self.assertEqual(self._clientes_vistos_em(rota, **_bearer(self.usuario_acme)), ['11111111111'])
        self.assertEqual(
            self._clientes_vistos_em(rota, **_bearer(self.usuario_global)),
            ['11111111111', '22222222222', '44444444444'],
        )

    def test_relacao_reversa_tambem_e_filtrada(self):
        # Linha inconsistente (venda de uma empresa com cliente de outra): save() a
        # recusaria; bulk_create a grava, como faria um dado herdado.
        Venda.all_objects.bulk_create([Venda(cliente=self.cliente_acme, empresa=self.globex)])
        with tenant_context(self.acme):
            self.assertEqual(list(self.cliente_acme.vendas.all()), [self.venda_acme])

    def test_registro_novo_recebe_a_empresa_do_contexto(self):
        with tenant_context(self.globex):
            cliente = Cliente.objects.create(nome_razao_social='Novo', cpf_cnpj='33333333333')
            venda = Venda.objects.create(cliente=cliente)
            Venda.objects.bulk_create([Venda(cliente=cliente)])
            conversa = WhatsAppConversation.objects.create(
                channel=self.canal_globex, telefone='5511999990003'
            )
        self.assertEqual(cliente.empresa, self.globex)
        self.assertEqual(venda.empresa, self.globex)
        self.assertEqual(conversa.empresa, self.globex)
        self.assertEqual(Venda.all_objects.filter(empresa=self.globex).count(), 3)

    def test_gravacao_sem_tenant_vai_para_a_matriz(self):
        cliente = Cliente.objects.create(nome_razao_social='Herdado', cpf_cnpj='44444444444')
        venda = Venda.objects.create(cliente=cliente)
        self.assertEqual(cliente.empresa, self.matriz)
        self.assertEqual(venda.empresa, self.matriz)

    # --- Unicidade por empresa ---

    def test_mesmo_cpf_pode_ser_cliente_de_duas_empresas(self):
        with tenant_context(self.globex):
            repetido = Cliente.objects.create(nome_razao_social='Homônimo', cpf_cnpj='11111111111')
        self.assertEqual(repetido.empresa, self.globex)
        self.assertEqual(Cliente.all_objects.filter(cpf_cnpj='11111111111').count(), 2)

    def test_cpf_repetido_na_mesma_empresa_e_recusado(self):
        with tenant_context(self.acme):
            with self.assertRaises(IntegrityError), transaction.atomic():
                Cliente.objects.create(nome_razao_social='Duplicado', cpf_cnpj='11111111111')

    def test_get_or_create_por_cpf_nao_cruza_empresas(self):
        with tenant_context(self.globex):
            cliente, criado = Cliente.objects.get_or_create(
                cpf_cnpj='11111111111', defaults={'nome_razao_social': 'Da Globex'}
            )
        self.assertTrue(criado)
        self.assertNotEqual(cliente.pk, self.cliente_acme.pk)
        with tenant_context(self.acme):
            cliente, criado = Cliente.objects.get_or_create(
                cpf_cnpj='11111111111', defaults={'nome_razao_social': 'Outro'}
            )
        self.assertFalse(criado)
        self.assertEqual(cliente.pk, self.cliente_acme.pk)

    def test_pedido_pap_e_unico_por_empresa(self):
        Venda.all_objects.filter(pk=self.venda_acme.pk).update(pedido_pap='PED-1')
        with tenant_context(self.globex):
            Venda.objects.create(cliente=self.cliente_globex, pedido_pap='PED-1')
        with tenant_context(self.acme):
            with self.assertRaises(IntegrityError), transaction.atomic():
                Venda.objects.create(cliente=self.cliente_acme, pedido_pap='PED-1')

    def test_vendas_sem_pedido_pap_nao_conflitam(self):
        with tenant_context(self.acme):
            Venda.objects.create(cliente=self.cliente_acme)
            Venda.objects.create(cliente=self.cliente_acme)
        self.assertEqual(
            Venda.all_objects.filter(empresa=self.acme, pedido_pap__isnull=True).count(), 3
        )

    # --- Rotas dos três modelos: saíram da dispensa e exigem tenant ---

    def test_rotas_migradas_sem_slug_retornam_400(self):
        for rota in ('/api/crm/clientes/', '/api/crm/vendas/', '/api/crm/atendimento-whatsapp/conversas/',
                     '/api/crm/auditoria/ligacoes/historico/',
                     '/api/crm/tratamento/iniciar/',
                     '/api/crm/pedido-ajuda-gc/enviar/',
                     '/api/crm/etapas-erro-ajuda-gc/',
                     '/api/crm/antecipar-instalacao/config/'):
            with self.subTest(rota=rota):
                resposta = self.client.get(rota, **_bearer(self.usuario_global))
                self.assertEqual(resposta.status_code, 400)
                self.assertEqual(resposta.json()['code'], 'tenant_required')

    def test_rotas_migradas_recusam_usuario_de_outra_empresa(self):
        for rota in ('/api/crm/clientes/', '/api/crm/vendas/', '/api/crm/atendimento-whatsapp/conversas/',
                     '/api/crm/auditoria/ligacoes/historico/',
                     '/api/crm/tratamento/iniciar/',
                     '/api/crm/pedido-ajuda-gc/enviar/',
                     '/api/crm/etapas-erro-ajuda-gc/',
                     '/api/crm/antecipar-instalacao/config/'):
            with self.subTest(rota=rota):
                resposta = self.client.get(
                    rota, HTTP_X_TENANT_SLUG='globex', **_bearer(self.usuario_acme)
                )
                self.assertEqual(resposta.status_code, 403)

    def test_api_de_clientes_lista_so_os_da_empresa_do_slug(self):
        for slug, esperado in (('acme', 'Cliente da Acme'), ('globex', 'Cliente da Globex')):
            with self.subTest(slug=slug):
                resposta = self.client.get(
                    '/api/crm/clientes/', HTTP_X_TENANT_SLUG=slug, **_bearer(self.superusuario_acme)
                )
                self.assertEqual(resposta.status_code, 200, resposta.content)
                corpo = resposta.json()
                itens = corpo['results'] if isinstance(corpo, dict) else corpo
                self.assertEqual([item['nome_razao_social'] for item in itens], [esperado])

    def test_api_de_clientes_nao_entrega_registro_de_outra_empresa(self):
        resposta = self.client.get(
            f'/t/acme/api/crm/clientes/{self.cliente_globex.pk}/', **_bearer(self.superusuario_acme)
        )
        self.assertEqual(resposta.status_code, 404)
        resposta = self.client.get(
            f'/t/acme/api/crm/clientes/{self.cliente_acme.pk}/', **_bearer(self.superusuario_acme)
        )
        self.assertEqual(resposta.status_code, 200)


class IsolamentoAuditoriaTests(_CenarioDuasEmpresas):
    """Auditoria + satélites: cada empresa só enxerga os próprios registros."""

    MODELOS_AUDITORIA = (
        AuditoriaLigacao,
        AuditoriaSemSlotGC,
        DemandaInclusaoViabilidade,
        SessaoTratamento,
        RelatorioTratamentoConfig,
        PedidoAjudaGc,
        EtapaErroAjudaGc,
        AnteciparInstalacaoConfig,
        AnteciparInstalacaoSolicitacao,
    )

    ROTAS_MIGRADAS = (
        '/api/crm/auditoria/ligacoes/historico/',
        '/api/crm/auditoria/ligacoes/sincronizar-lote/',
        '/api/crm/auditoria/sem-slot/enviar/',
        '/api/crm/auditoria/sem-slot/relatorio/',
        '/api/crm/auditoria/inclusao-viabilidade/',
        '/api/crm/auditoria/sincronizar-vendas-pap/',
        '/api/crm/tratamento/iniciar/',
        '/api/crm/tratamento/relatorio/',
        '/api/crm/pedido-ajuda-gc/enviar/',
        '/api/crm/pedido-ajuda-gc/exportar/',
        '/api/crm/etapas-erro-ajuda-gc/',
        '/api/crm/antecipar-instalacao/config/',
    )

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        agora = timezone.now()
        dia = date(2026, 12, 1)

        cls.cliente_acme = Cliente.all_objects.create(
            nome_razao_social='Cliente Acme Aud', cpf_cnpj='51111111111', empresa=cls.acme
        )
        cls.cliente_globex = Cliente.all_objects.create(
            nome_razao_social='Cliente Globex Aud', cpf_cnpj='52222222222', empresa=cls.globex
        )
        cls.venda_acme = Venda.all_objects.create(cliente=cls.cliente_acme, empresa=cls.acme)
        cls.venda_globex = Venda.all_objects.create(cliente=cls.cliente_globex, empresa=cls.globex)

        cls.ligacao_acme = AuditoriaLigacao.all_objects.create(
            venda=cls.venda_acme, provider_call_id='call-acme-1', empresa=cls.acme
        )
        cls.ligacao_globex = AuditoriaLigacao.all_objects.create(
            venda=cls.venda_globex, provider_call_id='call-globex-1', empresa=cls.globex
        )
        cls.sem_slot_acme = AuditoriaSemSlotGC.all_objects.create(
            venda=cls.venda_acme,
            data_desejada_cliente=dia,
            turno_desejado_cliente='MANHA',
            empresa=cls.acme,
        )
        cls.sem_slot_globex = AuditoriaSemSlotGC.all_objects.create(
            venda=cls.venda_globex,
            data_desejada_cliente=dia,
            turno_desejado_cliente='TARDE',
            empresa=cls.globex,
        )
        cls.demanda_acme = DemandaInclusaoViabilidade.all_objects.create(
            protocolo='PROT-ACME', empresa=cls.acme
        )
        cls.demanda_globex = DemandaInclusaoViabilidade.all_objects.create(
            protocolo='PROT-GLOBEX', empresa=cls.globex
        )
        cls.sessao_acme = SessaoTratamento.all_objects.create(
            venda=cls.venda_acme,
            modulo=SessaoTratamento.MODULO_AUDITORIA,
            iniciado_em=agora,
            ultimo_ping=agora,
            empresa=cls.acme,
        )
        cls.sessao_globex = SessaoTratamento.all_objects.create(
            venda=cls.venda_globex,
            modulo=SessaoTratamento.MODULO_AUDITORIA,
            iniciado_em=agora,
            ultimo_ping=agora,
            empresa=cls.globex,
        )
        cls.relatorio_acme = RelatorioTratamentoConfig.all_objects.create(empresa=cls.acme)
        cls.relatorio_globex = RelatorioTratamentoConfig.all_objects.create(empresa=cls.globex)
        cls.pedido_acme = PedidoAjudaGc.all_objects.create(
            origem=PedidoAjudaGc.ORIGEM_AUDITORIA, empresa=cls.acme
        )
        cls.pedido_globex = PedidoAjudaGc.all_objects.create(
            origem=PedidoAjudaGc.ORIGEM_AUDITORIA, empresa=cls.globex
        )
        cls.etapa_acme = EtapaErroAjudaGc.all_objects.create(
            contexto=EtapaErroAjudaGc.CONTEXTO_AUDITORIA, nome='Etapa Acme', empresa=cls.acme
        )
        cls.etapa_globex = EtapaErroAjudaGc.all_objects.create(
            contexto=EtapaErroAjudaGc.CONTEXTO_AUDITORIA, nome='Etapa Globex', empresa=cls.globex
        )
        cls.config_acme = AnteciparInstalacaoConfig.all_objects.create(empresa=cls.acme)
        cls.config_globex = AnteciparInstalacaoConfig.all_objects.create(empresa=cls.globex)
        cls.solicitacao_acme = AnteciparInstalacaoSolicitacao.all_objects.create(
            venda=cls.venda_acme, descricao_solicitacao='Antecipar Acme', empresa=cls.acme
        )
        cls.solicitacao_globex = AnteciparInstalacaoSolicitacao.all_objects.create(
            venda=cls.venda_globex, descricao_solicitacao='Antecipar Globex', empresa=cls.globex
        )

        cls.pares = (
            (AuditoriaLigacao, cls.ligacao_acme, cls.ligacao_globex),
            (AuditoriaSemSlotGC, cls.sem_slot_acme, cls.sem_slot_globex),
            (DemandaInclusaoViabilidade, cls.demanda_acme, cls.demanda_globex),
            (SessaoTratamento, cls.sessao_acme, cls.sessao_globex),
            (RelatorioTratamentoConfig, cls.relatorio_acme, cls.relatorio_globex),
            (PedidoAjudaGc, cls.pedido_acme, cls.pedido_globex),
            (EtapaErroAjudaGc, cls.etapa_acme, cls.etapa_globex),
            (AnteciparInstalacaoConfig, cls.config_acme, cls.config_globex),
            (AnteciparInstalacaoSolicitacao, cls.solicitacao_acme, cls.solicitacao_globex),
        )

    def test_modelos_auditoria_sao_tenant_aware_com_empresa_obrigatoria(self):
        for modelo in self.MODELOS_AUDITORIA:
            with self.subTest(modelo=modelo.__name__):
                self.assertTrue(issubclass(modelo, TenantAwareModel))
                self.assertFalse(modelo._meta.get_field('empresa').null)

    def test_cada_empresa_so_enxerga_os_proprios_registros(self):
        for modelo, da_acme, da_globex in self.pares:
            with self.subTest(modelo=modelo.__name__):
                with tenant_context(self.acme):
                    self.assertTrue(modelo.objects.filter(pk=da_acme.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_globex.pk).exists())
                    # Só os da Acme (pode haver seeds da própria empresa em alguns modelos).
                    self.assertFalse(
                        modelo.objects.exclude(empresa=self.acme).exists()
                    )
                    self.assertEqual(
                        list(modelo.objects.filter(pk__in=[da_acme.pk, da_globex.pk])),
                        [da_acme],
                    )
                with tenant_context(self.globex):
                    self.assertTrue(modelo.objects.filter(pk=da_globex.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_acme.pk).exists())
                    self.assertEqual(
                        list(modelo.objects.filter(pk__in=[da_acme.pk, da_globex.pk])),
                        [da_globex],
                    )
                with escopo_global():
                    self.assertEqual(
                        modelo.objects.filter(pk__in=[da_acme.pk, da_globex.pk]).count(), 2
                    )
                # Sem contexto: só a Matriz — os pares Acme/Globex somem.
                self.assertFalse(modelo.objects.filter(pk__in=[da_acme.pk, da_globex.pk]).exists())

    def test_registro_novo_recebe_a_empresa_do_contexto(self):
        agora = timezone.now()
        with tenant_context(self.globex):
            ligacao = AuditoriaLigacao.objects.create(
                venda=self.venda_globex, provider_call_id='call-globex-nova'
            )
            demanda = DemandaInclusaoViabilidade.objects.create(protocolo='PROT-GLOBEX-2')
            sessao = SessaoTratamento.objects.create(
                venda=self.venda_globex,
                modulo=SessaoTratamento.MODULO_ESTEIRA,
                iniciado_em=agora,
                ultimo_ping=agora,
            )
            pedido = PedidoAjudaGc.objects.create(origem=PedidoAjudaGc.ORIGEM_ESTEIRA)
            etapa = EtapaErroAjudaGc.objects.create(
                contexto=EtapaErroAjudaGc.CONTEXTO_ESTEIRA, nome='Nova etapa Globex'
            )
            solicitacao = AnteciparInstalacaoSolicitacao.objects.create(
                venda=self.venda_globex, descricao_solicitacao='Nova solicitação'
            )
            sem_slot = AuditoriaSemSlotGC.objects.create(
                venda=self.venda_globex,
                data_desejada_cliente=date(2026, 12, 2),
                turno_desejado_cliente='MANHA',
            )
        for registro in (ligacao, demanda, sessao, pedido, etapa, solicitacao, sem_slot):
            with self.subTest(modelo=type(registro).__name__):
                self.assertEqual(registro.empresa, self.globex)
        with tenant_context(self.acme):
            self.assertFalse(AuditoriaLigacao.objects.filter(pk=ligacao.pk).exists())
            self.assertFalse(DemandaInclusaoViabilidade.objects.filter(pk=demanda.pk).exists())

    def test_referencia_de_venda_nao_cruza_empresas(self):
        with tenant_context(self.acme):
            with self.assertRaises(ReferenciaDeOutraEmpresa):
                AuditoriaLigacao.objects.create(
                    venda=self.venda_globex, provider_call_id='call-cruzada'
                )
            with self.assertRaises(ReferenciaDeOutraEmpresa):
                SessaoTratamento.objects.create(
                    venda=self.venda_globex,
                    modulo=SessaoTratamento.MODULO_AUDITORIA,
                    iniciado_em=timezone.now(),
                    ultimo_ping=timezone.now(),
                )
            with self.assertRaises(ReferenciaDeOutraEmpresa):
                AnteciparInstalacaoSolicitacao.objects.create(
                    venda=self.venda_globex, descricao_solicitacao='Cruzada'
                )

    def test_protocolo_de_inclusao_e_unico_por_empresa(self):
        with tenant_context(self.globex):
            DemandaInclusaoViabilidade.objects.create(protocolo='PROT-ACME')
        with tenant_context(self.acme):
            with self.assertRaises(IntegrityError), transaction.atomic():
                DemandaInclusaoViabilidade.objects.create(protocolo='PROT-ACME')

    def test_config_unica_por_empresa(self):
        with tenant_context(self.acme):
            with self.assertRaises(IntegrityError), transaction.atomic():
                RelatorioTratamentoConfig.objects.create()
            with self.assertRaises(IntegrityError), transaction.atomic():
                AnteciparInstalacaoConfig.objects.create()

    def test_rotas_migradas_exigem_tenant_e_nao_sao_restritas_a_matriz(self):
        for rota in self.ROTAS_MIGRADAS:
            with self.subTest(rota=rota):
                self.assertTrue(exige_tenant(rota))
                self.assertFalse(restrita_a_matriz(rota))

    def test_webhook_auditoria_permanece_publico(self):
        webhook = '/api/crm/auditoria/ligacoes/webhook/'
        self.assertFalse(exige_tenant(webhook))
        self.assertFalse(restrita_a_matriz(webhook))
        resposta = self.client.post(webhook, data={}, content_type='application/json')
        # Middleware deixa passar; a view pode responder 400 por payload incompleto
        # ou 401 por secret — nunca tenant_required / module_unavailable.
        corpo = {}
        if 'application/json' in (resposta.get('Content-Type') or ''):
            corpo = resposta.json()
        self.assertNotIn(corpo.get('code'), ('tenant_required', 'module_unavailable', 'tenant_not_found'))
        self.assertNotEqual(resposta.status_code, 403)

    def test_rotas_migradas_sem_slug_retornam_400(self):
        for rota in self.ROTAS_MIGRADAS:
            with self.subTest(rota=rota):
                resposta = self.client.get(rota, **_bearer(self.usuario_global))
                self.assertEqual(resposta.status_code, 400)
                self.assertEqual(resposta.json()['code'], 'tenant_required')

    def test_rotas_migradas_recusam_usuario_de_outra_empresa(self):
        for rota in self.ROTAS_MIGRADAS:
            with self.subTest(rota=rota):
                resposta = self.client.get(
                    rota, HTTP_X_TENANT_SLUG='globex', **_bearer(self.usuario_acme)
                )
                self.assertEqual(resposta.status_code, 403)


class IsolamentoEsteiraTests(_CenarioDuasEmpresas):
    """Esteira: cada empresa só enxerga configs, eventos, jobs e churn próprios."""

    MODELOS_ESTEIRA = (
        EsteiraVendasConfig,
        VendaEsteiraEvento,
        PendenciaIndevidaRegistro,
        PendenciaIndevidaAnexo,
        GrupoDisparo,
        SyncStatusEsteiraExecucao,
        NioReagendamentoExecucao,
        NioReagendamentoItem,
        ListaAgendamentoVendedorEnviado,
        ListaAgendamentoVendedorSessao,
        ChurnConsultaDebitoLote,
        ChurnConsultaDebitoNio,
    )

    ROTAS_MIGRADAS = (
        '/api/crm/esteira/config/',
        '/api/crm/esteira/sync-status-pap/status/',
        '/api/crm/esteira/nio-reagendamento/status/',
        '/api/crm/esteira/churn-tratamento/',
        '/api/crm/esteira/gestao-aproveitamento/',
        '/api/crm/esteira/exportar-agendamentos/',
        '/api/crm/esteira/exportar-agendados-pendentes/',
        '/api/crm/pendencia-indevida/registrar/',
        '/api/crm/pendencia-indevida/relatorio/',
        '/api/crm/grupos-disparo/',
    )

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        agora = timezone.now()

        cls.cliente_acme = Cliente.all_objects.create(
            nome_razao_social='Cliente Acme Est', cpf_cnpj='61111111111', empresa=cls.acme
        )
        cls.cliente_globex = Cliente.all_objects.create(
            nome_razao_social='Cliente Globex Est', cpf_cnpj='62222222222', empresa=cls.globex
        )
        cls.venda_acme = Venda.all_objects.create(cliente=cls.cliente_acme, empresa=cls.acme)
        cls.venda_globex = Venda.all_objects.create(cliente=cls.cliente_globex, empresa=cls.globex)

        cls.config_acme = EsteiraVendasConfig.all_objects.create(empresa=cls.acme)
        cls.config_globex = EsteiraVendasConfig.all_objects.create(empresa=cls.globex)

        cls.evento_acme = VendaEsteiraEvento.all_objects.create(
            venda=cls.venda_acme, tipo_evento='STATUS_ESTEIRA', origem='SISTEMA', empresa=cls.acme
        )
        cls.evento_globex = VendaEsteiraEvento.all_objects.create(
            venda=cls.venda_globex, tipo_evento='STATUS_ESTEIRA', origem='SISTEMA', empresa=cls.globex
        )
        cls.pend_acme = PendenciaIndevidaRegistro.all_objects.create(
            venda=cls.venda_acme, empresa=cls.acme
        )
        cls.pend_globex = PendenciaIndevidaRegistro.all_objects.create(
            venda=cls.venda_globex, empresa=cls.globex
        )
        from django.core.files.base import ContentFile

        cls.anexo_acme = PendenciaIndevidaAnexo.all_objects.create(
            registro=cls.pend_acme,
            nome_original='acme.png',
            arquivo=ContentFile(b'acme', name='acme.png'),
            empresa=cls.acme,
        )
        cls.anexo_globex = PendenciaIndevidaAnexo.all_objects.create(
            registro=cls.pend_globex,
            nome_original='globex.png',
            arquivo=ContentFile(b'globex', name='globex.png'),
            empresa=cls.globex,
        )
        cls.grupo_acme = GrupoDisparo.all_objects.create(
            nome='Grupo Acme', chat_id='120363-acme@g.us', empresa=cls.acme
        )
        cls.grupo_globex = GrupoDisparo.all_objects.create(
            nome='Grupo Globex', chat_id='120363-globex@g.us', empresa=cls.globex
        )
        cls.sync_acme = SyncStatusEsteiraExecucao.all_objects.create(
            modo=SyncStatusEsteiraExecucao.MODO_MANUAL, empresa=cls.acme
        )
        cls.sync_globex = SyncStatusEsteiraExecucao.all_objects.create(
            modo=SyncStatusEsteiraExecucao.MODO_MANUAL, empresa=cls.globex
        )
        cls.nio_acme = NioReagendamentoExecucao.all_objects.create(
            modo=NioReagendamentoExecucao.MODO_UNITARIO, empresa=cls.acme
        )
        cls.nio_globex = NioReagendamentoExecucao.all_objects.create(
            modo=NioReagendamentoExecucao.MODO_UNITARIO, empresa=cls.globex
        )
        cls.item_acme = NioReagendamentoItem.all_objects.create(
            execucao=cls.nio_acme, venda=cls.venda_acme, empresa=cls.acme
        )
        cls.item_globex = NioReagendamentoItem.all_objects.create(
            execucao=cls.nio_globex, venda=cls.venda_globex, empresa=cls.globex
        )
        cls.lista_acme = ListaAgendamentoVendedorEnviado.all_objects.create(
            telefone='21999990001',
            data_referencia=date(2026, 12, 1),
            periodo='MANHA',
            empresa=cls.acme,
        )
        cls.lista_globex = ListaAgendamentoVendedorEnviado.all_objects.create(
            telefone='21999990002',
            data_referencia=date(2026, 12, 1),
            periodo='TARDE',
            empresa=cls.globex,
        )
        cls.sessao_acme = ListaAgendamentoVendedorSessao.all_objects.create(
            envio=cls.lista_acme, telefone='21999990001', empresa=cls.acme
        )
        cls.sessao_globex = ListaAgendamentoVendedorSessao.all_objects.create(
            envio=cls.lista_globex, telefone='21999990002', empresa=cls.globex
        )
        cls.lote_acme = ChurnConsultaDebitoLote.all_objects.create(empresa=cls.acme)
        cls.lote_globex = ChurnConsultaDebitoLote.all_objects.create(empresa=cls.globex)
        cls.debito_acme = ChurnConsultaDebitoNio.all_objects.create(
            cpf='61111111111',
            situacao=ChurnConsultaDebitoNio.ADIMPLENTE,
            consultado_em=agora,
            lote=cls.lote_acme,
            empresa=cls.acme,
        )
        cls.debito_globex = ChurnConsultaDebitoNio.all_objects.create(
            cpf='62222222222',
            situacao=ChurnConsultaDebitoNio.INADIMPLENTE,
            consultado_em=agora,
            lote=cls.lote_globex,
            empresa=cls.globex,
        )

        cls.pares = (
            (EsteiraVendasConfig, cls.config_acme, cls.config_globex),
            (VendaEsteiraEvento, cls.evento_acme, cls.evento_globex),
            (PendenciaIndevidaRegistro, cls.pend_acme, cls.pend_globex),
            (PendenciaIndevidaAnexo, cls.anexo_acme, cls.anexo_globex),
            (GrupoDisparo, cls.grupo_acme, cls.grupo_globex),
            (SyncStatusEsteiraExecucao, cls.sync_acme, cls.sync_globex),
            (NioReagendamentoExecucao, cls.nio_acme, cls.nio_globex),
            (NioReagendamentoItem, cls.item_acme, cls.item_globex),
            (ListaAgendamentoVendedorEnviado, cls.lista_acme, cls.lista_globex),
            (ListaAgendamentoVendedorSessao, cls.sessao_acme, cls.sessao_globex),
            (ChurnConsultaDebitoLote, cls.lote_acme, cls.lote_globex),
            (ChurnConsultaDebitoNio, cls.debito_acme, cls.debito_globex),
        )

    def test_modelos_esteira_sao_tenant_aware_com_empresa_obrigatoria(self):
        for modelo in self.MODELOS_ESTEIRA:
            with self.subTest(modelo=modelo.__name__):
                self.assertTrue(issubclass(modelo, TenantAwareModel))
                self.assertFalse(modelo._meta.get_field('empresa').null)

    def test_cada_empresa_so_enxerga_os_proprios_registros(self):
        for modelo, da_acme, da_globex in self.pares:
            with self.subTest(modelo=modelo.__name__):
                with tenant_context(self.acme):
                    self.assertTrue(modelo.objects.filter(pk=da_acme.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_globex.pk).exists())
                    self.assertEqual(
                        list(modelo.objects.filter(pk__in=[da_acme.pk, da_globex.pk])),
                        [da_acme],
                    )
                with tenant_context(self.globex):
                    self.assertTrue(modelo.objects.filter(pk=da_globex.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_acme.pk).exists())
                with escopo_global():
                    self.assertEqual(
                        modelo.objects.filter(pk__in=[da_acme.pk, da_globex.pk]).count(), 2
                    )

    def test_registro_novo_recebe_a_empresa_do_contexto(self):
        with tenant_context(self.globex):
            evento = VendaEsteiraEvento.objects.create(
                venda=self.venda_globex, tipo_evento='AGENDAMENTO', origem='MANUAL'
            )
            sync = SyncStatusEsteiraExecucao.objects.create(
                modo=SyncStatusEsteiraExecucao.MODO_MANUAL
            )
            debito = ChurnConsultaDebitoNio.objects.create(
                cpf='63333333333',
                situacao=ChurnConsultaDebitoNio.ADIMPLENTE,
                consultado_em=timezone.now(),
            )
            lista = ListaAgendamentoVendedorEnviado.objects.create(
                telefone='21977776666',
                data_referencia=date(2026, 12, 2),
                periodo='MANHA',
            )
        for registro in (evento, sync, debito, lista):
            with self.subTest(modelo=type(registro).__name__):
                self.assertEqual(registro.empresa, self.globex)
        with tenant_context(self.acme):
            self.assertFalse(VendaEsteiraEvento.objects.filter(pk=evento.pk).exists())
            self.assertFalse(ChurnConsultaDebitoNio.objects.filter(pk=debito.pk).exists())

    def test_referencia_de_venda_nao_cruza_empresas(self):
        with tenant_context(self.acme):
            with self.assertRaises(ReferenciaDeOutraEmpresa):
                VendaEsteiraEvento.objects.create(
                    venda=self.venda_globex, tipo_evento='STATUS_ESTEIRA', origem='SISTEMA'
                )
            with self.assertRaises(ReferenciaDeOutraEmpresa):
                NioReagendamentoItem.objects.create(
                    execucao=self.nio_acme, venda=self.venda_globex
                )

    def test_config_unica_por_empresa(self):
        with tenant_context(self.acme):
            with self.assertRaises(IntegrityError), transaction.atomic():
                EsteiraVendasConfig.objects.create()

    def test_grupo_disparo_chat_id_unico_por_empresa(self):
        with tenant_context(self.globex):
            GrupoDisparo.objects.create(nome='Mesmo chat', chat_id='120363-acme@g.us')
        with tenant_context(self.acme):
            with self.assertRaises(IntegrityError), transaction.atomic():
                GrupoDisparo.objects.create(nome='Dup', chat_id='120363-acme@g.us')

    def test_cpf_debito_unico_por_empresa(self):
        with tenant_context(self.globex):
            ChurnConsultaDebitoNio.objects.create(
                cpf='61111111111',
                situacao=ChurnConsultaDebitoNio.ADIMPLENTE,
                consultado_em=timezone.now(),
            )
        with tenant_context(self.acme):
            with self.assertRaises(IntegrityError), transaction.atomic():
                ChurnConsultaDebitoNio.objects.create(
                    cpf='61111111111',
                    situacao=ChurnConsultaDebitoNio.ADIMPLENTE,
                    consultado_em=timezone.now(),
                )

    def test_rotas_migradas_exigem_tenant_e_nao_sao_restritas_a_matriz(self):
        for rota in self.ROTAS_MIGRADAS:
            with self.subTest(rota=rota):
                self.assertTrue(exige_tenant(rota))
                self.assertFalse(restrita_a_matriz(rota))

    def test_rotas_migradas_sem_slug_retornam_400(self):
        for rota in self.ROTAS_MIGRADAS:
            with self.subTest(rota=rota):
                resposta = self.client.get(rota, **_bearer(self.usuario_global))
                self.assertEqual(resposta.status_code, 400)
                self.assertEqual(resposta.json()['code'], 'tenant_required')

    def test_rotas_migradas_recusam_usuario_de_outra_empresa(self):
        for rota in self.ROTAS_MIGRADAS:
            with self.subTest(rota=rota):
                resposta = self.client.get(
                    rota, HTTP_X_TENANT_SLUG='globex', **_bearer(self.usuario_acme)
                )
                self.assertEqual(resposta.status_code, 403)


class IsolamentoFunilTests(_CenarioDuasEmpresas):
    """Funil / mailing / histórico PAP: isolamento por empresa."""

    MODELOS_FUNIL = (
        FunilVendaWppTentativa,
        FunilVendaWppEvento,
        HistoricoPapPedido,
        HistoricoPapBusca,
        FunilTemplateEnvio,
        MailingLote,
        MailingContato,
        MailingEnvio,
        FunilTratamento,
        ConfigDisparoFunil,
        FunilDisparoLote,
        RepescagemBioImportacao,
        RepescagemBioRegistro,
        RepescagemBioPedidoPap,
        AssertivaNomeCache,
    )

    ROTAS_MIGRADAS = (
        '/api/crm/funil-venda-wpp/tentativas/',
        '/api/crm/funil-venda-wpp/historico-pap/pedidos/',
        '/api/crm/funil-venda-wpp/historico-pap/exportar/',
        '/api/crm/funil-templates/config-disparo/',
        '/api/crm/funil-templates/disparo-massa/',
        '/api/crm/funil-tratar/',
        '/api/crm/mailings/',
        '/api/crm/mailings/funil/',
        '/api/crm/repescagem-bio/',
    )

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.tent_acme = FunilVendaWppTentativa.all_objects.create(
            telefone='5511999990001', empresa=cls.acme
        )
        cls.tent_globex = FunilVendaWppTentativa.all_objects.create(
            telefone='5511999990002', empresa=cls.globex
        )
        cls.ev_acme = FunilVendaWppEvento.all_objects.create(
            tentativa=cls.tent_acme, etapa_codigo='cep', empresa=cls.acme
        )
        cls.ev_globex = FunilVendaWppEvento.all_objects.create(
            tentativa=cls.tent_globex, etapa_codigo='cep', empresa=cls.globex
        )
        cls.ped_acme = HistoricoPapPedido.all_objects.create(
            numero_pedido='PAP-ACME-1', empresa=cls.acme
        )
        cls.ped_globex = HistoricoPapPedido.all_objects.create(
            numero_pedido='PAP-GLOBEX-1', empresa=cls.globex
        )
        cls.busca_acme = HistoricoPapBusca.all_objects.create(
            data_inicio=date(2026, 11, 1), data_fim=date(2026, 11, 30), empresa=cls.acme
        )
        cls.busca_globex = HistoricoPapBusca.all_objects.create(
            data_inicio=date(2026, 11, 1), data_fim=date(2026, 11, 30), empresa=cls.globex
        )
        cls.tpl_acme = FunilTemplateEnvio.all_objects.create(
            aba=FunilTemplateEnvio.ABA_INTERESSE,
            ref_id='1',
            template_nome='tpl_acme',
            empresa=cls.acme,
        )
        cls.tpl_globex = FunilTemplateEnvio.all_objects.create(
            aba=FunilTemplateEnvio.ABA_INTERESSE,
            ref_id='2',
            template_nome='tpl_globex',
            empresa=cls.globex,
        )
        cls.lote_acme = MailingLote.all_objects.create(
            nome='Lote Acme', tipo_layout=MailingLote.LAYOUT_OPTIC, empresa=cls.acme
        )
        cls.lote_globex = MailingLote.all_objects.create(
            nome='Lote Globex', tipo_layout=MailingLote.LAYOUT_OPTIC, empresa=cls.globex
        )
        cls.ct_acme = MailingContato.all_objects.create(
            lote=cls.lote_acme, telefone_e164='551188880001', empresa=cls.acme
        )
        cls.ct_globex = MailingContato.all_objects.create(
            lote=cls.lote_globex, telefone_e164='551188880002', empresa=cls.globex
        )
        cls.env_acme = MailingEnvio.all_objects.create(
            contato=cls.ct_acme, template_nome='m_acme', empresa=cls.acme
        )
        cls.env_globex = MailingEnvio.all_objects.create(
            contato=cls.ct_globex, template_nome='m_globex', empresa=cls.globex
        )
        cls.trat_acme = FunilTratamento.all_objects.create(
            aba=FunilTratamento.ABA_INTERESSE, ref_id='r1', empresa=cls.acme
        )
        cls.trat_globex = FunilTratamento.all_objects.create(
            aba=FunilTratamento.ABA_INTERESSE, ref_id='r1', empresa=cls.globex
        )
        cls.cfg_acme = ConfigDisparoFunil.all_objects.create(
            aba=FunilTemplateEnvio.ABA_INTERESSE, empresa=cls.acme
        )
        cls.cfg_globex = ConfigDisparoFunil.all_objects.create(
            aba=FunilTemplateEnvio.ABA_INTERESSE, empresa=cls.globex
        )
        cls.disp_acme = FunilDisparoLote.all_objects.create(
            aba=FunilTemplateEnvio.ABA_INTERESSE, empresa=cls.acme
        )
        cls.disp_globex = FunilDisparoLote.all_objects.create(
            aba=FunilTemplateEnvio.ABA_INTERESSE, empresa=cls.globex
        )
        cls.bio_imp_acme = RepescagemBioImportacao.all_objects.create(
            data_inicial=date(2026, 1, 1),
            data_final=date(2026, 6, 1),
            empresa=cls.acme,
        )
        cls.bio_imp_globex = RepescagemBioImportacao.all_objects.create(
            data_inicial=date(2026, 1, 1),
            data_final=date(2026, 6, 1),
            empresa=cls.globex,
        )
        cls.bio_reg_acme = RepescagemBioRegistro.all_objects.create(
            protocolo='P-ACME',
            data_envio=timezone.now(),
            cpf='61111111111',
            importacao=cls.bio_imp_acme,
            empresa=cls.acme,
        )
        cls.bio_reg_globex = RepescagemBioRegistro.all_objects.create(
            protocolo='P-GLOBEX',
            data_envio=timezone.now(),
            cpf='62222222222',
            importacao=cls.bio_imp_globex,
            empresa=cls.globex,
        )
        cls.bio_ped_acme = RepescagemBioPedidoPap.all_objects.create(
            cpf='61111111111', empresa=cls.acme
        )
        cls.bio_ped_globex = RepescagemBioPedidoPap.all_objects.create(
            cpf='62222222222', empresa=cls.globex
        )
        cls.assertiva_acme = AssertivaNomeCache.all_objects.create(
            cpf='61111111111', nome='Acme Nome', empresa=cls.acme
        )
        cls.assertiva_globex = AssertivaNomeCache.all_objects.create(
            cpf='62222222222', nome='Globex Nome', empresa=cls.globex
        )
        cls.pares = (
            (FunilVendaWppTentativa, cls.tent_acme, cls.tent_globex),
            (FunilVendaWppEvento, cls.ev_acme, cls.ev_globex),
            (HistoricoPapPedido, cls.ped_acme, cls.ped_globex),
            (HistoricoPapBusca, cls.busca_acme, cls.busca_globex),
            (FunilTemplateEnvio, cls.tpl_acme, cls.tpl_globex),
            (MailingLote, cls.lote_acme, cls.lote_globex),
            (MailingContato, cls.ct_acme, cls.ct_globex),
            (MailingEnvio, cls.env_acme, cls.env_globex),
            (FunilTratamento, cls.trat_acme, cls.trat_globex),
            (ConfigDisparoFunil, cls.cfg_acme, cls.cfg_globex),
            (FunilDisparoLote, cls.disp_acme, cls.disp_globex),
            (RepescagemBioImportacao, cls.bio_imp_acme, cls.bio_imp_globex),
            (RepescagemBioRegistro, cls.bio_reg_acme, cls.bio_reg_globex),
            (RepescagemBioPedidoPap, cls.bio_ped_acme, cls.bio_ped_globex),
            (AssertivaNomeCache, cls.assertiva_acme, cls.assertiva_globex),
        )

    def test_modelos_funil_sao_tenant_aware_com_empresa_obrigatoria(self):
        for modelo in self.MODELOS_FUNIL:
            with self.subTest(modelo=modelo.__name__):
                self.assertTrue(issubclass(modelo, TenantAwareModel))
                self.assertFalse(modelo._meta.get_field('empresa').null)

    def test_cada_empresa_so_enxerga_os_proprios_registros(self):
        for modelo, da_acme, da_globex in self.pares:
            with self.subTest(modelo=modelo.__name__):
                with tenant_context(self.acme):
                    self.assertTrue(modelo.objects.filter(pk=da_acme.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_globex.pk).exists())
                with tenant_context(self.globex):
                    self.assertTrue(modelo.objects.filter(pk=da_globex.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_acme.pk).exists())

    def test_pedido_pap_unico_por_empresa(self):
        with tenant_context(self.globex):
            HistoricoPapPedido.objects.create(numero_pedido='PAP-ACME-1')
        with tenant_context(self.acme):
            with self.assertRaises(IntegrityError), transaction.atomic():
                HistoricoPapPedido.objects.create(numero_pedido='PAP-ACME-1')

    def test_rotas_migradas_exigem_tenant(self):
        for rota in self.ROTAS_MIGRADAS:
            with self.subTest(rota=rota):
                self.assertTrue(exige_tenant(rota))
                self.assertFalse(restrita_a_matriz(rota))

    def test_rotas_migradas_sem_slug_retornam_400(self):
        for rota in self.ROTAS_MIGRADAS:
            with self.subTest(rota=rota):
                resposta = self.client.get(rota, **_bearer(self.usuario_global))
                self.assertEqual(resposta.status_code, 400)
                self.assertEqual(resposta.json()['code'], 'tenant_required')


class IsolamentoComissaoTests(_CenarioDuasEmpresas):
    """Comissão: regras, faixas, config e fechamento por empresa."""

    MODELOS = (
        RegraComissao,
        RegraComissaoFaixa,
        ComissaoOperadora,
        ConfigComissaoVendedor,
        PagamentoComissao,
        PagamentoComissaoItem,
    )

    ROTAS = (
        '/api/crm/regras-comissao/',
        '/api/crm/regras-comissao-faixa/',
        '/api/crm/comissao-matriz/',
        '/api/crm/config-comissao-vendedor/',
        '/api/crm/comissionamento/',
        '/api/crm/fechar-pagamento/',
        '/api/crm/reabrir-pagamento/',
    )

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        op_acme = Operadora.all_objects.create(nome='Op Acme C', empresa=cls.acme)
        op_globex = Operadora.all_objects.create(nome='Op Globex C', empresa=cls.globex)
        cls.plano_acme = Plano.all_objects.create(
            nome='Plano Acme C', valor=100, operadora=op_acme, empresa=cls.acme
        )
        cls.plano_globex = Plano.all_objects.create(
            nome='Plano Globex C', valor=100, operadora=op_globex, empresa=cls.globex
        )
        usuario_globex = Usuario.objects.get(empresa=cls.globex)
        cls.regra_acme = RegraComissao.all_objects.create(
            consultor=cls.usuario_acme,
            plano=cls.plano_acme,
            tipo_venda='PAP',
            tipo_cliente='CPF',
            valor_base=50,
            valor_acelerado=60,
            empresa=cls.acme,
        )
        cls.regra_globex = RegraComissao.all_objects.create(
            consultor=usuario_globex,
            plano=cls.plano_globex,
            tipo_venda='PAP',
            tipo_cliente='CPF',
            valor_base=50,
            valor_acelerado=60,
            empresa=cls.globex,
        )
        cls.faixa_acme = RegraComissaoFaixa.all_objects.create(
            perfil='Vendedor', faixa_nome='F1', empresa=cls.acme
        )
        cls.faixa_globex = RegraComissaoFaixa.all_objects.create(
            perfil='Vendedor', faixa_nome='F1', empresa=cls.globex
        )
        cls.op_acme = ComissaoOperadora.all_objects.create(
            plano=cls.plano_acme, valor_base=10, empresa=cls.acme
        )
        cls.op_globex = ComissaoOperadora.all_objects.create(
            plano=cls.plano_globex, valor_base=20, empresa=cls.globex
        )
        cls.cfg_acme = ConfigComissaoVendedor.all_objects.create(
            usuario=cls.usuario_acme, empresa=cls.acme
        )
        cls.cfg_globex = ConfigComissaoVendedor.all_objects.create(
            usuario=usuario_globex, empresa=cls.globex
        )
        cls.pag_acme = PagamentoComissao.all_objects.create(
            referencia_ano=2026,
            referencia_mes=1,
            total_pago_consultores=100,
            empresa=cls.acme,
        )
        cls.pag_globex = PagamentoComissao.all_objects.create(
            referencia_ano=2026,
            referencia_mes=1,
            total_pago_consultores=200,
            empresa=cls.globex,
        )
        cls.item_acme = PagamentoComissaoItem.all_objects.create(
            pagamento=cls.pag_acme,
            vendedor=cls.usuario_acme,
            valor_pago=100,
            empresa=cls.acme,
        )
        cls.item_globex = PagamentoComissaoItem.all_objects.create(
            pagamento=cls.pag_globex,
            vendedor=usuario_globex,
            valor_pago=200,
            empresa=cls.globex,
        )
        cls.pares = (
            (RegraComissao, cls.regra_acme, cls.regra_globex),
            (RegraComissaoFaixa, cls.faixa_acme, cls.faixa_globex),
            (ComissaoOperadora, cls.op_acme, cls.op_globex),
            (ConfigComissaoVendedor, cls.cfg_acme, cls.cfg_globex),
            (PagamentoComissao, cls.pag_acme, cls.pag_globex),
            (PagamentoComissaoItem, cls.item_acme, cls.item_globex),
        )

    def test_modelos_comissao_sao_tenant_aware(self):
        for modelo in self.MODELOS:
            with self.subTest(modelo=modelo.__name__):
                self.assertTrue(issubclass(modelo, TenantAwareModel))
                self.assertFalse(modelo._meta.get_field('empresa').null)

    def test_cada_empresa_so_enxerga_os_proprios_registros(self):
        for modelo, da_acme, da_globex in self.pares:
            with self.subTest(modelo=modelo.__name__):
                with tenant_context(self.acme):
                    self.assertTrue(modelo.objects.filter(pk=da_acme.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_globex.pk).exists())
                with tenant_context(self.globex):
                    self.assertTrue(modelo.objects.filter(pk=da_globex.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_acme.pk).exists())

    def test_rotas_migradas_exigem_tenant(self):
        for rota in self.ROTAS:
            with self.subTest(rota=rota):
                self.assertTrue(exige_tenant(rota))
                self.assertFalse(restrita_a_matriz(rota))

    def test_rotas_sem_slug_retornam_400(self):
        for rota in self.ROTAS:
            with self.subTest(rota=rota):
                resposta = self.client.get(rota, **_bearer(self.usuario_global))
                self.assertEqual(resposta.status_code, 400)
                self.assertEqual(resposta.json()['code'], 'tenant_required')


class IsolamentoDeUsuariosTests(_CenarioDuasEmpresas):
    """A gestão de usuários (/api/usuarios/ e Gestão de Acessos) só alcança a própria empresa."""

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.usuario_globex = Usuario.objects.get(empresa=cls.globex)
        cls.colega_acme = Usuario.objects.create_user(
            username='colega.acme', password='x', empresa=cls.acme
        )

    def _usernames(self, resposta):
        self.assertEqual(resposta.status_code, 200, resposta.content)
        corpo = resposta.json()
        itens = corpo['results'] if isinstance(corpo, dict) else corpo
        return {item['username'] for item in itens}

    def test_usuario_de_empresa_lista_so_os_colegas(self):
        # 'root' é superusuário vinculado à Acme: conta da plataforma, fora da lista.
        for usuario in (self.usuario_acme, self.colega_acme):
            with self.subTest(usuario=usuario.username):
                usernames = self._usernames(self.client.get('/api/usuarios/', **_bearer(usuario)))
                self.assertEqual(usernames, {'gestor.acme', 'colega.acme'})

    def test_diretoria_com_slug_lista_so_a_empresa_do_slug(self):
        usernames = self._usernames(
            self.client.get('/api/usuarios/', HTTP_X_TENANT_SLUG='globex', **_bearer(self.usuario_global))
        )
        self.assertEqual(usernames, {'gestor.globex'})

    def test_diretoria_sem_slug_lista_todos(self):
        usernames = self._usernames(self.client.get('/api/usuarios/', **_bearer(self.usuario_global)))
        self.assertLessEqual(
            {'gestor.acme', 'colega.acme', 'root', 'gestor.globex', 'diretoria'}, usernames
        )

    def test_listas_auxiliares_tambem_sao_restritas(self):
        for rota in ('/api/usuarios/lideres/', '/api/usuarios/ativos-para-select/'):
            with self.subTest(rota=rota):
                usernames = self._usernames(self.client.get(rota, **_bearer(self.usuario_acme)))
                self.assertEqual(usernames, {'gestor.acme', 'colega.acme', 'root'})

    def test_usuario_de_outra_empresa_nao_pode_ser_lido_editado_nem_excluido(self):
        rota = f'/api/usuarios/{self.usuario_globex.pk}/'
        auth = _bearer(self.usuario_acme)
        self.assertEqual(self.client.get(rota, **auth).status_code, 404)
        resposta = self.client.patch(
            rota, {'first_name': 'Invadido'}, content_type='application/json', **auth
        )
        self.assertEqual(resposta.status_code, 404)
        self.assertEqual(self.client.put(rota + 'reativar/', **auth).status_code, 404)
        self.assertEqual(self.client.delete(rota, **auth).status_code, 404)
        self.usuario_globex.refresh_from_db()
        self.assertEqual(self.usuario_globex.first_name, 'Gestor')
        self.assertTrue(self.usuario_globex.is_active)

    def test_usuario_global_nao_e_alcancado_de_dentro_de_uma_empresa(self):
        rota = f'/api/usuarios/{self.usuario_global.pk}/'
        self.assertEqual(self.client.get(rota, **_bearer(self.usuario_acme)).status_code, 404)

    def test_colega_da_mesma_empresa_pode_ser_editado(self):
        resposta = self.client.patch(
            f'/api/usuarios/{self.colega_acme.pk}/',
            {'first_name': 'Editado'},
            content_type='application/json',
            **_bearer(self.usuario_acme),
        )
        self.assertEqual(resposta.status_code, 200, resposta.content)
        self.colega_acme.refresh_from_db()
        self.assertEqual(self.colega_acme.first_name, 'Editado')

    def test_lider_precisa_ser_da_mesma_empresa(self):
        def criar(username, supervisor):
            return self.client.post(
                '/api/usuarios/',
                {'username': username, 'password': 'S3nha-Forte-123', 'supervisor': supervisor.pk},
                content_type='application/json',
                **_bearer(self.usuario_acme),
            )

        resposta = criar('novo1', self.usuario_globex)
        self.assertEqual(resposta.status_code, 400)
        self.assertIn('supervisor', resposta.json())
        self.assertEqual(criar('novo2', self.usuario_global).status_code, 400)
        self.assertEqual(criar('novo3', self.colega_acme).status_code, 201)

    def test_so_a_diretoria_concede_acesso_de_equipe(self):
        dados = {'username': 'novo', 'password': 'S3nha-Forte-123', 'is_staff': True}
        resposta = self.client.post(
            '/api/usuarios/', dados, content_type='application/json', **_bearer(self.usuario_acme)
        )
        self.assertEqual(resposta.status_code, 400)
        self.assertIn('is_staff', resposta.json())

        resposta = self.client.patch(
            f'/api/usuarios/{self.colega_acme.pk}/',
            {'is_staff': True},
            content_type='application/json',
            **_bearer(self.usuario_acme),
        )
        self.assertEqual(resposta.status_code, 400)

        resposta = self.client.post(
            '/api/usuarios/',
            dados,
            content_type='application/json',
            HTTP_X_TENANT_SLUG='acme',
            **_bearer(self.usuario_global),
        )
        self.assertEqual(resposta.status_code, 201, resposta.content)
        self.assertTrue(Usuario.objects.get(username='novo').is_staff)

    def test_gestao_de_acessos_e_restrita_a_empresa(self):
        Usuario.objects.filter(pk=self.usuario_acme.pk).update(pode_gestao_acessos=True)
        auth = _bearer(self.usuario_acme)
        # O gestor (administra a empresa) e o superusuário ficam fora da ferramenta delegada.
        usernames = self._usernames(self.client.get('/api/gestao-acessos/usuarios/', **auth))
        self.assertEqual(usernames, {'colega.acme'})
        usernames = self._usernames(self.client.get('/api/gestao-acessos/usuarios/lideres/', **auth))
        self.assertEqual(usernames, {'colega.acme', 'root'})
        rota = f'/api/gestao-acessos/usuarios/{self.usuario_globex.pk}/'
        self.assertEqual(self.client.get(rota, **auth).status_code, 404)


class EmpresaDoUsuarioNovoTests(_CenarioDuasEmpresas):
    """Usuário criado no contexto de uma empresa pertence a ela."""

    def test_modelo_forca_a_empresa_do_contexto(self):
        with tenant_context(self.acme):
            sem_empresa = Usuario.objects.create_user(username='novo1', password='x')
            de_outra = Usuario.objects.create_user(username='novo2', password='x', empresa=self.globex)
            instanciado = Usuario(username='novo3')
            instanciado.set_password('x')
            instanciado.save()
        for usuario in (sem_empresa, de_outra, instanciado):
            usuario.refresh_from_db()
            self.assertEqual(usuario.empresa, self.acme)

    def test_sem_contexto_o_modelo_respeita_o_valor_informado(self):
        self.assertIsNone(Usuario.objects.create_user(username='novo1', password='x').empresa)
        self.assertEqual(
            Usuario.objects.create_user(username='novo2', password='x', empresa=self.globex).empresa,
            self.globex,
        )

    def test_edicao_nao_troca_a_empresa(self):
        with tenant_context(self.globex):
            self.usuario_acme.first_name = 'Editado'
            self.usuario_acme.save()
            self.usuario_global.first_name = 'Editado'
            self.usuario_global.save()
        self.usuario_acme.refresh_from_db()
        self.usuario_global.refresh_from_db()
        self.assertEqual(self.usuario_acme.empresa, self.acme)
        self.assertIsNone(self.usuario_global.empresa)

    def test_onboarding_dentro_de_outra_empresa_vincula_o_gestor_a_empresa_nova(self):
        with tenant_context(self.acme):
            nova = Empresa.objects.create(nome='Initech', slug='initech')
            self.assertEqual(get_current_tenant(), self.acme)
        self.assertEqual(Usuario.objects.get(username='gestor.initech').empresa, nova)

    # --- API real de usuários (/api/usuarios/) ---

    def _criar_pela_api(self, autor, username, **extra):
        return self.client.post(
            '/api/usuarios/',
            {'username': username, 'password': 'S3nha-Forte-123', 'first_name': 'Novo'},
            content_type='application/json',
            **_bearer(autor),
            **extra,
        )

    def test_api_usuario_de_empresa_sem_slug_cria_na_propria_empresa(self):
        resposta = self._criar_pela_api(self.usuario_acme, 'novo')
        self.assertEqual(resposta.status_code, 201, resposta.content)
        self.assertEqual(Usuario.objects.get(username='novo').empresa, self.acme)

    def test_api_usuario_de_empresa_com_o_proprio_slug(self):
        resposta = self._criar_pela_api(self.usuario_acme, 'novo', HTTP_X_TENANT_SLUG='acme')
        self.assertEqual(resposta.status_code, 201, resposta.content)
        self.assertEqual(Usuario.objects.get(username='novo').empresa, self.acme)

    def test_api_usuario_de_empresa_nao_cria_em_outra_empresa(self):
        resposta = self._criar_pela_api(self.usuario_acme, 'novo', HTTP_X_TENANT_SLUG='globex')
        self.assertEqual(resposta.status_code, 403)
        self.assertFalse(Usuario.objects.filter(username='novo').exists())

    def test_api_usuario_global_com_slug_cria_na_empresa_do_slug(self):
        resposta = self._criar_pela_api(self.usuario_global, 'novo', HTTP_X_TENANT_SLUG='globex')
        self.assertEqual(resposta.status_code, 201, resposta.content)
        self.assertEqual(Usuario.objects.get(username='novo').empresa, self.globex)

    def test_api_so_usuario_global_sem_slug_cria_usuario_global(self):
        resposta = self._criar_pela_api(self.usuario_global, 'novo')
        self.assertEqual(resposta.status_code, 201, resposta.content)
        self.assertIsNone(Usuario.objects.get(username='novo').empresa)

    def test_api_campo_empresa_no_corpo_e_ignorado(self):
        resposta = self.client.post(
            '/api/usuarios/',
            {'username': 'novo', 'password': 'S3nha-Forte-123', 'empresa': self.globex.pk},
            content_type='application/json',
            **_bearer(self.usuario_acme),
        )
        self.assertEqual(resposta.status_code, 201, resposta.content)
        self.assertEqual(Usuario.objects.get(username='novo').empresa, self.acme)

    def test_rotas_de_cadastro_e_gestao_de_usuarios_de_terceiros_nao_existem_mais(self):
        """/api/users/ (cadastro aberto e gestão global de usuários) foi removida."""
        dados = {'username': 'intruso', 'password': 'S3nha-Forte-123', 'email': 'intruso@example.com'}
        for autor in (None, self.usuario_acme, self.superusuario_acme):
            extra = _bearer(autor) if autor else {}
            for rota in ('/api/users/', '/api/users/me/', f'/api/users/{self.usuario_acme.pk}/'):
                with self.subTest(rota=rota, autor=getattr(autor, 'username', None)):
                    sem_slug = self.client.post(rota, dados, content_type='application/json', **extra)
                    self.assertEqual(sem_slug.status_code, 400)
                    self.assertEqual(sem_slug.json()['code'], 'tenant_required')
                    for metodo in (self.client.get, self.client.post):
                        resposta = metodo(rota, HTTP_X_TENANT_SLUG='acme', **extra)
                        self.assertEqual(resposta.status_code, 404)
        self.assertFalse(Usuario.objects.filter(username='intruso').exists())


class RecursosDaPlataformaTests(_CenarioDuasEmpresas):
    """Perfis e grupos não têm empresa: só a plataforma os administra. Contas PAP são por empresa."""

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.matriz = ativar_empresa_matriz()
        cls.grupo_diretoria = Group.objects.get_or_create(name='Diretoria')[0]
        cls.grupo_vendedor = Group.objects.get_or_create(name='Vendedor')[0]
        cls.perfil_admin = Perfil.objects.get_or_create(nome='Admin', defaults={'cod_perfil': 'admin'})[0]
        cls.perfil_vendedor = Perfil.objects.get_or_create(
            nome='Vendedor', defaults={'cod_perfil': 'vendedor'}
        )[0]

        cls.diretor_matriz = Usuario.objects.create_user(username='diretor.matriz', password='x', empresa=cls.matriz)
        cls.diretor_matriz.groups.add(cls.grupo_diretoria)
        cls.admin_matriz = Usuario.objects.create_user(
            username='admin.matriz', password='x', empresa=cls.matriz, perfil=cls.perfil_admin
        )
        cls.vendedor_matriz = Usuario.objects.create_user(
            username='vendedor.matriz', password='x', empresa=cls.matriz, perfil=cls.perfil_vendedor
        )
        cls.vendedor_matriz.groups.add(cls.grupo_vendedor)
        # Diretor de outra empresa: administra a empresa dele, não a plataforma.
        cls.diretor_acme = Usuario.objects.create_user(username='diretor.acme', password='x', empresa=cls.acme)
        cls.diretor_acme.groups.add(cls.grupo_diretoria)

        cls.conta = CredencialRoboPAP.all_objects.create(
            funcao='WHATSAPP_BOT',
            matricula='TT000001',
            senha='segredo-do-robo',
            empresa=cls.matriz,
        )
        cls.conta_acme = CredencialRoboPAP.all_objects.create(
            funcao='WHATSAPP_BOT',
            matricula='TT-ACME',
            senha='segredo-acme',
            empresa=cls.acme,
        )

    ADMINISTRAM = ('diretor.matriz', 'admin.matriz', 'diretoria', 'root')
    NAO_ADMINISTRAM = ('vendedor.matriz', 'diretor.acme', 'gestor.acme')

    def _usuario(self, username):
        return Usuario.objects.get(username=username)

    def test_quem_administra_a_plataforma(self):
        for username in self.ADMINISTRAM:
            self.assertTrue(administra_a_plataforma(self._usuario(username)), username)
        for username in self.NAO_ADMINISTRAM:
            self.assertFalse(administra_a_plataforma(self._usuario(username)), username)
        self.assertFalse(administra_a_plataforma(AnonymousUser()))
        self.assertFalse(administra_a_plataforma(None))

    # --- Contas de serviço PAP: por empresa, só admin da empresa ---

    def test_contas_pap_exigem_tenant(self):
        resposta = self.client.get('/api/contas-servico-pap/', **_bearer(self.diretor_matriz))
        self.assertEqual(resposta.status_code, 400)
        self.assertEqual(resposta.json()['code'], 'tenant_required')

    def test_contas_pap_recusam_vendedor(self):
        detalhe = f'/api/contas-servico-pap/{self.conta.pk}/'
        extra = {**_bearer(self.vendedor_matriz), 'HTTP_X_TENANT_SLUG': MATRIZ_SLUG}
        lista = self.client.get('/api/contas-servico-pap/', **extra)
        self.assertEqual(lista.status_code, 403)
        self.assertNotIn('segredo-do-robo', lista.content.decode())
        self.assertEqual(self.client.get(detalhe, **extra).status_code, 403)

    def test_contas_pap_admin_da_empresa_lista_so_as_proprias(self):
        self.assertEqual(self.conta.empresa_id, self.matriz.pk)
        self.assertEqual(self.conta_acme.empresa_id, self.acme.pk)

        lista = self.client.get(
            '/api/contas-servico-pap/',
            HTTP_X_TENANT_SLUG=MATRIZ_SLUG,
            **_bearer(self.diretor_matriz),
        )
        self.assertEqual(lista.status_code, 200, lista.content)
        mats = {item['matricula'] for item in lista.json()['results']}
        self.assertEqual(mats, {'TT000001'})

        lista_acme = self.client.get(
            '/api/contas-servico-pap/',
            HTTP_X_TENANT_SLUG='acme',
            **_bearer(self.diretor_acme),
        )
        self.assertEqual(lista_acme.status_code, 200, lista_acme.content)
        mats_acme = {item['matricula'] for item in lista_acme.json()['results']}
        self.assertEqual(mats_acme, {'TT-ACME'})

    def test_contas_pap_admin_da_empresa_pode_criar(self):
        criar = self.client.post(
            '/api/contas-servico-pap/',
            {'funcao': 'OUTROS', 'matricula': 'TT000002', 'senha': 'outra'},
            content_type='application/json',
            HTTP_X_TENANT_SLUG=MATRIZ_SLUG,
            **_bearer(self.diretor_matriz),
        )
        self.assertEqual(criar.status_code, 201, criar.content)
        self.assertEqual(
            CredencialRoboPAP.all_objects.get(matricula='TT000002').empresa_id,
            self.matriz.pk,
        )

    def test_usuario_de_outra_empresa_nao_alcanca_as_contas_pap_nem_com_o_slug_da_matriz(self):
        resposta = self.client.get(
            '/api/contas-servico-pap/', HTTP_X_TENANT_SLUG=MATRIZ_SLUG, **_bearer(self.diretor_acme)
        )
        self.assertEqual(resposta.status_code, 403)

    # --- Grupos, perfis e permissões: todos leem, só a plataforma altera ---

    def test_todos_os_autenticados_leem_grupos_perfis_e_permissoes(self):
        for username in self.ADMINISTRAM + self.NAO_ADMINISTRAM:
            extra = _bearer(self._usuario(username))
            for rota in (
                '/api/grupos/',
                f'/api/grupos/{self.grupo_vendedor.pk}/',
                '/api/perfis/',
                f'/api/perfis/{self.perfil_vendedor.pk}/permissoes/',
                '/api/permissoes/',
                '/api/recursos/',
            ):
                with self.subTest(username=username, rota=rota):
                    self.assertEqual(self.client.get(rota, **extra).status_code, 200)

    def _tentativas_de_alteracao(self, extra):
        json_ = {'content_type': 'application/json', **extra}
        grupo = f'/api/grupos/{self.grupo_vendedor.pk}/'
        perfil = f'/api/perfis/{self.perfil_vendedor.pk}/'
        permissoes = [{'recurso': 'crm_app_venda', 'acao': 'delete', 'ativo': True}]
        return {
            'criar grupo': lambda: self.client.post('/api/grupos/', {'name': 'Novo', 'permissions': []}, **json_),
            'promover grupo': lambda: self.client.patch(
                grupo, {'permissions': list(Permission.objects.values_list('pk', flat=True)[:5])}, **json_
            ),
            'renomear grupo': lambda: self.client.put(grupo, {'name': 'Renomeado', 'permissions': []}, **json_),
            'criar perfil': lambda: self.client.post('/api/perfis/', {'nome': 'Novo', 'cod_perfil': 'novo'}, **json_),
            'renomear perfil': lambda: self.client.patch(perfil, {'nome': 'Renomeado'}, **json_),
            'permissões do perfil': lambda: self.client.put(
                f'{perfil}permissoes/', {'permissoes': permissoes}, **json_
            ),
            'excluir perfil': lambda: self.client.delete(perfil, **extra),
            'excluir grupo': lambda: self.client.delete(grupo, **extra),
        }

    def test_quem_nao_administra_a_plataforma_nao_altera_grupos_nem_perfis(self):
        for username in self.NAO_ADMINISTRAM:
            tentativas = self._tentativas_de_alteracao(_bearer(self._usuario(username)))
            for nome, tentar in tentativas.items():
                with self.subTest(username=username, tentativa=nome):
                    self.assertEqual(tentar().status_code, 403)
        self.grupo_vendedor.refresh_from_db()
        self.perfil_vendedor.refresh_from_db()
        self.assertEqual(self.grupo_vendedor.name, 'Vendedor')
        self.assertEqual(self.grupo_vendedor.permissions.count(), 0)
        self.assertEqual(self.perfil_vendedor.nome, 'Vendedor')
        self.assertEqual(self.perfil_vendedor.permissoes.count(), 0)
        self.assertFalse(Group.objects.filter(name='Novo').exists())
        self.assertFalse(Perfil.objects.filter(nome='Novo').exists())

    def test_quem_administra_a_plataforma_altera_grupos_e_perfis(self):
        esperado = {
            'criar grupo': 201, 'promover grupo': 200, 'renomear grupo': 200, 'criar perfil': 201,
            'renomear perfil': 200, 'permissões do perfil': 200, 'excluir perfil': 204, 'excluir grupo': 204,
        }
        tentativas = self._tentativas_de_alteracao(_bearer(self.diretor_matriz))
        for nome, tentar in tentativas.items():
            with self.subTest(tentativa=nome):
                resposta = tentar()
                self.assertEqual(resposta.status_code, esperado[nome], resposta.content)

    def test_anonimo_nao_le_nem_altera(self):
        for rota in ('/api/grupos/', '/api/perfis/', '/api/permissoes/'):
            with self.subTest(rota=rota):
                self.assertEqual(self.client.get(rota).status_code, 401)
                self.assertEqual(
                    self.client.post(rota, {}, content_type='application/json').status_code, 401
                )
        # Contas PAP exigem tenant antes da autenticação na pilha do middleware.
        self.assertEqual(self.client.get('/api/contas-servico-pap/').status_code, 400)
        self.assertEqual(
            self.client.post(
                '/api/contas-servico-pap/', {}, content_type='application/json'
            ).status_code,
            400,
        )


class UsuariosLegadosNaMatrizTests(_CenarioDuasEmpresas):
    """Migração de dados: usuário anterior ao multi-tenant (sem empresa) passa a ser da Matriz."""

    def _migrar(self):
        migracao = importlib.import_module('usuarios.migrations.0038_vincular_usuarios_legados_a_matriz')
        migracao.vincular_a_matriz(django_apps, SimpleNamespace(connection=connection))

    def test_usuarios_sem_empresa_vao_para_a_matriz_e_so_superusuario_segue_global(self):
        superusuario_legado = Usuario.objects.create_superuser(username='root.legado', password='x')
        vendedor_legado = Usuario.objects.create_user(username='vendedor.legado', password='x')
        inativo_legado = Usuario.objects.create_user(username='inativo.legado', password='x', is_active=False)
        self._migrar()

        matriz = Empresa.objects.get(slug=MATRIZ_SLUG)
        for usuario in (vendedor_legado, inativo_legado, self.usuario_global):
            usuario.refresh_from_db()
            self.assertEqual(usuario.empresa, matriz, usuario.username)
            self.assertFalse(eh_usuario_global(usuario))
        superusuario_legado.refresh_from_db()
        self.assertIsNone(superusuario_legado.empresa)
        self.assertTrue(eh_usuario_global(superusuario_legado))

    def test_usuarios_de_outras_empresas_nao_mudam(self):
        self._migrar()
        self.usuario_acme.refresh_from_db()
        self.superusuario_acme.refresh_from_db()
        self.assertEqual(self.usuario_acme.empresa, self.acme)
        self.assertEqual(self.superusuario_acme.empresa, self.acme)

    def test_cria_a_matriz_se_ela_nao_existir(self):
        Empresa.objects.filter(slug=MATRIZ_SLUG).delete()
        self._migrar()
        self.usuario_global.refresh_from_db()
        self.assertEqual(self.usuario_global.empresa.slug, MATRIZ_SLUG)

    def test_sem_usuario_legado_nao_cria_a_matriz(self):
        Empresa.objects.filter(slug=MATRIZ_SLUG).delete()
        Usuario.objects.filter(empresa__isnull=True, is_superuser=False).delete()
        self._migrar()
        self.assertFalse(Empresa.objects.filter(slug=MATRIZ_SLUG).exists())

    def test_usuario_migrado_passa_a_operar_dentro_da_matriz(self):
        ativar_empresa_matriz()
        self._migrar()
        self.usuario_global.refresh_from_db()
        colega = Usuario.objects.create_user(
            username='colega.matriz', password='x', empresa=self.usuario_global.empresa
        )
        resposta = self.client.get('/api/usuarios/', **_bearer(self.usuario_global))
        self.assertEqual(resposta.status_code, 200, resposta.content)
        usernames = {item['username'] for item in resposta.json()['results']}
        self.assertEqual(usernames, {'diretoria', colega.username})
        # Deixou de ser Diretoria Fhub: não entra mais em outra empresa.
        outra = self.client.get('/api/usuarios/', HTTP_X_TENANT_SLUG='acme', **_bearer(self.usuario_global))
        self.assertEqual(outra.status_code, 403)


class ContencaoTests(_CenarioDuasEmpresas):
    """Rotas herdadas ainda não migradas (e o admin) só atendem a Empresa Matriz."""

    ROTAS_RESTRITAS = ('/api/osab/importar/', '/api/whatsapp/status/', '/api/usuarios/nio-terceiros/')

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.matriz = ativar_empresa_matriz()
        cls.usuario_matriz = Usuario.objects.create_user(username='func.matriz', password='x', empresa=cls.matriz)

    def setUp(self):
        super().setUp()
        self.factory = RequestFactory()
        self.visto = {}

    def _view(self, request):
        # View comum do Django, fora do DRF: nela não roda o IsTenantMember.
        self.visto['tenant'] = get_current_tenant()
        return HttpResponse('ok')

    def _chamar(self, path, usuario=None, **extra):
        self.visto.clear()
        if usuario is not None:
            extra.update(_bearer(usuario))
        return TenantMiddleware(self._view)(self.factory.get(path, **extra))

    def _assert_barrado(self, resposta):
        self.assertEqual(resposta.status_code, 403)
        self.assertEqual(json.loads(resposta.content)['code'], 'module_unavailable')
        self.assertEqual(self.visto, {})

    def test_usuario_de_outra_empresa_e_barrado_com_ou_sem_slug(self):
        for rota in self.ROTAS_RESTRITAS:
            tentativas = {
                'sem slug': self._chamar(rota, self.usuario_acme),
                'slug próprio': self._chamar(rota, self.usuario_acme, HTTP_X_TENANT_SLUG='acme'),
                # Na view fora do DRF, só a contenção impede o uso do slug da Matriz.
                'slug da Matriz': self._chamar(rota, self.usuario_acme, HTTP_X_TENANT_SLUG=MATRIZ_SLUG),
                'prefixo da Matriz': self._chamar(f'/t/{MATRIZ_SLUG}{rota}', self.usuario_acme),
            }
            for nome, resposta in tentativas.items():
                with self.subTest(rota=rota, tentativa=nome):
                    self.assertEqual(resposta.status_code, 403)
                    self.assertEqual(json.loads(resposta.content)['code'], 'module_unavailable')
        self.assertEqual(self.visto, {})

    def test_usuario_da_matriz_e_atendido(self):
        for rota in self.ROTAS_RESTRITAS:
            for extra in ({}, {'HTTP_X_TENANT_SLUG': MATRIZ_SLUG}):
                with self.subTest(rota=rota, extra=extra):
                    resposta = self._chamar(rota, self.usuario_matriz, **extra)
                    self.assertEqual(resposta.status_code, 200)
                    self.assertEqual(self.visto['tenant'], self.matriz)

    def test_slug_de_outra_empresa_e_barrado_seja_quem_for(self):
        for usuario in (None, self.usuario_matriz, self.usuario_global, self.superusuario_acme):
            with self.subTest(usuario=getattr(usuario, 'username', None)):
                self._assert_barrado(
                    self._chamar(self.ROTAS_RESTRITAS[0], usuario, HTTP_X_TENANT_SLUG='globex')
                )

    def test_diretoria_e_atendida_sem_slug_e_com_o_slug_da_matriz(self):
        for usuario in (self.usuario_global, self.superusuario_acme):
            for extra in ({}, {'HTTP_X_TENANT_SLUG': MATRIZ_SLUG}):
                with self.subTest(usuario=usuario.username, extra=extra):
                    self.assertEqual(self._chamar(self.ROTAS_RESTRITAS[0], usuario, **extra).status_code, 200)
                    # Mesmo sem slug, a Diretoria opera sobre os dados da Matriz: no
                    # escopo global misturaria os catálogos de todas as empresas.
                    self.assertEqual(self.visto['tenant'], self.matriz)

    def test_diretoria_sem_slug_e_sem_matriz_cadastrada_fica_em_escopo_global(self):
        vistos = []

        def view(request):
            vistos.append((get_current_tenant(), em_escopo_global()))
            return HttpResponse('ok')

        Empresa.objects.filter(slug=MATRIZ_SLUG).delete()
        rota = self.ROTAS_RESTRITAS[0]
        TenantMiddleware(view)(self.factory.get(rota, **_bearer(self.usuario_global)))
        self.assertEqual(vistos, [(None, True)])

    def test_anonimo_sem_slug_segue_para_a_view(self):
        # Quem decide é a autenticação da própria view; a contenção não tem empresa a barrar.
        self.assertEqual(self._chamar(self.ROTAS_RESTRITAS[0]).status_code, 200)

    def test_outra_empresa_continua_atendida_no_que_ja_isola_os_dados(self):
        casos = (
            ('/api/usuarios/', {}),
            ('/api/usuarios/7/', {}),
            ('/api/me/', {}),
            ('/api/grupos/', {}),
            ('/api/gestao-acessos/usuarios/', {}),
            ('/api/crm/clientes/', {'HTTP_X_TENANT_SLUG': 'acme'}),      # migrada
            ('/api/v1/qualquer-recurso/', {'HTTP_X_TENANT_SLUG': 'acme'}),  # nova
            ('/api/crm/webhook-whatsapp/', {}),                          # pública
            ('/painel-performance/', {}),                                # página
        )
        for rota, extra in casos:
            with self.subTest(rota=rota):
                self.assertEqual(self._chamar(rota, self.usuario_acme, **extra).status_code, 200)

    def test_admin_so_atende_a_matriz_e_a_diretoria(self):
        for usuario in (None, self.usuario_matriz, self.usuario_global, self.superusuario_acme):
            with self.subTest(usuario=getattr(usuario, 'username', None)):
                self.assertEqual(self._chamar('/admin/crm_app/plano/', usuario).status_code, 200)
        self._assert_barrado(self._chamar('/admin/crm_app/plano/', self.usuario_acme))
        self._assert_barrado(self._chamar('/t/acme/admin/', self.usuario_global))

    def test_admin_identifica_o_usuario_de_outra_empresa_pela_sessao(self):
        self.client.force_login(self.usuario_acme)
        resposta = self.client.get('/admin/')
        self.assertEqual(resposta.status_code, 403)
        self.assertEqual(resposta.json()['code'], 'module_unavailable')

    @staticmethod
    def _contida(resposta):
        return resposta.status_code == 403 and resposta.json().get('code') == 'module_unavailable'

    def test_rotas_reais_da_api(self):
        restritas = ('/api/usuarios/nio-terceiros/',)
        for rota in restritas:
            with self.subTest(rota=rota):
                self.assertTrue(self._contida(self.client.get(rota, **_bearer(self.usuario_acme))))
                # Para a Matriz a contenção não atua; valem as permissões da própria rota.
                self.assertFalse(self._contida(self.client.get(rota, **_bearer(self.usuario_matriz))))
        for rota in ('/api/usuarios/', '/api/me/', '/api/grupos/'):
            with self.subTest(rota=rota):
                self.assertEqual(self.client.get(rota, **_bearer(self.usuario_acme)).status_code, 200)
        for rota in ('/api/crm/clientes/', '/api/crm/campanhas/', '/api/regras-automacao/',
                     '/api/contas-servico-pap/', '/api/crm/comissoes-operadora/'):
            with self.subTest(rota=rota):
                migrada = self.client.get(rota, HTTP_X_TENANT_SLUG='acme', **_bearer(self.usuario_acme))
                self.assertFalse(self._contida(migrada))

    @override_settings(ROOT_URLCONF='tenants.tests')
    def test_view_do_drf_em_rota_herdada(self):
        rota = '/api/crm/so-login/'
        self.assertEqual(self.client.get(rota, **_bearer(self.usuario_acme)).status_code, 403)
        resposta = self.client.get(rota, **_bearer(self.usuario_matriz))
        self.assertEqual(resposta.json(), {'empresa': MATRIZ_SLUG})
        resposta = self.client.get(rota, **_bearer(self.usuario_global))
        self.assertEqual(resposta.json(), {'empresa': None})


CAMPOS_BASICOS = {
    'id', 'username', 'first_name', 'last_name', 'nome_completo', 'is_active',
    'canal', 'cluster', 'perfil_nome', 'supervisor', 'supervisor_nome',
}


class GestaoDeUsuariosTests(_CenarioDuasEmpresas):
    """Só quem administra a empresa gerencia usuários; os demais leem o básico e trocam a própria senha."""

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.grupos = {nome: Group.objects.get_or_create(name=nome)[0]
                      for nome in ('Admin', 'Diretoria', 'Gestor', 'Vendedor')}
        cls.perfis = {
            nome: Perfil.objects.filter(nome__iexact=nome).first()
            or Perfil.objects.create(nome=nome, cod_perfil=nome.lower())
            for nome in ('Admin', 'Gestor', 'Vendedor')
        }

        def criar(username, grupo=None, **campos):
            usuario = Usuario.objects.create_user(username=username, password='x', empresa=cls.acme, **campos)
            if grupo:
                usuario.groups.add(cls.grupos[grupo])
            return usuario

        cls.vendedor = criar(
            'vendedor.acme', 'Vendedor', perfil=cls.perfis['Vendedor'], email='vendedor@acme.test',
            cpf='123.456.789-09', senha_pap='pap-secreta', matricula_pap='TT123456',
            tel_whatsapp='5511988887777', chave_pix='pix-do-vendedor',
            brpronto_login='vendedor.brpronto', brpronto_senha='brpronto-secreta',
        )
        cls.delegado = criar('delegado.acme', 'Vendedor', perfil=cls.perfis['Vendedor'], pode_gestao_acessos=True)
        cls.admin_acme = criar('admin.acme', 'Admin')
        cls.diretor_acme = criar('diretor.acme', 'Diretoria')
        cls.gestor = cls.usuario_acme  # criado no onboarding, com perfil Gestor

    SEGREDOS = ('pap-secreta', 'TT123456', 'vendedor@acme.test', '123.456.789-09', '5511988887777',
                'pix-do-vendedor', 'brpronto-secreta')
    # Senhas de sistemas de terceiros: entram no cadastro, mas resposta alguma as devolve.
    SENHAS_DE_TERCEIROS = ('pap-secreta', 'brpronto-secreta')

    def _itens(self, resposta):
        self.assertEqual(resposta.status_code, 200, resposta.content)
        corpo = resposta.json()
        return corpo['results'] if isinstance(corpo, dict) else corpo

    def _json(self, autor):
        return {'content_type': 'application/json', **_bearer(autor)}

    def test_quem_administra_a_empresa(self):
        for usuario in (self.gestor, self.admin_acme, self.diretor_acme, self.usuario_global,
                        self.superusuario_acme):
            self.assertTrue(administra_a_empresa(usuario), usuario.username)
        for usuario in (self.vendedor, self.delegado, AnonymousUser(), None):
            self.assertFalse(administra_a_empresa(usuario), usuario)

    def test_perfil_de_administracao_vale_sem_diferenciar_maiusculas(self):
        Group.objects.filter(pk=self.grupos['Admin'].pk).update(name='admin')
        self.assertTrue(administra_a_empresa(Usuario.objects.get(pk=self.admin_acme.pk)))

    # --- Quem não administra ---

    def test_quem_nao_administra_le_so_o_basico_dos_colegas(self):
        for autor in (self.vendedor, self.delegado):
            with self.subTest(autor=autor.username):
                lista = self.client.get('/api/usuarios/?page_size=1000', **_bearer(autor))
                itens = self._itens(lista)
                self.assertEqual(
                    {item['username'] for item in itens},
                    {'gestor.acme', 'vendedor.acme', 'delegado.acme', 'admin.acme', 'diretor.acme'},
                )
                for item in itens:
                    self.assertEqual(set(item), CAMPOS_BASICOS)
                detalhe = self.client.get(f'/api/usuarios/{self.vendedor.pk}/', **_bearer(autor))
                self.assertEqual(set(detalhe.json()), CAMPOS_BASICOS)
                for segredo in self.SEGREDOS:
                    self.assertNotIn(segredo, lista.content.decode())
                    self.assertNotIn(segredo, detalhe.content.decode())

    def test_quem_nao_administra_nao_gerencia_usuarios(self):
        alvo = f'/api/usuarios/{self.delegado.pk}/'
        for autor in (self.vendedor, self.delegado):
            json_ = self._json(autor)
            proprio = f'/api/usuarios/{autor.pk}/'
            promover = {'groups': [self.grupos['Admin'].pk]}
            tentativas = {
                'criar': lambda: self.client.post(
                    '/api/usuarios/', {'username': 'intruso', 'password': 'S3nha-Forte-123'}, **json_
                ),
                'editar colega': lambda: self.client.patch(alvo, {'first_name': 'Invadido'}, **json_),
                'trocar senha de colega': lambda: self.client.patch(alvo, {'password': 'Tomada-123456'}, **json_),
                'promover a si mesmo': lambda: self.client.patch(proprio, promover, **json_),
                'delegar a si mesmo': lambda: self.client.patch(proprio, {'pode_gestao_acessos': True}, **json_),
                'substituir': lambda: self.client.put(alvo, {'username': 'trocado'}, **json_),
                'reativar': lambda: self.client.put(f'{alvo}reativar/', **_bearer(autor)),
                'excluir': lambda: self.client.delete(alvo, **_bearer(autor)),
                'excluir definitivo': lambda: self.client.delete(f'{alvo}excluir-definitivo/', **_bearer(autor)),
                'exportar': lambda: self.client.get('/api/usuarios/exportar-excel/', **_bearer(autor)),
            }
            for nome, tentar in tentativas.items():
                with self.subTest(autor=autor.username, tentativa=nome):
                    self.assertEqual(tentar().status_code, 403)
        self.assertFalse(Usuario.objects.filter(username='intruso').exists())
        self.delegado.refresh_from_db()
        self.assertEqual(self.delegado.first_name, '')
        self.assertTrue(self.delegado.check_password('x'))
        self.assertFalse(administra_a_empresa(Usuario.objects.get(pk=self.vendedor.pk)))

    def test_qualquer_usuario_consulta_as_listas_das_telas_e_o_proprio_perfil(self):
        for rota in ('/api/usuarios/lideres/', '/api/usuarios/ativos-para-select/', '/api/usuarios/me/',
                     '/api/usuarios/operadoras-disponiveis/', '/api/me/'):
            with self.subTest(rota=rota):
                resposta = self.client.get(rota, **_bearer(self.vendedor))
                self.assertEqual(resposta.status_code, 200, resposta.content)
                self.assertNotIn('pap-secreta', resposta.content.decode())

    def test_qualquer_usuario_troca_a_propria_senha(self):
        for rota, senha in (('/api/usuarios/trocar_senha/', 'Nova-Senha-111'),
                            ('/api/usuarios/definir-senha/', 'Nova-Senha-222'),
                            ('/api/auth/definir-senha/', 'Nova-Senha-333')):
            with self.subTest(rota=rota):
                resposta = self.client.post(
                    rota, {'nova_senha': senha, 'confirmacao_senha': senha}, **self._json(self.vendedor)
                )
                self.assertEqual(resposta.status_code, 200, resposta.content)
                self.vendedor.refresh_from_db()
                self.assertTrue(self.vendedor.check_password(senha))

    def test_busca_nao_revela_o_email_a_quem_le_so_o_basico(self):
        rota = '/api/usuarios/?search=vendedor@acme'
        self.assertEqual(self._itens(self.client.get(rota, **_bearer(self.delegado))), [])
        encontrados = self._itens(self.client.get(rota, **_bearer(self.gestor)))
        self.assertEqual([item['username'] for item in encontrados], ['vendedor.acme'])

    # --- Quem administra ---

    def test_quem_administra_a_empresa_le_o_cadastro_completo_e_gerencia(self):
        for autor in (self.gestor, self.admin_acme, self.diretor_acme):
            with self.subTest(autor=autor.username):
                json_ = self._json(autor)
                itens = self._itens(self.client.get('/api/usuarios/?page_size=1000', **_bearer(autor)))
                vendedor = next(item for item in itens if item['username'] == 'vendedor.acme')
                self.assertEqual(vendedor['email'], 'vendedor@acme.test')
                self.assertEqual(vendedor['matricula_pap'], 'TT123456')

                novo = f'novo.{autor.pk}'
                criar = self.client.post(
                    '/api/usuarios/', {'username': novo, 'password': 'S3nha-Forte-123'}, **json_
                )
                self.assertEqual(criar.status_code, 201, criar.content)
                rota = f"/api/usuarios/{criar.json()['id']}/"
                self.assertEqual(self.client.patch(rota, {'is_active': False}, **json_).status_code, 200)
                self.assertEqual(self.client.put(f'{rota}reativar/', **_bearer(autor)).status_code, 200)
                self.assertEqual(
                    self.client.get('/api/usuarios/exportar-excel/', **_bearer(autor)).status_code, 200
                )
                self.assertEqual(self.client.delete(rota, **_bearer(autor)).status_code, 204)
                self.assertFalse(Usuario.objects.filter(username=novo).exists())

    # --- Senhas de terceiros (PAP, Br Pronto) ---

    def _leitores_do_cadastro_completo(self):
        """(autor, rota de usuários, cabeçalhos) de quem lê o cadastro completo do vendedor."""
        for autor in (self.gestor, self.admin_acme, self.diretor_acme, self.superusuario_acme):
            yield autor, '/api/usuarios/', _bearer(autor)
        yield self.usuario_global, '/api/usuarios/', {'HTTP_X_TENANT_SLUG': 'acme', **_bearer(self.usuario_global)}
        yield self.delegado, '/api/gestao-acessos/usuarios/', _bearer(self.delegado)

    def test_cadastro_completo_nao_devolve_senhas_de_terceiros(self):
        for autor, rota, cab in self._leitores_do_cadastro_completo():
            with self.subTest(autor=autor.username, rota=rota):
                lista = self.client.get(f'{rota}?page_size=1000', **cab)
                detalhe = self.client.get(f'{rota}{self.vendedor.pk}/', **cab)
                self.assertEqual(detalhe.status_code, 200, detalhe.content)
                item = next(i for i in self._itens(lista) if i['username'] == 'vendedor.acme')
                for corpo in (item, detalhe.json()):
                    self.assertNotIn('senha_pap', corpo)
                    self.assertNotIn('brpronto_senha', corpo)
                    # A tela só precisa saber se a senha está cadastrada.
                    self.assertIs(corpo['senha_pap_preenchida'], True)
                    self.assertIs(corpo['brpronto_senha_preenchida'], True)
                for senha in self.SENHAS_DE_TERCEIROS:
                    self.assertNotIn(senha, lista.content.decode())
                    self.assertNotIn(senha, detalhe.content.decode())

    def test_senha_pap_e_gravada_sem_voltar_na_resposta(self):
        for autor, rota, cab in ((self.gestor, '/api/usuarios/', _bearer(self.gestor)),
                                 (self.delegado, '/api/gestao-acessos/usuarios/', _bearer(self.delegado))):
            with self.subTest(autor=autor.username):
                json_ = {'content_type': 'application/json', **cab}
                alvo = f'{rota}{self.vendedor.pk}/'
                nova = f'pap-trocada-por-{autor.pk}'

                trocar = self.client.patch(alvo, {'senha_pap': nova}, **json_)
                self.assertEqual(trocar.status_code, 200, trocar.content)
                self.assertNotIn(nova, trocar.content.decode())
                self.assertEqual(Usuario.objects.get(pk=self.vendedor.pk).senha_pap, nova)

                # Edição que não manda a senha — o que as telas fazem com o campo em branco — a mantém.
                outra = self.client.patch(alvo, {'first_name': 'Editado'}, **json_)
                self.assertEqual(outra.status_code, 200, outra.content)
                self.assertEqual(Usuario.objects.get(pk=self.vendedor.pk).senha_pap, nova)

                novo = f'com.pap.{autor.pk}'
                criar = self.client.post(
                    rota, {'username': novo, 'password': 'S3nha-Forte-123', 'senha_pap': 'pap-do-novo'}, **json_
                )
                self.assertEqual(criar.status_code, 201, criar.content)
                self.assertNotIn('pap-do-novo', criar.content.decode())
                self.assertIs(criar.json()['senha_pap_preenchida'], True)
                self.assertEqual(Usuario.objects.get(username=novo).senha_pap, 'pap-do-novo')

    def test_exportacoes_nao_levam_senhas_de_terceiros(self):
        for autor, rota in ((self.gestor, '/api/usuarios/exportar-excel/'),
                            (self.delegado, '/api/gestao-acessos/usuarios/exportar-excel/')):
            with self.subTest(autor=autor.username):
                resposta = self.client.get(rota, **_bearer(autor))
                self.assertEqual(resposta.status_code, 200)
                linhas = list(openpyxl.load_workbook(BytesIO(resposta.content)).active.iter_rows(values_only=True))
                cabecalho = linhas[0]
                vendedor = next(linha for linha in linhas[1:] if 'vendedor.acme' in linha)
                celulas = {str(valor) for linha in linhas for valor in linha if valor is not None}
                for senha in self.SENHAS_DE_TERCEIROS:
                    self.assertFalse(any(senha in celula for celula in celulas), senha)
                # A matrícula continua na planilha; da senha, só se está cadastrada.
                self.assertIn('TT123456', vendedor)
                for coluna in ('Senha PAP cadastrada', 'Br Pronto senha cadastrada'):
                    self.assertEqual(vendedor[cabecalho.index(coluna)], 'Sim')
                    self.assertTrue(all(linha[cabecalho.index(coluna)] in ('Sim', 'Nao') for linha in linhas[1:]))
                self.assertNotIn('Senha PAP', cabecalho)
                self.assertNotIn('Br Pronto Senha', cabecalho)

    def test_administrador_da_empresa_nao_alcanca_o_superusuario(self):
        rota = f'/api/usuarios/{self.superusuario_acme.pk}/'
        json_ = self._json(self.gestor)
        self.assertEqual(self.client.get(rota, **_bearer(self.gestor)).status_code, 404)
        self.assertEqual(self.client.patch(rota, {'password': 'Tomada-123456'}, **json_).status_code, 404)
        self.assertEqual(self.client.delete(rota, **_bearer(self.gestor)).status_code, 404)
        self.superusuario_acme.refresh_from_db()
        self.assertTrue(self.superusuario_acme.check_password('x'))
        # A Diretoria continua alcançando.
        resposta = self.client.get(rota, HTTP_X_TENANT_SLUG='acme', **_bearer(self.usuario_global))
        self.assertEqual(resposta.status_code, 200)

    # --- Gestão de Acessos (delegação) ---

    def test_delegado_gerencia_pela_ferramenta_de_gestao_de_acessos(self):
        json_ = self._json(self.delegado)
        itens = self._itens(self.client.get('/api/gestao-acessos/usuarios/', **_bearer(self.delegado)))
        self.assertEqual({item['username'] for item in itens}, {'vendedor.acme', 'delegado.acme'})
        criar = self.client.post(
            '/api/gestao-acessos/usuarios/',
            {'username': 'novo.vendedor', 'password': 'S3nha-Forte-123', 'groups': [self.grupos['Vendedor'].pk]},
            **json_,
        )
        self.assertEqual(criar.status_code, 201, criar.content)
        self.assertEqual(Usuario.objects.get(username='novo.vendedor').empresa, self.acme)
        editar = self.client.patch(
            f'/api/gestao-acessos/usuarios/{self.vendedor.pk}/', {'first_name': 'Editado'}, **json_
        )
        self.assertEqual(editar.status_code, 200, editar.content)

    def test_sem_delegacao_a_ferramenta_e_recusada(self):
        resposta = self.client.get('/api/gestao-acessos/usuarios/', **_bearer(self.vendedor))
        self.assertEqual(resposta.status_code, 403)

    def test_delegado_nao_alcanca_quem_administra_a_empresa_nem_o_superusuario(self):
        json_ = self._json(self.delegado)
        for alvo in (self.gestor, self.admin_acme, self.diretor_acme, self.superusuario_acme):
            rota = f'/api/gestao-acessos/usuarios/{alvo.pk}/'
            senha_antes = Usuario.objects.get(pk=alvo.pk).password
            with self.subTest(alvo=alvo.username):
                self.assertEqual(self.client.get(rota, **_bearer(self.delegado)).status_code, 404)
                resposta = self.client.patch(rota, {'password': 'Tomada-123456'}, **json_)
                self.assertEqual(resposta.status_code, 404)
                self.assertEqual(Usuario.objects.get(pk=alvo.pk).password, senha_antes)

    def test_delegado_nao_atribui_perfil_de_administracao(self):
        json_ = self._json(self.delegado)
        atribuicoes = {
            'grupo Admin': {'groups': [self.grupos['Admin'].pk]},
            'grupo Admin como texto': {'groups': [str(self.grupos['Admin'].pk)]},
            'grupo Diretoria': {'groups': [self.grupos['Diretoria'].pk]},
            'grupo Gestor': {'groups': [self.grupos['Gestor'].pk]},
            'grupo Admin entre outros': {'groups': [self.grupos['Vendedor'].pk, self.grupos['Admin'].pk]},
            'perfil Admin': {'perfil': self.perfis['Admin'].pk},
            'perfil Admin como texto': {'perfil': str(self.perfis['Admin'].pk)},
            'perfil Gestor': {'perfil': self.perfis['Gestor'].pk},
        }
        for nome, dados in atribuicoes.items():
            for alvo in (self.delegado, self.vendedor):
                with self.subTest(atribuicao=nome, alvo=alvo.username):
                    rota = f'/api/gestao-acessos/usuarios/{alvo.pk}/'
                    self.assertEqual(self.client.patch(rota, dados, **json_).status_code, 400)
                    self.assertFalse(administra_a_empresa(Usuario.objects.get(pk=alvo.pk)))
            with self.subTest(atribuicao=nome, alvo='usuário novo'):
                criar = self.client.post(
                    '/api/gestao-acessos/usuarios/',
                    {'username': 'promovido', 'password': 'S3nha-Forte-123', **dados},
                    **json_,
                )
                self.assertEqual(criar.status_code, 400)
        self.assertFalse(Usuario.objects.filter(username='promovido').exists())

    def test_delegado_nao_atribui_perfil_de_administracao_por_formulario(self):
        # Em corpo de formulário o campo repetido chega como lista; o último valor não pode esconder os demais.
        resposta = self.client.post(
            '/api/gestao-acessos/usuarios/',
            {'username': 'promovido', 'password': 'S3nha-Forte-123',
             'groups': [self.grupos['Admin'].pk, self.grupos['Vendedor'].pk]},
            **_bearer(self.delegado),
        )
        self.assertEqual(resposta.status_code, 400)
        self.assertFalse(Usuario.objects.filter(username='promovido').exists())


# --- Catálogos de vendas por empresa ---------------------------------------------


def _itens(resposta):
    """Itens de uma listagem da API, paginada ou não."""
    assert resposta.status_code == 200, resposta.content
    corpo = resposta.json()
    return corpo['results'] if isinstance(corpo, dict) else corpo


DADOS_DA_VENDA = {
    'cliente_cpf_cnpj': '123.456.789-09',
    'cliente_nome_razao_social': 'Maria da Silva',
    'telefone1': '11987654321',
    'telefone2': '11987654322',
    'cep': '30110-000',
    'logradouro': 'Avenida Principal',
    'numero_residencia': '123',
    'bairro': 'Centro',
    'cidade': 'Belo Horizonte',
    'estado': 'MG',
}

# Chaves estrangeiras da venda para os catálogos.
CATALOGOS_DA_VENDA = (
    ('plano', Plano),
    ('forma_pagamento', FormaPagamento),
    ('status_tratamento', StatusCRM),
    ('motivo_pendencia', MotivoPendencia),
    ('status_agendamento', StatusAgendamento),
)


class SessaoDoFrontendTests(_CenarioDuasEmpresas):
    """``/api/auth/sessao/`` e ``/api/auth/logout/``: o que o frontend usa depois do login."""

    ROTA = '/api/auth/sessao/'

    def _sessao(self, usuario, **extra):
        resposta = self.client.get(self.ROTA, **_bearer(usuario), **extra)
        self.assertEqual(resposta.status_code, 200, resposta.content)
        return resposta.json()

    def _slugs(self, usuario):
        return [empresa['slug'] for empresa in self._sessao(usuario)['empresas']]

    def test_exige_login(self):
        self.assertEqual(self.client.get(self.ROTA).status_code, 401)

    def test_usuario_de_empresa_recebe_so_a_propria(self):
        sessao = self._sessao(self.usuario_acme)

        self.assertEqual(
            sessao['empresas'],
            [{
                'slug': 'acme',
                'nome': 'Acme',
                'assinatura_status': Assinatura.Status.ACTIVE,
                'acesso_liberado': True,
                'features': {},
            }],
        )
        self.assertEqual(sessao['usuario']['username'], self.usuario_acme.username)
        self.assertFalse(sessao['usuario']['global'])
        self.assertEqual(sessao['usuario']['perfil'], 'Gestor')

    def test_slug_de_outra_empresa_no_cabecalho_nao_muda_a_resposta(self):
        sessao = self._sessao(self.usuario_acme, HTTP_X_TENANT_SLUG='globex')
        self.assertEqual([empresa['slug'] for empresa in sessao['empresas']], ['acme'])

    def test_diretoria_recebe_todas_as_empresas_ativas_em_ordem_de_nome(self):
        esperado = list(
            Empresa.objects.filter(ativo=True).order_by('nome').values_list('slug', flat=True)
        )
        self.assertIn('acme', esperado)
        self.assertIn('globex', esperado)

        for usuario in (self.usuario_global, self.superusuario_acme):
            with self.subTest(usuario=usuario.username):
                sessao = self._sessao(usuario)
                self.assertEqual([empresa['slug'] for empresa in sessao['empresas']], esperado)
                self.assertTrue(sessao['usuario']['global'])

    def test_empresa_inativa_nao_e_oferecida_a_ninguem(self):
        Empresa.objects.filter(pk=self.acme.pk).update(ativo=False)

        self.assertNotIn('acme', self._slugs(self.usuario_global))
        self.assertEqual(self._slugs(self.usuario_acme), [])

    def test_assinatura_bloqueada_aparece_para_o_usuario_e_nao_para_a_diretoria(self):
        Assinatura.objects.filter(empresa=self.acme).update(
            status=Assinatura.Status.PENDING_PAYMENT
        )

        # A sessão responde mesmo com o paywall fechado: é ela que avisa o bloqueio.
        (da_empresa,) = self._sessao(self.usuario_acme)['empresas']
        self.assertEqual(da_empresa['assinatura_status'], Assinatura.Status.PENDING_PAYMENT)
        self.assertFalse(da_empresa['acesso_liberado'])

        da_diretoria = {
            empresa['slug']: empresa for empresa in self._sessao(self.usuario_global)['empresas']
        }
        self.assertEqual(
            da_diretoria['acme']['assinatura_status'], Assinatura.Status.PENDING_PAYMENT
        )
        self.assertTrue(da_diretoria['acme']['acesso_liberado'])

    def test_empresa_sem_assinatura_fica_bloqueada(self):
        Assinatura.objects.filter(empresa=self.acme).delete()

        (da_empresa,) = self._sessao(self.usuario_acme)['empresas']
        self.assertIsNone(da_empresa['assinatura_status'])
        self.assertFalse(da_empresa['acesso_liberado'])

    def test_troca_de_senha_obrigatoria_vem_do_banco_e_nao_do_token(self):
        # O gestor do onboarding nasce com a troca obrigatória.
        self.assertTrue(self._sessao(self.usuario_acme)['usuario']['obriga_troca_senha'])

        cabecalho = _bearer(self.usuario_acme)
        resposta = self.client.post(
            '/api/auth/definir-senha/',
            {'nova_senha': 'outra-senha-forte', 'confirmacao_senha': 'outra-senha-forte'},
            content_type='application/json',
            **cabecalho,
        )
        self.assertEqual(resposta.status_code, 200, resposta.content)

        # Mesmo token de antes da troca: a resposta acompanha o banco.
        sessao = self.client.get(self.ROTA, **cabecalho).json()
        self.assertFalse(sessao['usuario']['obriga_troca_senha'])

    def test_nao_devolve_senha_nem_dados_alem_do_necessario(self):
        sessao = self._sessao(self.usuario_acme)

        self.assertEqual(set(sessao), {'usuario', 'empresas', 'impersonation'})
        # pode_ver_* são flags booleanas de capacidade para a navegação (sem dados pessoais).
        self.assertEqual(
            set(sessao['usuario']),
            {
                'id', 'username', 'nome', 'email', 'perfil', 'global',
                'platform_role', 'administra_empresa', 'obriga_troca_senha',
                'pode_ver_equipe', 'pode_ver_financeiro', 'pode_ver_funil',
            },
        )

    def test_informa_quem_administra_a_empresa(self):
        vendedor = Usuario.objects.create_user(
            username='vendedor.sessao', password='x', empresa=self.acme
        )
        casos = (
            (self.usuario_acme, True),    # gestor criado no onboarding
            (self.usuario_global, True),  # Diretoria Fhub
            (vendedor, False),
        )
        for usuario, esperado in casos:
            with self.subTest(usuario=usuario.username):
                self.assertIs(self._sessao(usuario)['usuario']['administra_empresa'], esperado)

    def test_quantidade_de_consultas_nao_cresce_com_as_empresas(self):
        with CaptureQueriesContext(connection) as antes:
            self._sessao(self.usuario_global)

        for numero in range(5):
            Empresa.objects.create(nome=f'Extra {numero}', slug=f'extra-{numero}')

        with CaptureQueriesContext(connection) as depois:
            self._sessao(self.usuario_global)

        self.assertEqual(len(depois), len(antes))

    def test_logout_invalida_o_refresh_token(self):
        refresh = str(RefreshToken.for_user(self.usuario_acme))

        resposta = self.client.post(
            '/api/auth/logout/', {'refresh': refresh}, content_type='application/json'
        )
        self.assertEqual(resposta.status_code, 200, resposta.content)

        renovacao = self.client.post(
            '/api/auth/token/refresh/', {'refresh': refresh}, content_type='application/json'
        )
        self.assertEqual(renovacao.status_code, 401)

    def test_logout_com_token_invalido_e_recusado(self):
        resposta = self.client.post(
            '/api/auth/logout/', {'refresh': 'nao-e-um-token'}, content_type='application/json'
        )
        self.assertEqual(resposta.status_code, 401)


class OperaNaMatrizTests(SimpleTestCase):
    def tearDown(self):
        limpar_contexto()

    def test_sem_empresa_no_contexto_as_gravacoes_caem_na_matriz(self):
        self.assertTrue(opera_na_matriz())
        with escopo_global():
            self.assertTrue(opera_na_matriz())

    def test_depende_da_empresa_do_contexto(self):
        with tenant_context(Empresa(slug=MATRIZ_SLUG)):
            self.assertTrue(opera_na_matriz())
        with tenant_context(Empresa(slug='acme')):
            self.assertFalse(opera_na_matriz())


class _CenarioCatalogos(_CenarioDuasEmpresas):
    """Matriz ativa; Acme e Globex com um registro próprio — e homônimo — em cada catálogo."""

    @classmethod
    def setUpTestData(cls):
        cls.matriz = ativar_empresa_matriz()
        super().setUpTestData()
        cls.gestor_acme = cls.usuario_acme  # criado no onboarding: perfil Gestor, nenhum grupo
        cls.vendedor_acme = Usuario.objects.create_user(
            username='vendedor.acme', password='x', empresa=cls.acme
        )
        cls.usuario_matriz = Usuario.objects.create_user(
            username='func.matriz', password='x', empresa=cls.matriz
        )
        cls.da_acme = cls._criar_catalogo(cls.acme)
        cls.da_globex = cls._criar_catalogo(cls.globex)

    @staticmethod
    def _criar_catalogo(empresa):
        with tenant_context(empresa):
            operadora = Operadora.objects.create(nome='Operadora Um', cnpj='11.111.111/0001-11')
            return {
                Operadora: operadora,
                Plano: Plano.objects.create(nome='500 Mega', valor=100, operadora=operadora),
                FormaPagamento: FormaPagamento.objects.create(nome='Boleto'),
                StatusCRM: StatusCRM.objects.create(nome='SEM TRATAMENTO', tipo='Tratamento'),
                MotivoPendencia: MotivoPendencia.objects.create(
                    nome='Endereço divergente', tipo_pendencia='Cliente'
                ),
                StatusAgendamento: StatusAgendamento.objects.create(nome='Em rota'),
            }

    def _cab(self, autor, slug='acme'):
        return {'HTTP_X_TENANT_SLUG': slug, **_bearer(autor)}

    def _json(self, autor, slug='acme'):
        return {'content_type': 'application/json', **self._cab(autor, slug)}

    def _venda_da_acme(self, **campos):
        with tenant_context(self.acme):
            cliente = Cliente.objects.create(nome_razao_social='Cliente', cpf_cnpj='55555555555')
            return Venda.objects.create(cliente=cliente, vendedor=self.gestor_acme, **campos)


class CatalogosPorEmpresaTests(_CenarioCatalogos):
    """Operadora, Plano, FormaPagamento, StatusCRM, MotivoPendencia e StatusAgendamento isolados por empresa."""

    def test_os_seis_catalogos_herdam_de_tenant_aware_model(self):
        for modelo in MODELOS_DE_CATALOGO:
            with self.subTest(modelo=modelo.__name__):
                self.assertTrue(issubclass(modelo, TenantAwareModel))
                self.assertFalse(modelo._meta.get_field('empresa').null)

    def test_cada_empresa_so_enxerga_o_proprio_catalogo(self):
        for modelo in MODELOS_DE_CATALOGO:
            with self.subTest(modelo=modelo.__name__):
                with tenant_context(self.acme):
                    self.assertTrue(modelo.objects.filter(pk=self.da_acme[modelo].pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=self.da_globex[modelo].pk).exists())
                # Sem contexto (webhooks, Celery, comandos): só o catálogo da Matriz.
                for registro in (self.da_acme[modelo], self.da_globex[modelo]):
                    self.assertFalse(modelo.objects.filter(pk=registro.pk).exists())

    def test_registro_sem_contexto_vai_para_a_matriz(self):
        self.assertEqual(FormaPagamento.objects.create(nome='Pix').empresa, self.matriz)

    # --- Unicidade por empresa ---

    def test_mesmo_nome_e_cnpj_valem_em_empresas_diferentes(self):
        # O próprio cenário cadastra os mesmos nomes (e o mesmo CNPJ) nas duas empresas.
        self.assertEqual(Operadora.all_objects.filter(cnpj='11.111.111/0001-11').count(), 2)
        self.assertEqual(StatusCRM.all_objects.filter(nome='SEM TRATAMENTO', tipo='Tratamento').count(), 2)
        self.assertEqual(FormaPagamento.all_objects.filter(nome='Boleto').count(), 2)
        self.assertEqual(StatusAgendamento.all_objects.filter(nome='Em rota').count(), 2)

    def test_banco_recusa_o_repetido_na_mesma_empresa(self):
        repetidos = (
            lambda: Operadora.objects.create(nome='Operadora Um'),
            lambda: Operadora.objects.create(nome='Outra', cnpj='11.111.111/0001-11'),
            lambda: FormaPagamento.objects.create(nome='Boleto'),
            lambda: StatusCRM.objects.create(nome='SEM TRATAMENTO', tipo='Tratamento'),
            lambda: StatusAgendamento.objects.create(nome='Em rota'),
        )
        with tenant_context(self.acme):
            for indice, criar in enumerate(repetidos):
                with self.subTest(caso=indice):
                    with self.assertRaises(IntegrityError), transaction.atomic():
                        criar()
            # Mesmo nome com outro tipo, e operadoras sem CNPJ, não conflitam.
            StatusCRM.objects.create(nome='SEM TRATAMENTO', tipo='Esteira')
            Operadora.objects.create(nome='Sem CNPJ 1')
            Operadora.objects.create(nome='Sem CNPJ 2')

    def test_api_recusa_o_repetido_com_400(self):
        casos = (
            ('/api/crm/operadoras/', {'nome': 'Operadora Um'}, 'nome'),
            ('/api/crm/operadoras/', {'nome': 'Outra', 'cnpj': '11.111.111/0001-11'}, 'cnpj'),
            ('/api/crm/formas-pagamento/', {'nome': 'Boleto'}, 'nome'),
            ('/api/crm/status/', {'nome': 'SEM TRATAMENTO', 'tipo': 'Tratamento'}, 'nome'),
            ('/api/crm/status-agendamento/', {'nome': 'Em rota'}, 'nome'),
        )
        for rota, dados, campo in casos:
            with self.subTest(rota=rota, dados=dados):
                resposta = self.client.post(rota, dados, **self._json(self.gestor_acme))
                self.assertEqual(resposta.status_code, 400, resposta.content)
                self.assertIn(campo, resposta.json())

    def test_api_aceita_na_empresa_o_nome_que_ja_existe_em_outra(self):
        with tenant_context(self.globex):
            Operadora.objects.create(nome='Só da Globex', cnpj='22.222.222/0001-22')
        resposta = self.client.post(
            '/api/crm/operadoras/',
            {'nome': 'Só da Globex', 'cnpj': '22.222.222/0001-22'},
            **self._json(self.gestor_acme),
        )
        self.assertEqual(resposta.status_code, 201, resposta.content)

    def test_api_grava_cnpj_em_branco_como_nulo(self):
        for nome in ('Sem CNPJ 1', 'Sem CNPJ 2'):
            resposta = self.client.post(
                '/api/crm/operadoras/', {'nome': nome, 'cnpj': ''}, **self._json(self.gestor_acme)
            )
            self.assertEqual(resposta.status_code, 201, resposta.content)
        self.assertEqual(
            list(Operadora.all_objects.filter(nome__startswith='Sem CNPJ').values_list('cnpj', flat=True)),
            [None, None],
        )

    # --- Rotas: saíram da contenção e exigem empresa ---

    def test_rotas_exigem_empresa_e_recusam_usuario_de_outra(self):
        for rota in ROTAS_DE_CATALOGO:
            with self.subTest(rota=rota):
                sem_slug = self.client.get(rota, **_bearer(self.gestor_acme))
                self.assertEqual(sem_slug.status_code, 400)
                self.assertEqual(sem_slug.json()['code'], 'tenant_required')
                alheia = self.client.get(rota, **self._cab(self.gestor_acme, 'globex'))
                self.assertEqual(alheia.status_code, 403)
                self.assertNotEqual(alheia.json().get('code'), 'module_unavailable')

    def test_api_lista_so_o_catalogo_da_empresa(self):
        for rota, modelo in zip(ROTAS_DE_CATALOGO, MODELOS_DE_CATALOGO):
            with self.subTest(rota=rota):
                itens = _itens(self.client.get(rota, **self._cab(self.gestor_acme)))
                ids = {item['id'] for item in itens}
                self.assertEqual(
                    ids, set(modelo.all_objects.filter(empresa=self.acme).values_list('pk', flat=True))
                )
                self.assertIn(self.da_acme[modelo].pk, ids)
                self.assertNotIn(self.da_globex[modelo].pk, ids)
                self.assertTrue(all('empresa' not in item for item in itens))

    def test_listas_escondem_os_inativos_a_menos_que_sejam_pedidos(self):
        # A tela de cadastros pede os inativos para poder reativá-los; as telas de
        # venda continuam recebendo só o que está em uso.
        with tenant_context(self.acme):
            Operadora.objects.create(nome='Aposentada', ativo=False)
            FormaPagamento.objects.create(nome='Cheque', ativo=False)
        with tenant_context(self.globex):
            Operadora.objects.create(nome='Inativa da Globex', ativo=False)
            FormaPagamento.objects.create(nome='Inativa da Globex', ativo=False)

        casos = (
            ('/api/crm/operadoras/', ['Operadora Um'], ['Aposentada', 'Operadora Um']),
            ('/api/crm/formas-pagamento/', ['Boleto'], ['Boleto', 'Cheque']),
        )
        for rota, so_ativos, todos in casos:
            with self.subTest(rota=rota):
                # Compara só os nomes deste teste: a Acme nasce com formas copiadas da Matriz.
                def nomes(url):
                    itens = _itens(self.client.get(url, **self._cab(self.gestor_acme)))
                    return [item['nome'] for item in itens if item['nome'] in todos]

                self.assertEqual(nomes(rota), so_ativos)
                self.assertEqual(nomes(f'{rota}?incluir_inativos=1'), todos)
                self.assertEqual(nomes(f'{rota}?incluir_inativos=true'), todos)
                self.assertEqual(nomes(f'{rota}?incluir_inativos=0'), so_ativos)

    def test_api_nao_entrega_altera_nem_exclui_registro_de_outra_empresa(self):
        for rota, modelo in zip(ROTAS_DE_CATALOGO, MODELOS_DE_CATALOGO):
            alheio = f'{rota}{self.da_globex[modelo].pk}/'
            for metodo in ('get', 'patch', 'put', 'delete'):
                with self.subTest(rota=rota, metodo=metodo):
                    # Superusuário: a recusa não vem de permissão, vem do isolamento.
                    resposta = getattr(self.client, metodo)(
                        alheio, {'nome': 'Tomado'}, **self._json(self.superusuario_acme)
                    )
                    self.assertEqual(resposta.status_code, 404)
            with self.subTest(rota=rota, metodo='registro próprio'):
                proprio = self.client.get(
                    f'{rota}{self.da_acme[modelo].pk}/', **self._cab(self.superusuario_acme)
                )
                self.assertEqual(proprio.status_code, 200)
            self.assertNotEqual(modelo.all_objects.get(pk=self.da_globex[modelo].pk).nome, 'Tomado')

    # --- Quem monta o catálogo ---

    def test_gestor_sem_grupo_monta_o_catalogo_da_propria_empresa(self):
        self.assertFalse(self.gestor_acme.groups.exists())
        json_ = self._json(self.gestor_acme)

        def criar(rota, modelo, dados):
            # "empresa" no corpo é ignorada: vale a empresa da requisição.
            resposta = self.client.post(rota, {**dados, 'empresa': self.globex.pk}, **json_)
            self.assertEqual(resposta.status_code, 201, resposta.content)
            registro = modelo.all_objects.get(pk=resposta.json()['id'])
            self.assertEqual(registro.empresa, self.acme)
            return registro

        operadora = criar('/api/crm/operadoras/', Operadora, {'nome': 'Operadora Dois'})
        criar('/api/crm/planos/', Plano, {'nome': '1 Giga', 'valor': '150.00', 'operadora': operadora.pk})
        criar('/api/crm/formas-pagamento/', FormaPagamento, {'nome': 'Cartão'})
        status = criar('/api/crm/status/', StatusCRM, {'nome': 'CADASTRADA', 'tipo': 'Tratamento'})
        motivo = criar('/api/crm/motivos-pendencia/', MotivoPendencia,
                       {'nome': 'Sem viabilidade', 'tipo_pendencia': 'Técnica'})
        criar('/api/crm/status-agendamento/', StatusAgendamento, {'nome': 'Reagendado'})

        # As rotas de detalhe com permissão por grupo também atendem o gestor.
        editar = self.client.patch(f'/api/crm/status/{status.pk}/', {'cor': '#123456'}, **json_)
        self.assertEqual(editar.status_code, 200, editar.content)
        editar = self.client.patch(f'/api/crm/operadoras/{operadora.pk}/', {'ativo': False}, **json_)
        self.assertEqual(editar.status_code, 200, editar.content)
        excluir = self.client.delete(f'/api/crm/motivos-pendencia/{motivo.pk}/', **json_)
        self.assertEqual(excluir.status_code, 204)

    def test_quem_nao_administra_a_empresa_segue_as_permissoes_por_grupo(self):
        json_ = self._json(self.vendedor_acme)
        nova = {'nome': 'Operadora Três'}
        self.assertEqual(self.client.get('/api/crm/operadoras/', **json_).status_code, 403)
        self.assertEqual(self.client.post('/api/crm/operadoras/', nova, **json_).status_code, 403)
        rota_status = f'/api/crm/status/{self.da_acme[StatusCRM].pk}/'
        self.assertEqual(self.client.delete(rota_status, **json_).status_code, 403)
        # Sem perfil de gestão, a lista de status vem vazia (regra herdada).
        self.assertEqual(_itens(self.client.get('/api/crm/status/', **json_)), [])

        self.vendedor_acme.user_permissions.add(
            *Permission.objects.filter(codename__in=('view_operadora', 'add_operadora'))
        )
        json_ = self._json(Usuario.objects.get(pk=self.vendedor_acme.pk))
        self.assertEqual(self.client.get('/api/crm/operadoras/', **json_).status_code, 200)
        self.assertEqual(self.client.post('/api/crm/operadoras/', nova, **json_).status_code, 201)

    def _novos_registros(self):
        """Dados válidos para criar um registro em cada catálogo da Acme."""
        return {
            Operadora: {'nome': 'Operadora Três'},
            Plano: {'nome': '1 Giga', 'valor': '150.00', 'operadora': self.da_acme[Operadora].pk},
            FormaPagamento: {'nome': 'Cartão'},
            StatusCRM: {'nome': 'CADASTRADA', 'tipo': 'Tratamento'},
            MotivoPendencia: {'nome': 'Sem viabilidade', 'tipo_pendencia': 'Técnica'},
            StatusAgendamento: {'nome': 'Reagendado'},
        }

    def test_quem_nao_administra_a_empresa_nao_altera_catalogo_algum(self):
        json_ = self._json(self.vendedor_acme)
        novos = self._novos_registros()
        for rota, modelo in zip(ROTAS_DE_CATALOGO, MODELOS_DE_CATALOGO):
            detalhe = f'{rota}{self.da_acme[modelo].pk}/'
            tentativas = (
                ('post', rota, novos[modelo]),
                ('put', detalhe, novos[modelo]),
                ('patch', detalhe, {'nome': 'Alterado'}),
                ('delete', detalhe, None),
            )
            registros = modelo.all_objects.filter(empresa=self.acme).order_by('pk').values_list('pk', 'nome')
            antes = list(registros)
            for metodo, alvo, dados in tentativas:
                with self.subTest(rota=rota, metodo=metodo):
                    resposta = getattr(self.client, metodo)(alvo, dados, **json_)
                    self.assertEqual(resposta.status_code, 403, resposta.content)
            with self.subTest(rota=rota, conferencia='nada mudou'):
                self.assertIn((self.da_acme[modelo].pk, self.da_acme[modelo].nome), antes)
                self.assertEqual(list(registros.all()), antes)
        # A exclusão de plano é uma inativação: também não aconteceu.
        self.assertTrue(Plano.all_objects.get(pk=self.da_acme[Plano].pk).ativo)

    def test_usuario_comum_da_matriz_tambem_nao_altera_o_catalogo(self):
        resposta = self.client.post(
            '/api/crm/formas-pagamento/', {'nome': 'Cartão'},
            **self._json(self.usuario_matriz, MATRIZ_SLUG),
        )
        self.assertEqual(resposta.status_code, 403, resposta.content)

    def test_quem_nao_administra_a_empresa_continua_lendo_o_que_a_venda_consulta(self):
        cab = self._cab(self.vendedor_acme)
        for modelo in (Plano, FormaPagamento, MotivoPendencia, StatusAgendamento):
            rota = ROTAS_DE_CATALOGO[MODELOS_DE_CATALOGO.index(modelo)]
            with self.subTest(rota=rota):
                ids = {item['id'] for item in _itens(self.client.get(rota, **cab))}
                self.assertIn(self.da_acme[modelo].pk, ids)
                self.assertEqual(
                    ids, set(modelo.all_objects.filter(empresa=self.acme).values_list('pk', flat=True))
                )
        for modelo in (Plano, FormaPagamento, StatusAgendamento):
            rota = ROTAS_DE_CATALOGO[MODELOS_DE_CATALOGO.index(modelo)]
            with self.subTest(rota=rota, detalhe=True):
                resposta = self.client.get(f'{rota}{self.da_acme[modelo].pk}/', **cab)
                self.assertEqual(resposta.status_code, 200, resposta.content)

    def test_permissao_do_grupo_libera_so_a_escrita_concedida(self):
        self.vendedor_acme.user_permissions.add(
            Permission.objects.get(codename='change_plano', content_type__app_label='crm_app')
        )
        json_ = self._json(Usuario.objects.get(pk=self.vendedor_acme.pk))
        rota_plano = f'/api/crm/planos/{self.da_acme[Plano].pk}/'

        editar = self.client.patch(rota_plano, {'nome': '600 Mega'}, **json_)
        self.assertEqual(editar.status_code, 200, editar.content)
        self.assertEqual(Plano.all_objects.get(pk=self.da_acme[Plano].pk).nome, '600 Mega')
        # Alterar não é criar nem excluir, e a permissão de um catálogo não vale para outro.
        novos = self._novos_registros()
        self.assertEqual(self.client.post('/api/crm/planos/', novos[Plano], **json_).status_code, 403)
        self.assertEqual(self.client.delete(rota_plano, **json_).status_code, 403)
        rota_forma = f'/api/crm/formas-pagamento/{self.da_acme[FormaPagamento].pk}/'
        self.assertEqual(self.client.patch(rota_forma, {'nome': 'Pix'}, **json_).status_code, 403)

    def test_toda_rota_de_catalogo_controla_a_escrita(self):
        """Uma rota sem ``resource_name`` ou com outra permissão reabriria a escrita."""
        for rota in ROTAS_DE_CATALOGO:
            for caminho in (rota, f'{rota}1/'):
                with self.subTest(caminho=caminho):
                    view = resolve(caminho).func.view_class
                    self.assertTrue(getattr(view, 'resource_name', None))
                    self.assertTrue(view.permission_classes)
                    for permissao in view.permission_classes:
                        self.assertTrue(issubclass(permissao, CatalogoDaEmpresa), permissao)

    # --- Referências entre catálogos, vendas e usuários ---

    def test_plano_so_aceita_operadora_da_propria_empresa(self):
        dados = {'nome': '1 Giga', 'valor': '150.00', 'operadora': self.da_globex[Operadora].pk}
        resposta = self.client.post('/api/crm/planos/', dados, **self._json(self.gestor_acme))
        self.assertEqual(resposta.status_code, 400)
        self.assertIn('operadora', resposta.json())
        mover = self.client.patch(
            f'/api/crm/planos/{self.da_acme[Plano].pk}/',
            {'operadora': self.da_globex[Operadora].pk},
            **self._json(self.gestor_acme),
        )
        self.assertEqual(mover.status_code, 400)
        self.assertEqual(
            Plano.all_objects.get(pk=self.da_acme[Plano].pk).operadora, self.da_acme[Operadora]
        )

    def test_venda_nova_so_aceita_o_catalogo_da_propria_empresa(self):
        json_ = self._json(self.gestor_acme)
        proprios = {
            **DADOS_DA_VENDA,
            'plano': self.da_acme[Plano].pk,
            'forma_pagamento': self.da_acme[FormaPagamento].pk,
        }
        for campo, modelo in (('plano', Plano), ('forma_pagamento', FormaPagamento)):
            with self.subTest(campo=campo):
                dados = {**proprios, campo: self.da_globex[modelo].pk}
                resposta = self.client.post('/api/crm/vendas/', dados, **json_)
                self.assertEqual(resposta.status_code, 400, resposta.content)
                self.assertIn(campo, resposta.json())
        self.assertFalse(Venda.all_objects.filter(empresa=self.acme).exists())

        resposta = self.client.post('/api/crm/vendas/', proprios, **json_)
        self.assertEqual(resposta.status_code, 201, resposta.content)
        venda = Venda.all_objects.get(empresa=self.acme)
        self.assertEqual(venda.plano, self.da_acme[Plano])
        self.assertEqual(venda.forma_pagamento, self.da_acme[FormaPagamento])
        # O status inicial é o "SEM TRATAMENTO" da Acme, não o homônimo da Globex.
        self.assertEqual(venda.status_tratamento, self.da_acme[StatusCRM])

    def test_edicao_da_venda_so_aceita_o_catalogo_da_propria_empresa(self):
        venda = self._venda_da_acme()
        rota = f'/api/crm/vendas/{venda.pk}/'
        json_ = self._json(self.superusuario_acme)
        for campo, modelo in CATALOGOS_DA_VENDA:
            with self.subTest(campo=campo):
                resposta = self.client.patch(rota, {campo: self.da_globex[modelo].pk}, **json_)
                self.assertEqual(resposta.status_code, 400, resposta.content)
                self.assertIn(campo, resposta.json())
        venda = Venda.all_objects.get(pk=venda.pk)
        for campo, _modelo in CATALOGOS_DA_VENDA:
            self.assertIsNone(getattr(venda, f'{campo}_id'), campo)

        proprios = {campo: self.da_acme[modelo].pk for campo, modelo in CATALOGOS_DA_VENDA}
        resposta = self.client.patch(rota, proprios, **json_)
        self.assertEqual(resposta.status_code, 200, resposta.content)
        venda = Venda.all_objects.get(pk=venda.pk)
        for campo, modelo in CATALOGOS_DA_VENDA:
            self.assertEqual(getattr(venda, campo), self.da_acme[modelo], campo)

    def test_venda_nao_muda_de_empresa_pela_api(self):
        venda = self._venda_da_acme()
        resposta = self.client.patch(
            f'/api/crm/vendas/{venda.pk}/',
            {'empresa': self.globex.pk, 'observacoes': 'tentativa'},
            **self._json(self.superusuario_acme),
        )
        self.assertEqual(resposta.status_code, 200, resposta.content)
        venda = Venda.all_objects.get(pk=venda.pk)
        self.assertEqual(venda.empresa, self.acme)
        self.assertEqual(venda.observacoes, 'tentativa')

    def test_finalizar_auditoria_so_aceita_o_catalogo_da_propria_empresa(self):
        venda = self._venda_da_acme()
        rota = f'/api/crm/vendas/{venda.pk}/finalizar_auditoria/'
        json_ = self._json(self.superusuario_acme)
        status_da_acme = self.da_acme[StatusCRM].pk
        tentativas = [
            {'status': status_da_acme, 'dados_atualizados': {campo: self.da_globex[modelo].pk}}
            for campo, modelo in (('plano', Plano), ('forma_pagamento', FormaPagamento))
        ]
        tentativas.append({'status': self.da_globex[StatusCRM].pk})
        for dados in tentativas:
            with self.subTest(dados=dados):
                self.assertEqual(self.client.post(rota, dados, **json_).status_code, 400)
        venda = Venda.all_objects.get(pk=venda.pk)
        self.assertEqual((venda.plano_id, venda.forma_pagamento_id, venda.status_tratamento_id),
                         (None, None, None))

        proprios = {'plano': self.da_acme[Plano].pk, 'forma_pagamento': self.da_acme[FormaPagamento].pk}
        resposta = self.client.post(rota, {'status': status_da_acme, 'dados_atualizados': proprios}, **json_)
        self.assertEqual(resposta.status_code, 200, resposta.content)
        venda = Venda.all_objects.get(pk=venda.pk)
        self.assertEqual(venda.plano, self.da_acme[Plano])
        self.assertEqual(venda.forma_pagamento, self.da_acme[FormaPagamento])
        self.assertEqual(venda.status_tratamento, self.da_acme[StatusCRM])

    def test_reemissao_usa_o_status_agendado_da_empresa_da_venda(self):
        agendado = {}
        for empresa in (self.matriz, self.acme, self.globex):
            with tenant_context(empresa):
                agendado[empresa.pk] = StatusCRM.objects.create(nome='AGENDADO', tipo='Esteira')
        venda = self._venda_da_acme()
        # Admin da Diretoria: escopo global, com um "AGENDADO" em cada empresa.
        with escopo_global():
            venda = Venda.objects.get(pk=venda.pk)
            venda.reemissao = True
            venda.save()
        self.assertEqual(Venda.all_objects.get(pk=venda.pk).status_esteira, agendado[self.acme.pk])

    def test_usuario_so_recebe_operadoras_da_propria_empresa(self):
        rota = f'/api/usuarios/{self.vendedor_acme.pk}/'
        json_ = self._json(self.gestor_acme)
        alheia = self.client.patch(rota, {'operadoras_permitidas': [self.da_globex[Operadora].pk]}, **json_)
        self.assertEqual(alheia.status_code, 400, alheia.content)
        self.assertIn('operadoras_permitidas', alheia.json())
        propria = self.client.patch(rota, {'operadoras_permitidas': [self.da_acme[Operadora].pk]}, **json_)
        self.assertEqual(propria.status_code, 200, propria.content)
        with tenant_context(self.acme):
            self.assertEqual(list(self.vendedor_acme.operadoras_permitidas.all()), [self.da_acme[Operadora]])

        disponiveis = self.client.get('/api/usuarios/operadoras-disponiveis/', **self._cab(self.gestor_acme))
        self.assertEqual(disponiveis.json(), [{'id': self.da_acme[Operadora].pk, 'nome': 'Operadora Um'}])

    # --- Comissionamento: módulo herdado, só a Matriz grava nele ---

    def _comissao_gravada(self, plano_id):
        return (
            RegraComissaoFaixaPlano.objects.filter(plano_id=plano_id).exists(),
            ComissaoOperadora.objects.filter(plano_id=plano_id).exists(),
            PlanoValoresComissao.objects.filter(plano_id=plano_id).exists(),
        )

    def test_plano_de_outra_empresa_nao_grava_no_comissionamento(self):
        RegraComissaoFaixa.objects.create(perfil='Vendedor', faixa_nome='Faixa 1')
        json_ = self._json(self.gestor_acme)
        base = {'valor': '99.90', 'operadora': self.da_acme[Operadora].pk}
        recusados = (
            ('recebimento_operadora_base', '50.00'),
            ('usa_comissao_cidade_especial', True),
            ('valor_pap_cidade_especial', '10.00'),
            ('valor_cnpj_cidade_especial', '10.00'),
        )
        for campo, valor in recusados:
            with self.subTest(campo=campo):
                dados = {**base, 'nome': 'Com comissão', campo: valor}
                resposta = self.client.post('/api/crm/planos/', dados, **json_)
                self.assertEqual(resposta.status_code, 400, resposta.content)
                self.assertIn(campo, resposta.json())
                editar = self.client.patch(
                    f'/api/crm/planos/{self.da_acme[Plano].pk}/', {campo: valor}, **json_
                )
                self.assertEqual(editar.status_code, 400, editar.content)
        self.assertFalse(Plano.all_objects.filter(nome='Com comissão').exists())

        # Sem esses campos — ou com eles vazios — o plano é gravado e nada é propagado.
        vazios = {'recebimento_operadora_base': None, 'usa_comissao_cidade_especial': False}
        resposta = self.client.post('/api/crm/planos/', {**base, 'nome': '1 Giga', **vazios}, **json_)
        self.assertEqual(resposta.status_code, 201, resposta.content)
        plano_id = resposta.json()['id']
        editar = self.client.patch(f'/api/crm/planos/{plano_id}/', {'nome': '1 Giga Plus'}, **json_)
        self.assertEqual(editar.status_code, 200, editar.content)
        self.assertEqual(self._comissao_gravada(plano_id), (False, False, False))

    def test_plano_da_matriz_continua_propagando_a_comissao(self):
        faixa = RegraComissaoFaixa.objects.create(perfil='Vendedor', faixa_nome='Faixa 1')
        with tenant_context(self.matriz):
            operadora = Operadora.objects.create(nome='Operadora da Matriz')
        dados = {
            'nome': '500 Mega', 'valor': '99.90', 'operadora': operadora.pk,
            'recebimento_operadora_base': '50.00',
            'usa_comissao_cidade_especial': True, 'valor_pap_cidade_especial': '10.00',
        }
        # Quem cadastra planos na Matriz sem administrá-la tem a permissão no grupo.
        self.usuario_matriz.user_permissions.add(
            Permission.objects.get(codename='add_plano', content_type__app_label='crm_app')
        )
        autor = Usuario.objects.get(pk=self.usuario_matriz.pk)
        resposta = self.client.post('/api/crm/planos/', dados, **self._json(autor, MATRIZ_SLUG))
        self.assertEqual(resposta.status_code, 201, resposta.content)
        plano_id = resposta.json()['id']
        self.assertEqual(self._comissao_gravada(plano_id), (True, True, True))
        self.assertTrue(RegraComissaoFaixaPlano.objects.filter(plano_id=plano_id, faixa=faixa).exists())


class ReferenciasEntreEmpresasTests(_CenarioCatalogos):
    """``TenantAwareModel.save`` recusa a chave estrangeira que aponta para outra empresa."""

    def test_referencias_conferidas_na_venda_e_no_plano(self):
        self.assertEqual(
            {campo.name for campo in Venda.referencias_isoladas()},
            {'cliente', 'plano', 'forma_pagamento', 'status_tratamento', 'status_esteira',
             'status_comissionamento', 'motivo_pendencia', 'status_agendamento'},
        )
        self.assertEqual([campo.name for campo in Plano.referencias_isoladas()], ['operadora'])
        self.assertEqual(Operadora.referencias_isoladas(), ())
        self.assertEqual(
            {campo.name for campo in WhatsAppConversation.referencias_isoladas()},
            {'channel', 'venda', 'funil_tratamento'},
        )
        self.assertEqual(
            [campo.name for campo in ConversacaoNota.referencias_isoladas()], ['conversa']
        )

    def test_registro_novo_nao_aponta_para_outra_empresa(self):
        operadora_alheia = self.da_globex[Operadora]
        with tenant_context(self.acme):
            for referencia in ({'operadora': operadora_alheia}, {'operadora_id': operadora_alheia.pk}):
                with self.subTest(referencia=list(referencia)):
                    with self.assertRaises(ReferenciaDeOutraEmpresa):
                        Plano.objects.create(nome='Cruzado', valor=1, **referencia)
        self.assertFalse(Plano.all_objects.filter(nome='Cruzado').exists())

    def test_venda_nao_aponta_para_catalogo_de_outra_empresa(self):
        with tenant_context(self.acme):
            cliente = Cliente.objects.create(nome_razao_social='Cliente', cpf_cnpj='55555555555')
            for campo, modelo in CATALOGOS_DA_VENDA:
                with self.subTest(campo=campo):
                    with self.assertRaises(ReferenciaDeOutraEmpresa):
                        Venda.objects.create(cliente=cliente, **{campo: self.da_globex[modelo]})
            self.assertFalse(Venda.objects.exists())
            Venda.objects.create(
                cliente=cliente, **{campo: self.da_acme[modelo] for campo, modelo in CATALOGOS_DA_VENDA}
            )

    def test_referencia_trocada_depois_da_leitura_e_recusada(self):
        plano = Plano.all_objects.get(pk=self.da_acme[Plano].pk)
        plano.operadora_id = self.da_globex[Operadora].pk
        for argumentos in ({}, {'update_fields': ['operadora']}, {'update_fields': ['operadora_id']}):
            with self.subTest(argumentos=argumentos):
                with self.assertRaises(ReferenciaDeOutraEmpresa):
                    plano.save(**argumentos)
        # Gravando só outro campo, a referência alterada em memória não vai para o banco.
        plano.nome = 'Renomeado'
        plano.save(update_fields=['nome'])
        plano = Plano.all_objects.get(pk=plano.pk)
        self.assertEqual((plano.nome, plano.operadora), ('Renomeado', self.da_acme[Operadora]))

    def test_mudar_o_registro_de_empresa_confere_as_referencias_de_novo(self):
        plano = Plano.all_objects.get(pk=self.da_acme[Plano].pk)
        plano.empresa = self.globex
        with self.assertRaises(ReferenciaDeOutraEmpresa):
            plano.save()

    def test_referencia_que_veio_do_banco_nao_custa_consulta(self):
        plano = Plano.all_objects.get(pk=self.da_acme[Plano].pk)
        plano.nome = 'Renomeado'
        with CaptureQueriesContext(connection) as consultas:
            plano.save()
            plano.save()
        self.assertEqual([c['sql'].split()[0] for c in consultas], ['UPDATE', 'UPDATE'])

    def test_referencia_com_o_objeto_em_memoria_nao_custa_consulta(self):
        operadora = self.da_acme[Operadora]
        with tenant_context(self.acme), CaptureQueriesContext(connection) as consultas:
            Plano.objects.create(nome='Novo', valor=1, operadora=operadora)
        self.assertEqual([c['sql'].split()[0] for c in consultas], ['INSERT'])

    def test_dado_herdado_inconsistente_continua_gravavel(self):
        # update() não passa por save(): simula uma linha que já estava cruzada no banco.
        Plano.all_objects.filter(pk=self.da_acme[Plano].pk).update(operadora=self.da_globex[Operadora])
        plano = Plano.all_objects.get(pk=self.da_acme[Plano].pk)
        plano.nome = 'Renomeado'
        plano.save()
        self.assertEqual(Plano.all_objects.get(pk=plano.pk).nome, 'Renomeado')


class CatalogosIniciaisTests(TestCase):
    """Onboarding: a empresa nova nasce com cópia dos catálogos da esteira da Matriz."""

    @classmethod
    def setUpTestData(cls):
        cls.matriz = ativar_empresa_matriz()
        with tenant_context(cls.matriz):
            StatusCRM.objects.create(nome='AGENDADO', tipo='Esteira', cor='#112233', estado='ABERTO')
            StatusCRM.objects.create(nome='SEM TRATAMENTO', tipo='Tratamento')
            MotivoPendencia.objects.create(nome='Endereço divergente', tipo_pendencia='Cliente')
            FormaPagamento.objects.create(nome='Boleto', aplica_desconto=True)
            FormaPagamento.objects.create(nome='Cheque', ativo=False)
            StatusAgendamento.objects.create(nome='Em rota', ordem=7, cor='#445566')
            StatusAgendamento.objects.create(nome='Fora de uso', ativo=False)
            operadora = Operadora.objects.create(nome='Nio')
            Plano.objects.create(nome='500 Mega', valor=100, operadora=operadora)

    def setUp(self):
        self.addCleanup(clear_current_tenant)

    def _nova_empresa(self):
        nova = Empresa.objects.create(nome='Nova', slug='nova')
        Assinatura.objects.filter(empresa=nova).update(status=Assinatura.Status.ACTIVE)
        return nova

    def test_empresa_nova_nasce_com_os_catalogos_da_esteira(self):
        nova = self._nova_empresa()
        with tenant_context(nova):
            self.assertEqual(
                set(StatusCRM.objects.values_list('nome', 'tipo', 'cor', 'estado')),
                {('AGENDADO', 'Esteira', '#112233', 'ABERTO'),
                 ('SEM TRATAMENTO', 'Tratamento', '#FFFFFF', None)},
            )
            self.assertEqual(
                list(MotivoPendencia.objects.values_list('nome', 'tipo_pendencia')),
                [('Endereço divergente', 'Cliente')],
            )
            # Só os registros ativos são copiados.
            self.assertEqual(list(FormaPagamento.objects.values_list('nome', 'aplica_desconto')),
                             [('Boleto', True)])
            agendamento = StatusAgendamento.objects.filter(nome__in=('Em rota', 'Fora de uso'))
            self.assertEqual(list(agendamento.values_list('nome', 'ordem', 'cor')), [('Em rota', 7, '#445566')])
            # O portfólio comercial é de cada empresa: não é copiado.
            self.assertFalse(Operadora.objects.exists())
            self.assertFalse(Plano.objects.exists())

    def test_a_copia_e_independente_da_matriz(self):
        nova = self._nova_empresa()
        copia = StatusCRM.all_objects.get(empresa=nova, nome='AGENDADO')
        original = StatusCRM.all_objects.get(empresa=self.matriz, nome='AGENDADO')
        self.assertNotEqual(copia.pk, original.pk)
        copia.cor = '#000000'
        copia.save()
        MotivoPendencia.all_objects.filter(empresa=nova).delete()
        self.assertEqual(StatusCRM.all_objects.get(pk=original.pk).cor, '#112233')
        self.assertTrue(MotivoPendencia.all_objects.filter(empresa=self.matriz).exists())

    def test_repetir_a_copia_nao_duplica_e_completa_o_que_falta(self):
        nova = self._nova_empresa()
        self.assertEqual(copiar_catalogos_da_matriz(nova), 0)
        StatusCRM.all_objects.filter(empresa=nova, nome='AGENDADO').delete()
        self.assertEqual(copiar_catalogos_da_matriz(nova), 1)
        self.assertEqual(StatusCRM.all_objects.filter(empresa=nova, nome='AGENDADO').count(), 1)

    def test_a_matriz_nao_copia_de_si_mesma(self):
        antes = StatusCRM.all_objects.count()
        self.assertEqual(copiar_catalogos_da_matriz(self.matriz), 0)
        self.assertEqual(StatusCRM.all_objects.count(), antes)

    def test_empresa_nova_registra_a_primeira_venda(self):
        nova = self._nova_empresa()
        gestor = Usuario.objects.get(empresa=nova)
        json_ = {'content_type': 'application/json', 'HTTP_X_TENANT_SLUG': 'nova', **_bearer(gestor)}

        # O gestor monta o portfólio — pode repetir o nome de uma operadora da Matriz.
        operadora = self.client.post('/api/crm/operadoras/', {'nome': 'Nio'}, **json_)
        self.assertEqual(operadora.status_code, 201, operadora.content)
        plano = self.client.post(
            '/api/crm/planos/',
            {'nome': '500 Mega', 'valor': '99.90', 'operadora': operadora.json()['id']},
            **json_,
        )
        self.assertEqual(plano.status_code, 201, plano.content)
        formas = _itens(self.client.get('/api/crm/formas-pagamento/', **json_))
        self.assertEqual([forma['nome'] for forma in formas], ['Boleto'])

        dados = {**DADOS_DA_VENDA, 'plano': plano.json()['id'], 'forma_pagamento': formas[0]['id']}
        resposta = self.client.post('/api/crm/vendas/', dados, **json_)
        self.assertEqual(resposta.status_code, 201, resposta.content)

        venda = Venda.all_objects.get(empresa=nova)
        self.assertEqual(venda.status_tratamento.nome, 'SEM TRATAMENTO')
        for referencia in (venda.cliente, venda.plano, venda.plano.operadora, venda.forma_pagamento,
                           venda.status_tratamento):
            self.assertEqual(referencia.empresa, nova)
        lista = _itens(self.client.get('/api/crm/vendas/', **json_))
        self.assertEqual([item['id'] for item in lista], [venda.pk])
        # Nada disso aparece para a Matriz.
        with tenant_context(self.matriz):
            self.assertFalse(Venda.objects.exists())
            self.assertEqual(Plano.objects.count(), 1)


class CatalogosPadraoDaMatrizTests(TestCase):
    """A Matriz recebe os registros que as automações herdadas procuram pelo nome."""

    @classmethod
    def setUpTestData(cls):
        cls.matriz = ativar_empresa_matriz()

    def setUp(self):
        self.addCleanup(clear_current_tenant)

    def test_sem_aplicar_so_relata(self):
        itens = semear_catalogos_da_matriz()
        esperado = len(STATUS_PADRAO) + len(FORMAS_DE_PAGAMENTO_PADRAO) + len(MOTIVOS_DE_PENDENCIA_PADRAO)
        self.assertEqual(len(itens), esperado)
        self.assertFalse(any(item.ja_existia for item in itens))
        self.assertFalse(StatusCRM.all_objects.exists())
        self.assertFalse(FormaPagamento.all_objects.exists())
        self.assertFalse(MotivoPendencia.all_objects.exists())

    def test_cria_o_que_as_automacoes_procuram(self):
        semear_catalogos_da_matriz(aplicar=True)
        with tenant_context(self.matriz):
            # As mesmas buscas que o código herdado faz.
            inicial = StatusCRM.objects.get(nome='SEM TRATAMENTO', tipo='Tratamento')
            self.assertEqual(inicial.estado, 'ABERTO')
            self.assertEqual(StatusCRM.objects.get(nome__iexact='CADASTRADA', tipo='Tratamento').estado, 'FECHADO')
            self.assertEqual(StatusCRM.objects.get(nome__icontains='Desist', tipo='Tratamento').estado, 'FECHADO')
            self.assertEqual(StatusCRM.objects.get(nome__icontains='AGENDAD', tipo='Esteira').estado, 'ABERTO')
            self.assertEqual(StatusCRM.objects.get(nome__icontains='PENDEN', tipo='Esteira').nome, 'PENDENCIADA')
            self.assertEqual(StatusCRM.objects.get(nome__iexact='INSTALADA', tipo='Esteira').estado, 'FECHADO')
            self.assertEqual(StatusCRM.objects.get(nome__icontains='CANCELAD', tipo='Esteira').estado, 'FECHADO')
            for nome in ('DRAFT', 'AGUARDANDO PAGAMENTO', 'NÃO CONSTA NA OSAB', 'INSTALADA OUTRO PDV'):
                self.assertTrue(StatusCRM.objects.filter(nome__iexact=nome, tipo='Esteira').exists(), nome)
            for nome in ('PENDENTE', 'PAGO'):
                self.assertTrue(StatusCRM.objects.filter(nome__iexact=nome, tipo='Comissionamento').exists())
            for trecho in ('Boleto', 'Cartão', 'Débito', 'BOLE', 'DACC'):
                self.assertEqual(FormaPagamento.objects.filter(nome__icontains=trecho).count(), 1, trecho)
            self.assertEqual(MotivoPendencia.objects.count(), len(MOTIVOS_DE_PENDENCIA_PADRAO))

    def test_repetir_nao_duplica_nem_altera_o_que_ja_existe(self):
        with tenant_context(self.matriz):
            StatusCRM.objects.create(nome='Agendado', tipo='Esteira', cor='#112233', estado='FECHADO')
        semear_catalogos_da_matriz(aplicar=True)
        total = StatusCRM.all_objects.count()
        self.assertEqual(total, len(STATUS_PADRAO))

        itens = semear_catalogos_da_matriz(aplicar=True)
        self.assertTrue(all(item.ja_existia for item in itens))
        self.assertEqual(StatusCRM.all_objects.count(), total)
        agendado = StatusCRM.all_objects.get(nome__iexact='AGENDADO', tipo='Esteira')
        self.assertEqual((agendado.nome, agendado.cor, agendado.estado), ('Agendado', '#112233', 'FECHADO'))

    def test_empresa_criada_depois_herda_os_padroes(self):
        semear_catalogos_da_matriz(aplicar=True)
        nova = Empresa.objects.create(nome='Nova', slug='nova')
        self.assertEqual(
            set(StatusCRM.all_objects.filter(empresa=nova).values_list('nome', 'tipo', 'estado', 'cor')),
            set(STATUS_PADRAO),
        )
        self.assertEqual(
            set(FormaPagamento.all_objects.filter(empresa=nova).values_list('nome', flat=True)),
            set(FORMAS_DE_PAGAMENTO_PADRAO),
        )
        self.assertEqual(
            set(MotivoPendencia.all_objects.filter(empresa=nova).values_list('nome', 'tipo_pendencia')),
            set(MOTIVOS_DE_PENDENCIA_PADRAO),
        )

    def test_sem_matriz_o_comando_avisa(self):
        Empresa.objects.filter(pk=self.matriz.pk).delete()
        with self.assertRaises(MatrizInexistente):
            semear_catalogos_da_matriz(aplicar=True)
        with self.assertRaises(CommandError):
            call_command('semear_catalogos_matriz', stdout=StringIO())

    def test_o_comando_so_grava_com_aplicar(self):
        saida = StringIO()
        call_command('semear_catalogos_matriz', stdout=saida)
        self.assertIn('CRIARIA|Status|AGENDADO (Esteira, aberto)', saida.getvalue())
        self.assertIn('Nada foi gravado', saida.getvalue())
        self.assertFalse(StatusCRM.all_objects.exists())

        saida = StringIO()
        call_command('semear_catalogos_matriz', '--aplicar', stdout=saida)
        self.assertIn('CRIADO|Forma de pagamento|Boleto', saida.getvalue())
        self.assertEqual(StatusCRM.all_objects.filter(empresa=self.matriz).count(), len(STATUS_PADRAO))


def _consultas_criadas_na_importacao(arvore, modelos):
    """
    Chamadas ``Modelo.objects.<metodo>(...)`` que o módulo executa ao ser importado:
    no corpo do módulo ou de uma classe, em decoradores e em valores padrão de
    argumentos. O que está dentro de função ou lambda roda a cada chamada, e fica de fora.
    """
    achados = []

    def visitar(no):
        if isinstance(no, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda)):
            padroes = [*no.args.defaults, *(valor for valor in no.args.kw_defaults if valor is not None)]
            for filho in (*getattr(no, 'decorator_list', ()), *padroes):
                visitar(filho)
            return
        if isinstance(no, ast.Call):
            alvo = no.func
            if (
                isinstance(alvo, ast.Attribute)
                and isinstance(alvo.value, ast.Attribute)
                and alvo.value.attr == 'objects'
                and isinstance(alvo.value.value, ast.Name)
                and alvo.value.value.id in modelos
            ):
                achados.append((no.lineno, f'{alvo.value.value.id}.objects.{alvo.attr}(...)'))
        for filho in ast.iter_child_nodes(no):
            visitar(filho)

    visitar(arvore)
    return achados


def _todas_as_subclasses(classe):
    for subclasse in classe.__subclasses__():
        yield subclasse
        yield from _todas_as_subclasses(subclasse)


class GuardasDeIsolamentoTests(SimpleTestCase):
    """Varreduras do código que pegam os dois descuidos mais fáceis de cometer com models isolados."""

    def test_a_varredura_reconhece_consulta_criada_na_importacao(self):
        codigo = (
            'class View:\n'
            '    queryset = Plano.objects.filter(ativo=True)\n'          # linha 2: presa à importação
            '    campo = Field(queryset=Plano.objects.all())\n'          # linha 3: idem
            '    manager = Field(queryset=Plano.objects)\n'              # manager: consultado a cada uso
            '    lazy = Field(consulta=lambda: Plano.objects.all())\n'   # lambda: roda a cada chamada
            '    def get_queryset(self, padrao=Plano.objects.none()):\n'  # linha 6: valor padrão
            '        return Plano.objects.all()\n'
            '    outro = Outro.objects.all()\n'                          # model que não é isolado
        )
        achados = _consultas_criadas_na_importacao(ast.parse(codigo), {'Plano'})
        self.assertEqual([linha for linha, _chamada in achados], [2, 3, 6])

    def test_nenhuma_consulta_a_model_isolado_e_criada_na_importacao_do_modulo(self):
        """
        ``queryset = Modelo.objects.filter(...)`` no corpo de uma view ou de um
        serializer é montado na importação, sem empresa no contexto, e fica preso
        ao filtro daquele momento: a view passaria a servir os dados errados.
        """
        isolados = {
            modelo.__name__ for modelo in django_apps.get_models() if issubclass(modelo, TenantAwareModel)
        }
        self.assertGreaterEqual(len(isolados), 9)
        raiz = Path(settings.BASE_DIR).resolve()
        achados = []
        for app in django_apps.get_app_configs():
            pasta = Path(app.path).resolve()
            if raiz not in pasta.parents:
                continue  # pacote de terceiros
            for arquivo in sorted(pasta.rglob('*.py')):
                relativo = arquivo.relative_to(raiz)
                if {'migrations', 'tests'} & set(relativo.parts) or arquivo.name.startswith('test'):
                    continue
                arvore = ast.parse(arquivo.read_text(encoding='utf-8-sig'))
                achados += [
                    f'{relativo}:{linha}  {chamada}'
                    for linha, chamada in _consultas_criadas_na_importacao(arvore, isolados)
                ]
        self.assertEqual(achados, [], 'Monte a consulta em get_queryset(), ou passe o manager.')

    def test_nenhum_serializer_aceita_a_empresa_no_corpo_da_requisicao(self):
        """A empresa de um registro é sempre a do contexto; ``fields = '__all__'`` a tornaria gravável."""
        importlib.import_module(settings.ROOT_URLCONF)  # carrega as views e os serializers dos apps
        conferidos = set()
        for classe in set(_todas_as_subclasses(drf_serializers.ModelSerializer)):
            modelo = getattr(getattr(classe, 'Meta', None), 'model', None)
            if not (isinstance(modelo, type) and issubclass(modelo, TenantAwareModel)):
                continue
            conferidos.add(modelo.__name__)
            with self.subTest(serializer=f'{classe.__module__}.{classe.__name__}'):
                campo = classe().fields.get('empresa')
                self.assertTrue(campo is None or campo.read_only)
        self.assertGreaterEqual(conferidos, {modelo.__name__ for modelo in MODELOS_DE_CATALOGO} | {'Venda', 'Cliente'})

    def test_nenhum_serializer_de_usuario_devolve_senha(self):
        """Senha do usuário e senhas de terceiros (PAP, Br Pronto) entram pela API, mas não saem."""
        importlib.import_module(settings.ROOT_URLCONF)
        conferidos = 0
        for classe in set(_todas_as_subclasses(drf_serializers.ModelSerializer)):
            modelo = getattr(getattr(classe, 'Meta', None), 'model', None)
            if not (isinstance(modelo, type) and issubclass(modelo, Usuario)):
                continue
            conferidos += 1
            campos = classe().fields
            for nome in ('password', 'senha_pap', 'brpronto_senha'):
                with self.subTest(serializer=f'{classe.__module__}.{classe.__name__}', campo=nome):
                    self.assertTrue(nome not in campos or campos[nome].write_only)
        self.assertGreaterEqual(conferidos, 3)


class IsolamentoAnteciparTests(_CenarioDuasEmpresas):
    """Antecipar instalação: config, solicitação e rotas do módulo."""

    MODELOS = (
        AnteciparInstalacaoConfig,
        AnteciparInstalacaoSolicitacao,
    )

    ROTAS = (
        '/api/crm/antecipar-instalacao/config/',
        '/api/crm/antecipar-instalacao/buscar/',
        '/api/crm/antecipar-instalacao/historico/',
        '/api/crm/antecipar-instalacao/historico/exportar/',
    )

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.config_acme = AnteciparInstalacaoConfig.all_objects.create(empresa=cls.acme)
        cls.config_globex = AnteciparInstalacaoConfig.all_objects.create(empresa=cls.globex)
        cls.sol_acme = AnteciparInstalacaoSolicitacao.all_objects.create(
            descricao_solicitacao='A', empresa=cls.acme
        )
        cls.sol_globex = AnteciparInstalacaoSolicitacao.all_objects.create(
            descricao_solicitacao='G', empresa=cls.globex
        )
        cls.pares = (
            (AnteciparInstalacaoConfig, cls.config_acme, cls.config_globex),
            (AnteciparInstalacaoSolicitacao, cls.sol_acme, cls.sol_globex),
        )

    def test_modelos_antecipar_sao_tenant_aware(self):
        for modelo in self.MODELOS:
            with self.subTest(modelo=modelo.__name__):
                self.assertTrue(issubclass(modelo, TenantAwareModel))
                self.assertFalse(modelo._meta.get_field('empresa').null)

    def test_cada_empresa_so_enxerga_os_proprios_registros(self):
        for modelo, da_acme, da_globex in self.pares:
            with self.subTest(modelo=modelo.__name__):
                with tenant_context(self.acme):
                    self.assertTrue(modelo.objects.filter(pk=da_acme.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_globex.pk).exists())
                with tenant_context(self.globex):
                    self.assertTrue(modelo.objects.filter(pk=da_globex.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_acme.pk).exists())

    def test_rotas_migradas_exigem_tenant(self):
        for rota in self.ROTAS:
            with self.subTest(rota=rota):
                self.assertTrue(exige_tenant(rota))
                self.assertFalse(restrita_a_matriz(rota))
        self.assertTrue(exige_tenant('/api/crm/antecipar-instalacao/solicitar/'))
        self.assertTrue(
            exige_tenant('/api/crm/antecipar-instalacao/solicitacao/1/resposta/')
        )

    def test_rotas_sem_slug_retornam_400(self):
        for rota in self.ROTAS:
            with self.subTest(rota=rota):
                resposta = self.client.get(rota, **_bearer(self.usuario_global))
                self.assertEqual(resposta.status_code, 400)
                self.assertEqual(resposta.json()['code'], 'tenant_required')


class IsolamentoGovernancaTests(_CenarioDuasEmpresas):
    """Governança: PAP, motivos, isenção, campanhas, IA, automação, calendário."""

    MODELOS = (
        CredencialRoboPAP,
        MotivoAusencia,
        ConfigIsencaoBoletoVolume,
        CidadeOfertaEspecial,
        Campanha,
        LancamentoFinanceiro,
        PapBoEmUso,
        HistoricoConsultaAutomacaoPAP,
        WhatsAppIaConfig,
        WhatsAppTelefoneSemIa,
        DiaFiscal,
        RegraAutomacao,
    )

    ROTAS = (
        '/api/contas-servico-pap/',
        '/api/presenca/motivos/',
        '/api/presenca/dias-nao-uteis/',
        '/api/crm/config-isencao-boleto-volume/',
        '/api/crm/cidades-oferta-especial/',
        '/api/crm/campanhas/',
        '/api/crm/lancamentos-financeiros/',
        '/api/crm/liberar-pap-bo/',
        '/api/crm/historico-consultas-pap-bo/',
        '/api/crm/whatsapp-ia-config/',
        '/api/crm/whatsapp-telefones-sem-ia/',
        '/api/regras-automacao/',
        '/api/dias-fiscais/',
    )

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        hoje = date.today()
        cls.pap_acme = CredencialRoboPAP.all_objects.create(
            funcao='OUTROS', matricula='PAP-ACME', senha='x', empresa=cls.acme
        )
        cls.pap_globex = CredencialRoboPAP.all_objects.create(
            funcao='OUTROS', matricula='PAP-GLOBEX', senha='x', empresa=cls.globex
        )
        cls.mot_acme = MotivoAusencia.all_objects.create(motivo='Falta Acme', empresa=cls.acme)
        cls.mot_globex = MotivoAusencia.all_objects.create(motivo='Falta Globex', empresa=cls.globex)
        cls.isen_acme = ConfigIsencaoBoletoVolume.all_objects.create(empresa=cls.acme)
        cls.isen_globex = ConfigIsencaoBoletoVolume.all_objects.create(empresa=cls.globex)
        cls.cid_acme = CidadeOfertaEspecial.all_objects.create(
            uf='SP', municipio='Sao Paulo', municipio_normalizado='sao paulo', empresa=cls.acme
        )
        cls.cid_globex = CidadeOfertaEspecial.all_objects.create(
            uf='RJ', municipio='Rio', municipio_normalizado='rio', empresa=cls.globex
        )
        cls.camp_acme = Campanha.all_objects.create(nome='Camp Acme', empresa=cls.acme)
        cls.camp_globex = Campanha.all_objects.create(nome='Camp Globex', empresa=cls.globex)
        cls.lan_acme = LancamentoFinanceiro.all_objects.create(
            usuario=cls.usuario_acme,
            tipo='DESCONTO',
            data=hoje,
            valor=10,
            descricao='A',
            empresa=cls.acme,
        )
        usuario_globex = Usuario.objects.get(empresa=cls.globex)
        cls.lan_globex = LancamentoFinanceiro.all_objects.create(
            usuario=usuario_globex,
            tipo='DESCONTO',
            data=hoje,
            valor=20,
            descricao='G',
            empresa=cls.globex,
        )
        cls.papbo_acme = PapBoEmUso.all_objects.create(
            bo_usuario=cls.usuario_acme, vendedor_telefone='11999990001', empresa=cls.acme
        )
        cls.papbo_globex = PapBoEmUso.all_objects.create(
            bo_usuario=usuario_globex, vendedor_telefone='11999990002', empresa=cls.globex
        )
        cls.hist_acme = HistoricoConsultaAutomacaoPAP.all_objects.create(empresa=cls.acme)
        cls.hist_globex = HistoricoConsultaAutomacaoPAP.all_objects.create(empresa=cls.globex)
        cls.ia_acme = WhatsAppIaConfig.all_objects.create(empresa=cls.acme)
        cls.ia_globex = WhatsAppIaConfig.all_objects.create(empresa=cls.globex)
        cls.tel_acme = WhatsAppTelefoneSemIa.all_objects.create(
            telefone='5511999990001', empresa=cls.acme
        )
        cls.tel_globex = WhatsAppTelefoneSemIa.all_objects.create(
            telefone='5511999990002', empresa=cls.globex
        )
        cls.dia_acme = DiaFiscal.all_objects.create(data=hoje, empresa=cls.acme)
        cls.dia_globex = DiaFiscal.all_objects.create(data=hoje, empresa=cls.globex)
        cls.regra_acme = RegraAutomacao.all_objects.create(nome='R Acme', empresa=cls.acme)
        cls.regra_globex = RegraAutomacao.all_objects.create(nome='R Globex', empresa=cls.globex)
        cls.pares = (
            (CredencialRoboPAP, cls.pap_acme, cls.pap_globex),
            (MotivoAusencia, cls.mot_acme, cls.mot_globex),
            (ConfigIsencaoBoletoVolume, cls.isen_acme, cls.isen_globex),
            (CidadeOfertaEspecial, cls.cid_acme, cls.cid_globex),
            (Campanha, cls.camp_acme, cls.camp_globex),
            (LancamentoFinanceiro, cls.lan_acme, cls.lan_globex),
            (PapBoEmUso, cls.papbo_acme, cls.papbo_globex),
            (HistoricoConsultaAutomacaoPAP, cls.hist_acme, cls.hist_globex),
            (WhatsAppIaConfig, cls.ia_acme, cls.ia_globex),
            (WhatsAppTelefoneSemIa, cls.tel_acme, cls.tel_globex),
            (DiaFiscal, cls.dia_acme, cls.dia_globex),
            (RegraAutomacao, cls.regra_acme, cls.regra_globex),
        )

    def test_modelos_governanca_sao_tenant_aware(self):
        for modelo in self.MODELOS:
            with self.subTest(modelo=modelo.__name__):
                self.assertTrue(issubclass(modelo, TenantAwareModel))
                self.assertFalse(modelo._meta.get_field('empresa').null)

    def test_cada_empresa_so_enxerga_os_proprios_registros(self):
        for modelo, da_acme, da_globex in self.pares:
            with self.subTest(modelo=modelo.__name__):
                with tenant_context(self.acme):
                    self.assertTrue(modelo.objects.filter(pk=da_acme.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_globex.pk).exists())
                with tenant_context(self.globex):
                    self.assertTrue(modelo.objects.filter(pk=da_globex.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_acme.pk).exists())

    def test_rotas_migradas_exigem_tenant(self):
        for rota in self.ROTAS:
            with self.subTest(rota=rota):
                self.assertTrue(exige_tenant(rota))
                self.assertFalse(restrita_a_matriz(rota))

    def test_rotas_sem_slug_retornam_400(self):
        for rota in self.ROTAS:
            with self.subTest(rota=rota):
                resposta = self.client.get(rota, **_bearer(self.usuario_global))
                self.assertEqual(resposta.status_code, 400)
                self.assertEqual(resposta.json()['code'], 'tenant_required')


class IsolamentoControleTtsTests(_CenarioDuasEmpresas):
    """Controle TTS: dias tratados, crédito e cursor PAP."""

    MODELOS = (
        ControleTTDiaTratado,
        ControleTTCreditoUsoDiario,
        ControleTTCreditoCursorPap,
    )

    ROTAS = (
        '/api/crm/controle-tts/',
        '/api/crm/controle-tts/proximo/',
        '/api/crm/controle-tts/tratado/',
    )

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        hoje = date.today()
        cls.tt_acme = ControleTTDiaTratado.all_objects.create(
            matricula_vendedor='TT-ACME', data=hoje, empresa=cls.acme
        )
        cls.tt_globex = ControleTTDiaTratado.all_objects.create(
            matricula_vendedor='TT-GLOBEX', data=hoje, empresa=cls.globex
        )
        cls.cred_acme = ControleTTCreditoUsoDiario.all_objects.create(
            matricula_vendedor='TT-ACME', data=hoje, empresa=cls.acme
        )
        cls.cred_globex = ControleTTCreditoUsoDiario.all_objects.create(
            matricula_vendedor='TT-GLOBEX', data=hoje, empresa=cls.globex
        )
        cls.cur_acme = ControleTTCreditoCursorPap.all_objects.create(
            bo_matricula='BO-ACME', empresa=cls.acme
        )
        cls.cur_globex = ControleTTCreditoCursorPap.all_objects.create(
            bo_matricula='BO-GLOBEX', empresa=cls.globex
        )
        cls.pares = (
            (ControleTTDiaTratado, cls.tt_acme, cls.tt_globex),
            (ControleTTCreditoUsoDiario, cls.cred_acme, cls.cred_globex),
            (ControleTTCreditoCursorPap, cls.cur_acme, cls.cur_globex),
        )

    def test_modelos_controle_tts_sao_tenant_aware(self):
        for modelo in self.MODELOS:
            with self.subTest(modelo=modelo.__name__):
                self.assertTrue(issubclass(modelo, TenantAwareModel))
                self.assertFalse(modelo._meta.get_field('empresa').null)

    def test_cada_empresa_so_enxerga_os_proprios_registros(self):
        for modelo, da_acme, da_globex in self.pares:
            with self.subTest(modelo=modelo.__name__):
                with tenant_context(self.acme):
                    self.assertTrue(modelo.objects.filter(pk=da_acme.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_globex.pk).exists())
                with tenant_context(self.globex):
                    self.assertTrue(modelo.objects.filter(pk=da_globex.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_acme.pk).exists())

    def test_rotas_migradas_exigem_tenant(self):
        for rota in self.ROTAS:
            with self.subTest(rota=rota):
                self.assertTrue(exige_tenant(rota))
                self.assertFalse(restrita_a_matriz(rota))

    def test_rotas_sem_slug_retornam_400(self):
        for rota in self.ROTAS:
            with self.subTest(rota=rota):
                resposta = self.client.get(rota, **_bearer(self.usuario_global))
                self.assertEqual(resposta.status_code, 400)
                self.assertEqual(resposta.json()['code'], 'tenant_required')

    def test_tratado_get_nao_vaza_marcacao_de_outra_empresa(self):
        grupo = Group.objects.get_or_create(name='BackOffice')[0]
        self.usuario_acme.groups.add(grupo)
        resposta = self.client.get(
            '/api/crm/controle-tts/tratado/',
            HTTP_X_TENANT_SLUG=self.acme.slug,
            **_bearer(self.usuario_acme),
        )
        self.assertEqual(resposta.status_code, 200)
        mats = {m['matricula_vendedor'] for m in resposta.json().get('marcacoes', [])}
        self.assertIn('TT-ACME', mats)
        self.assertNotIn('TT-GLOBEX', mats)


class IsolamentoPerformanceTests(_CenarioDuasEmpresas):
    """Painel Performance: regras, logs e rotas do módulo."""

    MODELOS = (
        AgendamentoDisparo,
        LogEnvioPerformance,
    )

    ROTAS = (
        '/api/crm/performance-painel/',
        '/api/crm/performance-painel/exportar/',
        '/api/crm/automacao-performance/',
        '/api/crm/atuacao-campo/',
        '/api/crm/atuacao-campo/diario/',
        '/api/crm/atuacao-campo/exportar/',
        '/api/crm/enviar-imagem-performance/',
        '/api/crm/relatorios/performance-vendas/',
    )

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.ag_acme = AgendamentoDisparo.all_objects.create(
            nome='Perf Acme', tipo='HORARIO', destinatarios='1', empresa=cls.acme
        )
        cls.ag_globex = AgendamentoDisparo.all_objects.create(
            nome='Perf Globex', tipo='HORARIO', destinatarios='1', empresa=cls.globex
        )
        cls.log_acme = LogEnvioPerformance.all_objects.create(
            regra=cls.ag_acme, regra_nome='Perf Acme', sucesso=True, empresa=cls.acme
        )
        cls.log_globex = LogEnvioPerformance.all_objects.create(
            regra=cls.ag_globex, regra_nome='Perf Globex', sucesso=True, empresa=cls.globex
        )
        cls.pares = (
            (AgendamentoDisparo, cls.ag_acme, cls.ag_globex),
            (LogEnvioPerformance, cls.log_acme, cls.log_globex),
        )

    def test_modelos_performance_sao_tenant_aware(self):
        for modelo in self.MODELOS:
            with self.subTest(modelo=modelo.__name__):
                self.assertTrue(issubclass(modelo, TenantAwareModel))
                self.assertFalse(modelo._meta.get_field('empresa').null)

    def test_cada_empresa_so_enxerga_os_proprios_registros(self):
        for modelo, da_acme, da_globex in self.pares:
            with self.subTest(modelo=modelo.__name__):
                with tenant_context(self.acme):
                    self.assertTrue(modelo.objects.filter(pk=da_acme.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_globex.pk).exists())
                with tenant_context(self.globex):
                    self.assertTrue(modelo.objects.filter(pk=da_globex.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_acme.pk).exists())

    def test_rotas_migradas_exigem_tenant(self):
        for rota in self.ROTAS:
            with self.subTest(rota=rota):
                self.assertTrue(exige_tenant(rota))
                self.assertFalse(restrita_a_matriz(rota))
        self.assertTrue(exige_tenant('/api/crm/performance-painel/enviar-whatsapp/'))

    def test_rotas_sem_slug_retornam_400(self):
        for rota in (
            '/api/crm/performance-painel/',
            '/api/crm/atuacao-campo/',
            '/api/crm/enviar-imagem-performance/',
        ):
            with self.subTest(rota=rota):
                resposta = self.client.get(rota, **_bearer(self.usuario_global))
                self.assertEqual(resposta.status_code, 400)
                self.assertEqual(resposta.json()['code'], 'tenant_required')


class IsolamentoBoasVindasTests(_CenarioDuasEmpresas):
    """Boas-vindas: status, envios, mensagens e fila por empresa."""

    MODELOS = (
        StatusBoasVindas,
        BoasVindasEnviado,
        MensagemClienteBoasVindas,
        FilaEnvioBoasVindas,
    )

    ROTAS = (
        '/api/crm/boas-vindas/instalacoes/',
        '/api/crm/boas-vindas/retornos/',
        '/api/crm/boas-vindas/status/',
        '/api/crm/boas-vindas/fila-status/',
        '/api/crm/boas-vindas/agendar/',
        '/api/crm/boas-vindas/enviar/',
    )

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        hoje = date.today()
        agora = timezone.now()
        cls.cliente_acme = Cliente.all_objects.create(
            nome_razao_social='Cli BV Acme', cpf_cnpj='51111111115', empresa=cls.acme
        )
        cls.cliente_globex = Cliente.all_objects.create(
            nome_razao_social='Cli BV Globex', cpf_cnpj='52222222225', empresa=cls.globex
        )
        cls.venda_acme = Venda.all_objects.create(
            cliente=cls.cliente_acme, empresa=cls.acme, vendedor=cls.usuario_acme
        )
        usuario_globex = Usuario.objects.get(empresa=cls.globex)
        cls.venda_globex = Venda.all_objects.create(
            cliente=cls.cliente_globex, empresa=cls.globex, vendedor=usuario_globex
        )
        cls.st_acme = StatusBoasVindas.all_objects.create(
            codigo='OK', nome='OK', empresa=cls.acme
        )
        cls.st_globex = StatusBoasVindas.all_objects.create(
            codigo='OK', nome='OK', empresa=cls.globex
        )
        cls.env_acme = BoasVindasEnviado.all_objects.create(
            telefone='11999990001', venda=cls.venda_acme, empresa=cls.acme
        )
        cls.env_globex = BoasVindasEnviado.all_objects.create(
            telefone='11999990002', venda=cls.venda_globex, empresa=cls.globex
        )
        cls.msg_acme = MensagemClienteBoasVindas.all_objects.create(
            boas_vindas_enviado=cls.env_acme, texto='oi', empresa=cls.acme
        )
        cls.msg_globex = MensagemClienteBoasVindas.all_objects.create(
            boas_vindas_enviado=cls.env_globex, texto='oi', empresa=cls.globex
        )
        cls.fila_acme = FilaEnvioBoasVindas.all_objects.create(
            venda=cls.venda_acme,
            data_instalacao=hoje,
            agendado_para=agora,
            empresa=cls.acme,
        )
        cls.fila_globex = FilaEnvioBoasVindas.all_objects.create(
            venda=cls.venda_globex,
            data_instalacao=hoje,
            agendado_para=agora,
            empresa=cls.globex,
        )
        cls.pares = (
            (StatusBoasVindas, cls.st_acme, cls.st_globex),
            (BoasVindasEnviado, cls.env_acme, cls.env_globex),
            (MensagemClienteBoasVindas, cls.msg_acme, cls.msg_globex),
            (FilaEnvioBoasVindas, cls.fila_acme, cls.fila_globex),
        )

    def test_modelos_boas_vindas_sao_tenant_aware(self):
        for modelo in self.MODELOS:
            with self.subTest(modelo=modelo.__name__):
                self.assertTrue(issubclass(modelo, TenantAwareModel))
                self.assertFalse(modelo._meta.get_field('empresa').null)

    def test_cada_empresa_so_enxerga_os_proprios_registros(self):
        for modelo, da_acme, da_globex in self.pares:
            with self.subTest(modelo=modelo.__name__):
                with tenant_context(self.acme):
                    self.assertTrue(modelo.objects.filter(pk=da_acme.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_globex.pk).exists())
                with tenant_context(self.globex):
                    self.assertTrue(modelo.objects.filter(pk=da_globex.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_acme.pk).exists())

    def test_rotas_migradas_exigem_tenant(self):
        for rota in self.ROTAS:
            with self.subTest(rota=rota):
                self.assertTrue(exige_tenant(rota))
                self.assertFalse(restrita_a_matriz(rota))

    def test_rotas_sem_slug_retornam_400(self):
        for rota in self.ROTAS:
            with self.subTest(rota=rota):
                resposta = self.client.get(rota, **_bearer(self.usuario_global))
                self.assertEqual(resposta.status_code, 400)
                self.assertEqual(resposta.json()['code'], 'tenant_required')


class IsolamentoQualidadeTests(_CenarioDuasEmpresas):
    """Qualidade / FPD / M10: foco, importações FPD, histórico Nio e faturas."""

    MODELOS = (
        QualidadeFocoTratamento,
        SafraM10,
        ContratoM10,
        FaturaM10,
        ImportacaoFPD,
        LogImportacaoFPD,
        HistoricoBuscaFatura,
    )

    ROTAS = (
        '/api/qualidade/dashboard/',
        '/api/qualidade/periodos/',
        '/api/qualidade/faltam-no-crm/',
        '/api/qualidade/cobranca/envios/',
        '/api/bonus-m10/safras/',
        '/api/bonus-m10/dashboard-fpd/',
        '/api/bonus-m10/logs-fpd/',
    )

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        hoje = date.today()
        usuario_globex = Usuario.objects.get(empresa=cls.globex)
        cls.foco_acme = QualidadeFocoTratamento.all_objects.create(
            usuario=cls.usuario_acme, indicador='FPD', empresa=cls.acme
        )
        cls.foco_globex = QualidadeFocoTratamento.all_objects.create(
            usuario=usuario_globex, indicador='FPD', empresa=cls.globex
        )
        cls.safra_acme = SafraM10.all_objects.create(
            mes_referencia=hoje.replace(day=1), empresa=cls.acme
        )
        cls.safra_globex = SafraM10.all_objects.create(
            mes_referencia=hoje.replace(day=1), empresa=cls.globex
        )
        cls.contrato_acme = ContratoM10.all_objects.create(
            numero_contrato='Q-ACME',
            cliente_nome='A',
            data_instalacao=hoje,
            plano_original='P',
            plano_atual='P',
            empresa=cls.acme,
        )
        cls.contrato_globex = ContratoM10.all_objects.create(
            numero_contrato='Q-GLOBEX',
            cliente_nome='G',
            data_instalacao=hoje,
            plano_original='P',
            plano_atual='P',
            empresa=cls.globex,
        )
        cls.fatura_acme = FaturaM10.all_objects.create(
            contrato=cls.contrato_acme,
            numero_fatura=1,
            data_vencimento=hoje,
            empresa=cls.acme,
        )
        cls.fatura_globex = FaturaM10.all_objects.create(
            contrato=cls.contrato_globex,
            numero_fatura=1,
            data_vencimento=hoje,
            empresa=cls.globex,
        )
        cls.imp_acme = ImportacaoFPD.all_objects.create(
            nr_ordem='OS-A',
            id_contrato='C-A',
            nr_fatura='F-A',
            dt_venc_orig=hoje,
            ds_status_fatura='PAGO',
            empresa=cls.acme,
        )
        cls.imp_globex = ImportacaoFPD.all_objects.create(
            nr_ordem='OS-G',
            id_contrato='C-G',
            nr_fatura='F-G',
            dt_venc_orig=hoje,
            ds_status_fatura='PAGO',
            empresa=cls.globex,
        )
        cls.log_acme = LogImportacaoFPD.all_objects.create(
            nome_arquivo='a.xlsx', status='SUCESSO', empresa=cls.acme
        )
        cls.log_globex = LogImportacaoFPD.all_objects.create(
            nome_arquivo='g.xlsx', status='SUCESSO', empresa=cls.globex
        )
        cls.hist_acme = HistoricoBuscaFatura.all_objects.create(
            tipo_busca='MATCH_NOTURNO', status='CONCLUIDA', empresa=cls.acme
        )
        cls.hist_globex = HistoricoBuscaFatura.all_objects.create(
            tipo_busca='MATCH_NOTURNO', status='CONCLUIDA', empresa=cls.globex
        )
        cls.pares = (
            (QualidadeFocoTratamento, cls.foco_acme, cls.foco_globex),
            (SafraM10, cls.safra_acme, cls.safra_globex),
            (ContratoM10, cls.contrato_acme, cls.contrato_globex),
            (FaturaM10, cls.fatura_acme, cls.fatura_globex),
            (ImportacaoFPD, cls.imp_acme, cls.imp_globex),
            (LogImportacaoFPD, cls.log_acme, cls.log_globex),
            (HistoricoBuscaFatura, cls.hist_acme, cls.hist_globex),
        )

    def test_modelos_qualidade_sao_tenant_aware(self):
        for modelo in self.MODELOS:
            with self.subTest(modelo=modelo.__name__):
                self.assertTrue(issubclass(modelo, TenantAwareModel))
                self.assertFalse(modelo._meta.get_field('empresa').null)

    def test_cada_empresa_so_enxerga_os_proprios_registros(self):
        for modelo, da_acme, da_globex in self.pares:
            with self.subTest(modelo=modelo.__name__):
                with tenant_context(self.acme):
                    self.assertTrue(modelo.objects.filter(pk=da_acme.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_globex.pk).exists())
                with tenant_context(self.globex):
                    self.assertTrue(modelo.objects.filter(pk=da_globex.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_acme.pk).exists())

    def test_rotas_migradas_exigem_tenant(self):
        for rota in self.ROTAS:
            with self.subTest(rota=rota):
                self.assertTrue(exige_tenant(rota))
                self.assertFalse(restrita_a_matriz(rota))

    def test_rotas_sem_slug_retornam_400(self):
        for rota in self.ROTAS:
            with self.subTest(rota=rota):
                resposta = self.client.get(rota, **_bearer(self.usuario_global))
                self.assertEqual(resposta.status_code, 400)
                self.assertEqual(resposta.json()['code'], 'tenant_required')


class IsolamentoOndaCDTests(_CenarioDuasEmpresas):
    """Performance, TTs, M10, Importações, Vertical, Apoia/IA/Informa, Presença, PAP."""

    MODELOS = (
        AgendamentoDisparo,
        LogEnvioPerformance,
        ControleTTDiaTratado,
        ControleTTCreditoUsoDiario,
        ControleTTCreditoCursorPap,
        SafraM10,
        ContratoM10,
        ImportacaoOsab,
        ImportacaoChurn,
        CicloPagamento,
        AreaVenda,
        LogImportacaoOSAB,
        LogImportacaoLegado,
        LogImportacaoAgendamento,
        LogImportacaoChurn,
        LogImportacaoDFV,
        LogImportacaoGdpPreco,
        LogImportacaoRecompra,
        CdoiSolicitacao,
        Comunicado,
        FhubApoia,
        DocumentoConhecimentoIA,
        UrlConhecimentoIA,
        MotivoAusencia,
        Presenca,
        CredencialRoboPAP,
    )

    ROTAS = (
        '/api/crm/performance-painel/',
        '/api/crm/controle-tts/',
        '/api/bonus-m10/safras/',
        '/api/crm/import/osab/',
        '/api/crm/importar-dfv/',
        '/api/crm/importar-kml/',
        '/api/crm/logs-osab/',
        '/api/crm/painel-segunda/',
        '/api/crm/estatisticas-bot/',
        '/api/crm/cdoi/listar/',
        '/api/crm/fhub-apoia/list/',
        '/api/crm/conhecimento-ia/list/',
        '/api/crm/comunicados/',
        '/api/presenca/registros/',
        '/api/contas-servico-pap/',
    )

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        hoje = date.today()
        cls.ag_acme = AgendamentoDisparo.all_objects.create(
            nome='Ag Acme', tipo='HORARIO', destinatarios='1', empresa=cls.acme
        )
        cls.ag_globex = AgendamentoDisparo.all_objects.create(
            nome='Ag Globex', tipo='HORARIO', destinatarios='1', empresa=cls.globex
        )
        cls.log_acme = LogEnvioPerformance.all_objects.create(
            regra=cls.ag_acme, regra_nome='Ag Acme', sucesso=True, empresa=cls.acme
        )
        cls.log_globex = LogEnvioPerformance.all_objects.create(
            regra=cls.ag_globex, regra_nome='Ag Globex', sucesso=True, empresa=cls.globex
        )
        cls.tt_acme = ControleTTDiaTratado.all_objects.create(
            matricula_vendedor='TT1', data=hoje, empresa=cls.acme
        )
        cls.tt_globex = ControleTTDiaTratado.all_objects.create(
            matricula_vendedor='TT1', data=hoje, empresa=cls.globex
        )
        cls.cred_acme = ControleTTCreditoUsoDiario.all_objects.create(
            matricula_vendedor='TT1', data=hoje, empresa=cls.acme
        )
        cls.cred_globex = ControleTTCreditoUsoDiario.all_objects.create(
            matricula_vendedor='TT1', data=hoje, empresa=cls.globex
        )
        cls.cur_acme = ControleTTCreditoCursorPap.all_objects.create(
            bo_matricula='BO1', empresa=cls.acme
        )
        cls.cur_globex = ControleTTCreditoCursorPap.all_objects.create(
            bo_matricula='BO1', empresa=cls.globex
        )
        cls.safra_acme = SafraM10.all_objects.create(mes_referencia=hoje.replace(day=1), empresa=cls.acme)
        cls.safra_globex = SafraM10.all_objects.create(mes_referencia=hoje.replace(day=1), empresa=cls.globex)
        cls.contrato_acme = ContratoM10.all_objects.create(
            numero_contrato='C-ACME',
            cliente_nome='A',
            data_instalacao=hoje,
            plano_original='P',
            plano_atual='P',
            empresa=cls.acme,
        )
        cls.contrato_globex = ContratoM10.all_objects.create(
            numero_contrato='C-GLOBEX',
            cliente_nome='G',
            data_instalacao=hoje,
            plano_original='P',
            plano_atual='P',
            empresa=cls.globex,
        )
        cls.osab_acme = ImportacaoOsab.all_objects.create(empresa=cls.acme)
        cls.osab_globex = ImportacaoOsab.all_objects.create(empresa=cls.globex)
        cls.churn_acme = ImportacaoChurn.all_objects.create(numero_pedido='P-ACME', empresa=cls.acme)
        cls.churn_globex = ImportacaoChurn.all_objects.create(numero_pedido='P-GLOBEX', empresa=cls.globex)
        cls.ciclo_acme = CicloPagamento.all_objects.create(contrato='CTR-ACME', empresa=cls.acme)
        cls.ciclo_globex = CicloPagamento.all_objects.create(contrato='CTR-GLOBEX', empresa=cls.globex)
        cls.area_acme = AreaVenda.all_objects.create(nome_kml='KML Acme', empresa=cls.acme)
        cls.area_globex = AreaVenda.all_objects.create(nome_kml='KML Globex', empresa=cls.globex)
        cls.log_osab_acme = LogImportacaoOSAB.all_objects.create(
            nome_arquivo='osab-acme.xlsx', status='SUCESSO', empresa=cls.acme
        )
        cls.log_osab_globex = LogImportacaoOSAB.all_objects.create(
            nome_arquivo='osab-globex.xlsx', status='SUCESSO', empresa=cls.globex
        )
        cls.log_legado_acme = LogImportacaoLegado.all_objects.create(
            nome_arquivo='legado-acme.xlsx', status='SUCESSO', empresa=cls.acme
        )
        cls.log_legado_globex = LogImportacaoLegado.all_objects.create(
            nome_arquivo='legado-globex.xlsx', status='SUCESSO', empresa=cls.globex
        )
        cls.log_ag_acme = LogImportacaoAgendamento.all_objects.create(
            nome_arquivo='ag-acme.xlsx', status='SUCESSO', empresa=cls.acme
        )
        cls.log_ag_globex = LogImportacaoAgendamento.all_objects.create(
            nome_arquivo='ag-globex.xlsx', status='SUCESSO', empresa=cls.globex
        )
        cls.log_churn_acme = LogImportacaoChurn.all_objects.create(
            nome_arquivo='churn-acme.xlsx', tamanho_arquivo=0, status='SUCESSO', empresa=cls.acme
        )
        cls.log_churn_globex = LogImportacaoChurn.all_objects.create(
            nome_arquivo='churn-globex.xlsx', tamanho_arquivo=0, status='SUCESSO', empresa=cls.globex
        )
        cls.log_dfv_acme = LogImportacaoDFV.all_objects.create(
            nome_arquivo='dfv-acme.xlsx', status='SUCESSO', empresa=cls.acme
        )
        cls.log_dfv_globex = LogImportacaoDFV.all_objects.create(
            nome_arquivo='dfv-globex.xlsx', status='SUCESSO', empresa=cls.globex
        )
        cls.log_gdp_acme = LogImportacaoGdpPreco.all_objects.create(
            nome_arquivo='gdp-acme.xlsx', status='SUCESSO', empresa=cls.acme
        )
        cls.log_gdp_globex = LogImportacaoGdpPreco.all_objects.create(
            nome_arquivo='gdp-globex.xlsx', status='SUCESSO', empresa=cls.globex
        )
        cls.log_rec_acme = LogImportacaoRecompra.all_objects.create(
            nome_arquivo='rec-acme.xlsx', status='SUCESSO', empresa=cls.acme
        )
        cls.log_rec_globex = LogImportacaoRecompra.all_objects.create(
            nome_arquivo='rec-globex.xlsx', status='SUCESSO', empresa=cls.globex
        )
        cls.cdoi_acme = CdoiSolicitacao.all_objects.create(
            nome_condominio='Cond Acme',
            nome_sindico='S',
            contato_sindico='11999999999',
            cep='01001000',
            logradouro='Rua A',
            numero='1',
            bairro='B',
            cidade='SP',
            uf='SP',
            infraestrutura_tipo='FTTH',
            criado_por=cls.usuario_acme,
            empresa=cls.acme,
        )
        usuario_globex = Usuario.objects.get(empresa=cls.globex)
        cls.cdoi_globex = CdoiSolicitacao.all_objects.create(
            nome_condominio='Cond Globex',
            nome_sindico='S',
            contato_sindico='11999999998',
            cep='01001000',
            logradouro='Rua B',
            numero='2',
            bairro='B',
            cidade='SP',
            uf='SP',
            infraestrutura_tipo='FTTH',
            criado_por=usuario_globex,
            empresa=cls.globex,
        )
        from datetime import time as time_cls
        from django.core.files.base import ContentFile

        cls.com_acme = Comunicado.all_objects.create(
            titulo='Com Acme',
            mensagem='oi',
            data_programada=hoje,
            hora_programada=time_cls(10, 0),
            empresa=cls.acme,
        )
        cls.com_globex = Comunicado.all_objects.create(
            titulo='Com Globex',
            mensagem='oi',
            data_programada=hoje,
            hora_programada=time_cls(10, 0),
            empresa=cls.globex,
        )
        cls.apoia_acme = FhubApoia.all_objects.create(
            arquivo=ContentFile(b'acme', name='a.pdf'),
            nome_original='a.pdf',
            tipo_arquivo='PDF',
            titulo='Doc Acme',
            empresa=cls.acme,
        )
        cls.apoia_globex = FhubApoia.all_objects.create(
            arquivo=ContentFile(b'globex', name='g.pdf'),
            nome_original='g.pdf',
            tipo_arquivo='PDF',
            titulo='Doc Globex',
            empresa=cls.globex,
        )
        cls.doc_acme = DocumentoConhecimentoIA.all_objects.create(
            arquivo=ContentFile(b'acme', name='a.pdf'),
            nome_original='a.pdf',
            titulo='IA Acme',
            empresa=cls.acme,
        )
        cls.doc_globex = DocumentoConhecimentoIA.all_objects.create(
            arquivo=ContentFile(b'globex', name='g.pdf'),
            nome_original='g.pdf',
            titulo='IA Globex',
            empresa=cls.globex,
        )
        cls.url_acme = UrlConhecimentoIA.all_objects.create(url='https://acme.example', titulo='U Acme', empresa=cls.acme)
        cls.url_globex = UrlConhecimentoIA.all_objects.create(url='https://globex.example', titulo='U Globex', empresa=cls.globex)
        cls.motivo_acme = MotivoAusencia.all_objects.create(motivo='Falta Acme', empresa=cls.acme)
        cls.motivo_globex = MotivoAusencia.all_objects.create(motivo='Falta Globex', empresa=cls.globex)
        cls.pres_acme = Presenca.all_objects.create(
            colaborador=cls.usuario_acme, data=hoje, status=True, empresa=cls.acme
        )
        cls.pres_globex = Presenca.all_objects.create(
            colaborador=usuario_globex, data=hoje, status=True, empresa=cls.globex
        )
        cls.pap_acme = CredencialRoboPAP.all_objects.create(
            funcao='OUTROS', matricula='PAP-ACME', senha='x', empresa=cls.acme
        )
        cls.pap_globex = CredencialRoboPAP.all_objects.create(
            funcao='OUTROS', matricula='PAP-GLOBEX', senha='x', empresa=cls.globex
        )
        cls.pares = (
            (AgendamentoDisparo, cls.ag_acme, cls.ag_globex),
            (LogEnvioPerformance, cls.log_acme, cls.log_globex),
            (ControleTTDiaTratado, cls.tt_acme, cls.tt_globex),
            (ControleTTCreditoUsoDiario, cls.cred_acme, cls.cred_globex),
            (ControleTTCreditoCursorPap, cls.cur_acme, cls.cur_globex),
            (SafraM10, cls.safra_acme, cls.safra_globex),
            (ContratoM10, cls.contrato_acme, cls.contrato_globex),
            (ImportacaoOsab, cls.osab_acme, cls.osab_globex),
            (ImportacaoChurn, cls.churn_acme, cls.churn_globex),
            (CicloPagamento, cls.ciclo_acme, cls.ciclo_globex),
            (AreaVenda, cls.area_acme, cls.area_globex),
            (LogImportacaoOSAB, cls.log_osab_acme, cls.log_osab_globex),
            (LogImportacaoLegado, cls.log_legado_acme, cls.log_legado_globex),
            (LogImportacaoAgendamento, cls.log_ag_acme, cls.log_ag_globex),
            (LogImportacaoChurn, cls.log_churn_acme, cls.log_churn_globex),
            (LogImportacaoDFV, cls.log_dfv_acme, cls.log_dfv_globex),
            (LogImportacaoGdpPreco, cls.log_gdp_acme, cls.log_gdp_globex),
            (LogImportacaoRecompra, cls.log_rec_acme, cls.log_rec_globex),
            (CdoiSolicitacao, cls.cdoi_acme, cls.cdoi_globex),
            (Comunicado, cls.com_acme, cls.com_globex),
            (FhubApoia, cls.apoia_acme, cls.apoia_globex),
            (DocumentoConhecimentoIA, cls.doc_acme, cls.doc_globex),
            (UrlConhecimentoIA, cls.url_acme, cls.url_globex),
            (MotivoAusencia, cls.motivo_acme, cls.motivo_globex),
            (Presenca, cls.pres_acme, cls.pres_globex),
            (CredencialRoboPAP, cls.pap_acme, cls.pap_globex),
        )

    def test_modelos_onda_cd_sao_tenant_aware(self):
        for modelo in self.MODELOS:
            with self.subTest(modelo=modelo.__name__):
                self.assertTrue(issubclass(modelo, TenantAwareModel))
                self.assertFalse(modelo._meta.get_field('empresa').null)

    def test_cada_empresa_so_enxerga_os_proprios_registros(self):
        for modelo, da_acme, da_globex in self.pares:
            with self.subTest(modelo=modelo.__name__):
                with tenant_context(self.acme):
                    self.assertTrue(modelo.objects.filter(pk=da_acme.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_globex.pk).exists())
                with tenant_context(self.globex):
                    self.assertTrue(modelo.objects.filter(pk=da_globex.pk).exists())
                    self.assertFalse(modelo.objects.filter(pk=da_acme.pk).exists())

    def test_rotas_migradas_exigem_tenant(self):
        for rota in self.ROTAS:
            with self.subTest(rota=rota):
                self.assertTrue(exige_tenant(rota))
                self.assertFalse(restrita_a_matriz(rota))

    def test_rotas_sem_slug_retornam_400(self):
        for rota in self.ROTAS:
            with self.subTest(rota=rota):
                resposta = self.client.get(rota, **_bearer(self.usuario_global))
                self.assertEqual(resposta.status_code, 400)
                self.assertEqual(resposta.json()['code'], 'tenant_required')
