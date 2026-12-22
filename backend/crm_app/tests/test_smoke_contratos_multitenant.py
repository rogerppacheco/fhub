"""Smoke test automatizado de contrato, isolamento multi-tenant e RBAC.

Percorre os principais endpoints GET de todos os módulos do Fhub validando:
- Ausência total de erros 500 e de vazamento de stack trace no corpo HTTP;
- Contrato de Diretoria (Tenant A) e RBAC coerente para Vendedor (Tenant A);
- Isolamento estrito entre Tenant A e Tenant B (403 ao cruzar X-Tenant-Slug e
  0 registros vazados quando Tenant B consulta com seu próprio slug);
- Recusa de requisições não autenticadas (401) e sem X-Tenant-Slug (400).
"""
from __future__ import annotations

from datetime import date, time
from decimal import Decimal

from django.contrib.auth.models import Group, Permission
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from billing.models import Assinatura
from billing.services import obter_plano_padrao
from crm_app.models import (
    Campanha,
    Cliente,
    Comunicado,
    EtapaErroAjudaGc,
    FormaPagamento,
    Operadora,
    Plano,
    StatusCRM,
    Venda,
)
from presenca.models import MotivoAusencia
from tenants.models import Empresa
from tenants.utils import tenant_context
from usuarios.models import Perfil, PermissaoPerfil, Usuario


# Endpoints migrados (exigem X-Tenant-Slug) cobertos no smoke de todos os módulos.
ENDPOINTS_MIGRADOS_GET = (
    # Cockpit / Vendas / Catálogos
    '/api/crm/visao-geral/',
    '/api/crm/dashboard-resumo/',
    '/api/crm/vendas/',
    '/api/crm/clientes/',
    '/api/crm/operadoras/',
    '/api/crm/planos/',
    '/api/crm/formas-pagamento/',
    '/api/crm/status/',
    '/api/crm/motivos-pendencia/',
    '/api/crm/status-agendamento/',
    '/api/crm/campanhas/',
    # Auditoria / Esteira
    '/api/crm/auditoria/ligacoes/opcoes/',
    '/api/crm/auditoria/ligacoes/historico/',
    '/api/crm/esteira/config/',
    '/api/crm/etapas-erro-ajuda-gc/',
    # Funil / Atendimento WhatsApp
    '/api/crm/atendimento-whatsapp/conversas/',
    '/api/crm/funil-venda-wpp/tentativas/',
    '/api/crm/mailings/',
    '/api/crm/repescagem-bio/',
    # Comissionamento / Governança
    '/api/crm/comissionamento/',
    '/api/crm/regras-comissao/',
    '/api/crm/regras-comissao-faixa/',
    '/api/crm/comissao-matriz/',
    '/api/crm/grupos-disparo/',
    '/api/regras-automacao/',
    '/api/dias-fiscais/',
    # Performance / Controle TTs
    '/api/crm/performance-painel/',
    '/api/crm/controle-tts/',
    # Boas-vindas / Qualidade / Presença / Bônus M10
    '/api/crm/boas-vindas/status/',
    '/api/crm/boas-vindas/fila-status/',
    '/api/qualidade/dashboard/?mes=2026-12',
    '/api/presenca/motivos/',
    '/api/presenca/registros/',
    '/api/bonus-m10/safras/',
    # CDOI / Informa / Apoia / Conhecimento IA
    '/api/crm/cdoi/listar/',
    '/api/crm/comunicados/',
    '/api/crm/fhub-apoia/list/',
    '/api/crm/conhecimento-ia/list/',
)

# Rotas restritas que nunca devem liberar um Vendedor comum.
ENDPOINTS_RESTRITOS_VENDEDOR = (
    '/api/regras-automacao/',
    '/api/dias-fiscais/',
    '/api/crm/funil-venda-wpp/tentativas/',
    '/api/crm/atendimento-whatsapp/conversas/',
    '/api/crm/esteira/gestao-aproveitamento/',
    '/api/crm/repescagem-bio/',
)


class SmokeContratosMultiTenantRbacTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.empresa_a = Empresa.objects.create(nome='Tenant Alfa', slug='smoke-alfa')
        cls.empresa_b = Empresa.objects.create(nome='Tenant Beta', slug='smoke-beta')
        plano = obter_plano_padrao()
        for empresa in (cls.empresa_a, cls.empresa_b):
            Assinatura.objects.update_or_create(
                empresa=empresa,
                defaults={
                    'plano': plano,
                    'status': Assinatura.Status.ACTIVE,
                    'data_vencimento': timezone.localdate(),
                },
            )

        cls.perfil_dir, _ = Perfil.objects.get_or_create(cod_perfil='DIR_SMOKE', defaults={'nome': 'Diretoria'})
        cls.perfil_vend, _ = Perfil.objects.get_or_create(cod_perfil='VEND_SMOKE', defaults={'nome': 'Vendedor'})
        for recurso in ('clientes', 'regracomissao', 'vendas'):
            PermissaoPerfil.objects.update_or_create(
                perfil=cls.perfil_dir,
                recurso=recurso,
                defaults={'pode_ver': True, 'pode_criar': True, 'pode_editar': True, 'pode_excluir': True},
            )
        cls.grupo_dir, _ = Group.objects.get_or_create(name='Diretoria')
        cls.grupo_dir.permissions.add(
            *Permission.objects.filter(
                content_type__app_label='crm_app',
                codename__in=('view_cliente', 'view_regracomissao', 'view_venda'),
            )
        )
        cls.grupo_vend, _ = Group.objects.get_or_create(name='Vendedor')

        cls.dir_a = Usuario.objects.create_user(
            username='dir_smoke_a',
            password='SenhaSegura123',
            email='dir.a@smoke.test',
            perfil=cls.perfil_dir,
            empresa=cls.empresa_a,
        )
        cls.dir_a.groups.add(cls.grupo_dir)

        cls.vend_a = Usuario.objects.create_user(
            username='vend_smoke_a',
            password='SenhaSegura123',
            email='vend.a@smoke.test',
            perfil=cls.perfil_vend,
            empresa=cls.empresa_a,
        )
        cls.vend_a.groups.add(cls.grupo_vend)

        cls.dir_b = Usuario.objects.create_user(
            username='dir_smoke_b',
            password='SenhaSegura123',
            email='dir.b@smoke.test',
            perfil=cls.perfil_dir,
            empresa=cls.empresa_b,
        )
        cls.dir_b.groups.add(cls.grupo_dir)

        # Semear registros identificáveis apenas no Tenant A para provar ausência de vazamento.
        with tenant_context(cls.empresa_a):
            cls.op_a = Operadora.objects.create(nome='OPERADORA_SEGREDO_ALFA')
            cls.plano_a = Plano.objects.create(
                nome='PLANO_SEGREDO_ALFA',
                valor=Decimal('129.90'),
                operadora=cls.op_a,
            )
            cls.fp_a = FormaPagamento.objects.create(nome='FORMA_SEGREDO_ALFA')
            cls.st_a = StatusCRM.objects.create(nome='STATUS_SEGREDO_ALFA', tipo='Tratamento')
            cls.cliente_a = Cliente.objects.create(
                cpf_cnpj='52998224725',
                nome_razao_social='CLIENTE SEGREDO ALFA',
            )
            cls.venda_a = Venda.objects.create(
                vendedor=cls.vend_a,
                cliente=cls.cliente_a,
                plano=cls.plano_a,
                forma_pagamento=cls.fp_a,
                status_tratamento=cls.st_a,
                ordem_servico='99887766',
                telefone1='31999990001',
                telefone2='31999990002',
            )
            cls.campanha_a = Campanha.objects.create(
                nome='CAMPANHA_SEGREDO_ALFA',
                valor_premio=Decimal('50.00'),
                meta_vendas=5,
                data_inicio=date.today(),
                data_fim=date.today(),
                ativo=True,
            )
            cls.comunicado_a = Comunicado.objects.create(
                titulo='COMUNICADO_SEGREDO_ALFA',
                mensagem='Mensagem interna Alfa',
                data_programada=date.today(),
                hora_programada=time(8, 0),
                criado_por=cls.dir_a,
            )
            cls.etapa_a = EtapaErroAjudaGc.objects.create(
                contexto=EtapaErroAjudaGc.CONTEXTO_AUDITORIA,
                nome='ETAPA_SEGREDO_ALFA',
            )
            cls.motivo_ausencia_a = MotivoAusencia.objects.create(
                motivo='MOTIVO_SEGREDO_ALFA',
            )

    def _client_para(self, user, slug: str | None) -> APIClient:
        client = APIClient()
        if user is not None:
            client.force_authenticate(user=user)
        if slug is not None:
            client.defaults['HTTP_X_TENANT_SLUG'] = slug
        return client

    def test_health_e_ready_publicos(self):
        for url in ('/health/', '/ready/'):
            with self.subTest(url=url):
                resp = self.client.get(url)
                self.assertEqual(resp.status_code, status.HTTP_200_OK)

    def test_diretoria_tenant_a_sem_500_nem_traceback(self):
        client = self._client_para(self.dir_a, self.empresa_a.slug)
        for url in ('/api/me/', '/api/usuarios/', '/api/perfis/', '/api/grupos/', *ENDPOINTS_MIGRADOS_GET):
            with self.subTest(url=url):
                resp = client.get(url)
                self.assertLess(
                    resp.status_code,
                    500,
                    f'Erro 500 inesperado em {url}: {resp.content[:400]!r}',
                )
                self.assertNotEqual(
                    resp.status_code,
                    status.HTTP_404_NOT_FOUND,
                    f'Rota não encontrada em {url}',
                )
                self.assertNotIn(
                    b'Traceback (most recent call last)',
                    resp.content,
                    f'Stack trace exposto em {url}',
                )
                self.assertEqual(
                    resp.status_code,
                    status.HTTP_200_OK,
                    f'Diretoria recebeu {resp.status_code} em {url}: {resp.content[:300]!r}',
                )

    def test_vendedor_tenant_a_rbac_coerente_e_sem_500(self):
        client = self._client_para(self.vend_a, self.empresa_a.slug)
        for url in ENDPOINTS_MIGRADOS_GET:
            with self.subTest(url=url):
                resp = client.get(url)
                self.assertLess(
                    resp.status_code,
                    500,
                    f'Vendedor recebeu 500 em {url}: {resp.content[:400]!r}',
                )
                self.assertIn(
                    resp.status_code,
                    (status.HTTP_200_OK, status.HTTP_403_FORBIDDEN),
                    f'Status inesperado ({resp.status_code}) para Vendedor em {url}: {resp.content[:200]!r}',
                )
                self.assertNotIn(b'Traceback (most recent call last)', resp.content)

        for url in ENDPOINTS_RESTRITOS_VENDEDOR:
            with self.subTest(restrito=url):
                resp = client.get(url)
                self.assertEqual(
                    resp.status_code,
                    status.HTTP_403_FORBIDDEN,
                    f'Vendedor deveria ser bloqueado (403) em {url}, recebeu {resp.status_code}',
                )

    def test_tenant_b_bloqueado_ao_cruzar_slug_do_tenant_a(self):
        client_cruzado = self._client_para(self.dir_b, self.empresa_a.slug)
        for url in ENDPOINTS_MIGRADOS_GET:
            with self.subTest(url=url):
                resp = client_cruzado.get(url)
                self.assertEqual(
                    resp.status_code,
                    status.HTTP_403_FORBIDDEN,
                    f'Tenant B conseguiu acessar {url} com slug do Tenant A ({resp.status_code})',
                )

    def test_tenant_b_com_slug_proprio_nao_enxerga_dados_do_tenant_a(self):
        client_b = self._client_para(self.dir_b, self.empresa_b.slug)
        verificacoes = (
            ('/api/crm/operadoras/', 'OPERADORA_SEGREDO_ALFA'),
            ('/api/crm/planos/', 'PLANO_SEGREDO_ALFA'),
            ('/api/crm/formas-pagamento/', 'FORMA_SEGREDO_ALFA'),
            ('/api/crm/status/', 'STATUS_SEGREDO_ALFA'),
            ('/api/crm/clientes/', 'CLIENTE SEGREDO ALFA'),
            ('/api/crm/vendas/', '99887766'),
            ('/api/crm/campanhas/', 'CAMPANHA_SEGREDO_ALFA'),
            ('/api/crm/comunicados/', 'COMUNICADO_SEGREDO_ALFA'),
            ('/api/crm/etapas-erro-ajuda-gc/', 'ETAPA_SEGREDO_ALFA'),
            ('/api/presenca/motivos/', 'MOTIVO_SEGREDO_ALFA'),
        )
        for url, segredo_alfa in verificacoes:
            with self.subTest(url=url):
                resp = client_b.get(url)
                self.assertEqual(resp.status_code, status.HTTP_200_OK, resp.content[:300])
                self.assertNotIn(
                    segredo_alfa.encode('utf-8'),
                    resp.content,
                    f'VAZAMENTO MULTI-TENANT: Tenant B enxergou {segredo_alfa!r} em {url}',
                )

    def test_rotas_migradas_exigem_tenant_e_autenticacao(self):
        # Sem autenticação (com slug válido) → 401 ou 403
        client_anon = self._client_para(None, self.empresa_a.slug)
        for url in ENDPOINTS_MIGRADOS_GET:
            with self.subTest(anon=url):
                resp = client_anon.get(url)
                self.assertIn(
                    resp.status_code,
                    (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
                    f'Esperado 401/403 sem auth em {url}, recebeu {resp.status_code}',
                )

        # Sem X-Tenant-Slug (autenticado) → 400 tenant_required
        client_sem_slug = self._client_para(self.dir_a, None)
        for url in ENDPOINTS_MIGRADOS_GET:
            with self.subTest(sem_slug=url):
                resp = client_sem_slug.get(url)
                self.assertEqual(
                    resp.status_code,
                    status.HTTP_400_BAD_REQUEST,
                    f'Esperado 400 sem X-Tenant-Slug em {url}, recebeu {resp.status_code}',
                )
                self.assertEqual(resp.json().get('code'), 'tenant_required')
