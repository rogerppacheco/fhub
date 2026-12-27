"""
Resolução do tenant (empresa) de cada requisição.

O slug da empresa chega de duas formas:

- cabeçalho ``X-Tenant-Slug`` (``HTTP_X_TENANT_SLUG``) — forma usada pelo frontend;
- prefixo de URL ``/t/<slug>/...`` — o prefixo é removido de ``request.path_info``
  antes do roteamento, então ``/t/acme/api/crm/vendas/`` é atendida pela rota
  ``/api/crm/vendas/`` no contexto da empresa ``acme``.

Com um slug válido de empresa ativa, a empresa fica em ``request.empresa`` e no
contexto thread-local (``tenants.utils``), de onde o ``TenantManager`` filtra as
consultas. O contexto é sempre limpo ao final da requisição.

Tenant implícito: numa rota de API herdada chamada sem slug, o usuário vinculado a
uma empresa opera sempre dentro dela — a empresa dele vira a da requisição. Sem
isso, bastaria omitir o slug para enxergar dados de todas as empresas, escapar do
paywall ou criar usuários globais. Usuários globais (Diretoria) sem slug seguem
sem tenant e recebem o escopo global, que libera a leitura de todas as empresas —
exceto nas APIs contidas (abaixo), em que operam sobre os dados da Matriz.
Qualquer outra requisição sem empresa (webhooks, links públicos, anônimos) lê e
grava na Empresa Matriz — ver ``tenants.utils``.

Contenção: as rotas herdadas ainda não migradas — e o admin — só atendem a Empresa
Matriz, dona dos dados sem empresa_id (ver ``restrita_a_matriz``).

A empresa do cabeçalho identifica o tenant, mas não autoriza o acesso: conferir
se o usuário autenticado pertence à empresa é responsabilidade da verificação
central de permissões (``tenants.enforcement``).
"""
import re

from django.conf import settings
from django.core.validators import slug_re
from django.http import JsonResponse

from .auth import identificar_usuario
from .matriz import MATRIZ_SLUG, buscar_matriz
from .models import Empresa
from .utils import ativar_escopo_global, eh_usuario_global, limpar_contexto, set_current_tenant

TENANT_HEADER = 'HTTP_X_TENANT_SLUG'
TENANT_URL_RE = re.compile(r'^/t/(?P<slug>[^/]+)(?P<resto>/.*)?$')
SLUG_MAX_LENGTH = Empresa._meta.get_field('slug').max_length

# Rotas que exigem tenant. Qualquer rota nova sob estes prefixos nasce protegida.
PROTECTED_PREFIXES = (
    '/api/',
)

# Rotas públicas: nunca exigem tenant. Um padrão terminado em "/" é prefixo;
# os demais são caminhos exatos.
PUBLIC_PATHS = (
    # Administração global (Diretoria), infraestrutura e arquivos estáticos
    '/admin/',
    '/health/',
    '/api/health/',
    '/ready/',
    '/metrics/',
    '/static/',
    '/media/',
    '/favicon.ico',
    # Autenticação: o login é global, anterior à escolha da empresa
    '/login/',
    '/api/auth/',
    '/api/crm/auth/',
    # Webhooks de provedores externos (não enviam cabeçalho de tenant)
    '/api/crm/webhook-whatsapp/',
    '/api/crm/auditoria/ligacoes/webhook/',
    '/api/crm/auditoria/ligacoes/twilio/twiml/',
    '/api/crm/auditoria/ligacoes/twilio/status/',
    '/api/crm/auditoria/ligacoes/twilio/recording/',
    '/api/billing/webhooks/stripe/',
    # Links públicos enviados a clientes finais
    '/api/crm/prevenda/publica/',
    '/api/crm/publico/confirmacao/',
    '/api/crm/serve-pdf/',
)

# Gestão da plataforma pela equipe do Control Plane (empresas, assinaturas,
# financeiro, suporte e impersonation). Opera sobre todas as empresas, então não
# há tenant a exigir. Não é rota pública: as views exigem autenticação e
# IsPlatformAdmin / IsPlatformSupportOrAdmin.
PLATFORM_PATHS = (
    '/api/plataforma/',
    '/api/platform/',
)

# Rota pública em que, mesmo assim, o usuário da sessão é identificado: o admin
# global da Diretoria precisa do escopo global para enxergar todas as empresas.
ADMIN_PATHS = (
    '/admin/',
)

# APIs herdadas cujos modelos ainda não têm empresa_id. Ficam dispensadas do
# tenant até o módulo ser migrado para TenantAwareModel (Fase 3); a cada módulo
# migrado, o prefixo correspondente sai desta lista e passa a ser protegido.
LEGACY_UNSCOPED_PATHS = (
    '/api/usuarios/',
    '/api/me/',
    '/api/perfis/',
    '/api/grupos/',
    '/api/permissoes/',
    '/api/recursos/',
    '/api/gestao-acessos/',
    '/api/whatsapp/',
    '/api/crm/',
    '/api/osab/',
    '/api/relatorios/',
    '/api/core/',
)

# Rotas já migradas que ficam debaixo de um prefixo ainda dispensado acima: saíram
# da dispensa e exigem tenant, mesmo com o restante do prefixo herdado. Quando o
# prefixo inteiro for migrado, ele sai de LEGACY_UNSCOPED_PATHS e as entradas
# daqui deixam de ser necessárias.
MIGRATED_PATHS = (
    '/api/crm/clientes/',               # crm_app.Cliente
    '/api/crm/vendas/',                 # crm_app.Venda (+ enviar-boas-vindas, actions)
    '/api/crm/duplicar-venda/',         # Reemissão (crm_vendas)
    '/api/crm/dashboard-resumo/',       # Dashboard CRM Vendas
    '/api/crm/visao-geral/',            # Cockpit executivo/operacional da Home do tenant
    '/api/crm/planos/',                 # Catálogo plano (form venda)
    '/api/crm/formas-pagamento/',       # Catálogo pagamento
    '/api/crm/status/',                 # StatusCRM
    '/api/crm/motivos-pendencia/',      # MotivoPendencia
    '/api/crm/status-agendamento/',     # StatusAgendamento
    '/api/crm/viacep/',                 # Proxy ViaCEP (form endereço)
    '/api/crm/verificar-zap/',          # Verificação WhatsApp (UI vendas)
    '/api/crm/whatsapp/verificar/',     # Alias verificar WhatsApp
    '/api/crm/verificar-email/',        # Verificação e-mail (UI vendas)
    '/api/crm/lista-vendedores/',       # Select vendedor (gestão)
    '/api/crm/clientes/dados-cnpj/',    # Consulta CNPJ (Receita/BrasilAPI)
    '/api/crm/atendimento-whatsapp/',   # crm_app.WhatsAppConversation
    '/api/crm/auditoria/',              # AuditoriaLigacao, AuditoriaSemSlotGC, DemandaInclusaoViabilidade
    '/api/crm/tratamento/',             # SessaoTratamento, RelatorioTratamentoConfig
    '/api/crm/pedido-ajuda-gc/',        # PedidoAjudaGc
    '/api/crm/etapas-erro-ajuda-gc/',   # EtapaErroAjudaGc
    '/api/crm/antecipar-instalacao/',   # AnteciparInstalacaoConfig / Solicitacao
    '/api/crm/esteira/',                # EsteiraVendasConfig, sync PAP, Nio, churn, lista agendamento
    '/api/crm/pendencia-indevida/',     # PendenciaIndevidaRegistro / Anexo (esteira)
    '/api/crm/grupos-disparo/',         # GrupoDisparo (WPP Esteira / Antecipar / Informa)
    '/api/crm/funil-venda-wpp/',        # FunilVendaWppTentativa/Evento, HistoricoPap*
    '/api/crm/historico/',              # FunilHistoricoPapImportarView (Buscar PAP → CRM)
    '/api/crm/consultar-biometria-brpronto/',  # Br Pronto (Auditoria)
    '/api/crm/funil-templates/',        # FunilTemplateEnvio, ConfigDisparoFunil, FunilDisparoLote
    '/api/crm/funil-tratar/',           # FunilTratamento
    '/api/crm/mailings/',               # MailingLote / Contato / Envio
    '/api/crm/repescagem-bio/',         # RepescagemBio* (aba Bio do Funil)
    '/api/crm/comissionamento/',        # Folha / extratos / adiantamentos
    '/api/crm/fechar-pagamento/',       # FecharPagamentoView (PagamentoComissao)
    '/api/crm/reabrir-pagamento/',      # ReabrirPagamentoView
    '/api/crm/regras-comissao/',        # RegraComissao
    '/api/crm/regras-comissao-faixa/',  # RegraComissaoFaixa*
    '/api/crm/comissao-matriz/',        # Matriz de comissão
    '/api/crm/config-comissao-vendedor/',  # ConfigComissaoVendedor
    '/api/crm/comissoes-operadora/',    # ComissaoOperadora
    '/api/crm/config-isencao-boleto-volume/',  # ConfigIsencaoBoletoVolume (Governança/Comissão)
    '/api/crm/cidades-oferta-especial/',  # CidadeOfertaEspecial (Governança)
    '/api/crm/campanhas/',              # Campanha / resultado
    '/api/crm/lancamentos-financeiros/',  # LancamentoFinanceiro
    '/api/crm/liberar-pap-bo/',         # Pool PAP BO
    '/api/crm/historico-consultas-pap-bo/',
    '/api/crm/whatsapp-ia-config/',
    '/api/crm/whatsapp-telefones-sem-ia/',
    '/api/regras-automacao/',           # RegraAutomacao (Governança)
    '/api/dias-fiscais/',               # DiaFiscal calendário pesos
    '/api/crm/boas-vindas/',            # BoasVindasEnviado / fila
    '/api/qualidade/',                  # Qualidade dashboard / FPD
    '/api/presenca/',                   # Presença / RH
    '/api/bonus-m10/',                  # SafraM10 / ContratoM10 / FaturaM10 / FPD
    '/api/crm/controle-tts/',           # ControleTT*
    '/api/crm/performance-painel/',     # Painel performance
    '/api/crm/relatorios/performance-vendas/',
    '/api/crm/automacao-performance/',  # AgendamentoDisparo
    '/api/crm/atuacao-campo/',          # Atuação em Campo (Performance)
    '/api/crm/enviar-imagem-performance/',  # Alias legado envio WPP Performance
    '/api/crm/import/',                 # Central de importações (osab/churn/…)
    '/api/crm/importar-dfv/',
    '/api/crm/importar-gdp/',
    '/api/crm/importar-kml/',
    '/api/crm/importar-cnpj/',
    '/api/crm/logs-dfv/',
    '/api/crm/logs-osab/',
    '/api/crm/logs-legado/',
    '/api/crm/logs-agendamento/',
    '/api/crm/logs-recompra/',
    '/api/crm/logs-importacao-gdp/',
    '/api/crm/logs-importacao-cnpj/',
    '/api/crm/painel-segunda/',         # Presença — Painel Segunda
    '/api/crm/prevenda/',               # CDOI pré-venda
    '/api/crm/estatisticas-bot/',       # Informa — dashboard bot
    '/api/crm/cdoi/',                   # Vertical / CDOI
    '/api/crm/fhub-apoia/',             # Apoia
    '/api/crm/conhecimento-ia/',        # Conhecimento IA
    '/api/crm/assistente/',             # Assistente web/app
    '/api/crm/comunicados/',            # Informa
    '/api/contas-servico-pap/',         # CredencialRoboPAP (Governança)
    # Catálogos de vendas
    '/api/crm/operadoras/',             # crm_app.Operadora
    '/api/crm/planos/',                 # crm_app.Plano
    '/api/crm/formas-pagamento/',       # crm_app.FormaPagamento
    '/api/crm/status/',                 # crm_app.StatusCRM
    '/api/crm/motivos-pendencia/',      # crm_app.MotivoPendencia
    '/api/crm/status-agendamento/',     # crm_app.StatusAgendamento
)

# Contenção. As rotas herdadas ainda não migradas leem e gravam dados sem
# empresa_id — na prática, os dados da Empresa Matriz. Enquanto o módulo não é
# migrado, só a Matriz as usa: outra empresa recebe 403 ``module_unavailable``.
#
# Ficam de fora da contenção, e atendem qualquer empresa, as rotas herdadas abaixo:
# já isolam os dados por empresa na própria API (app usuarios) ou só leem catálogos
# compartilhados (perfis, grupos, permissões).
ISOLATED_LEGACY_PATHS = (
    '/api/usuarios/',
    '/api/me/',
    '/api/perfis/',
    '/api/grupos/',
    '/api/permissoes/',
    '/api/recursos/',
    '/api/gestao-acessos/',
)

# Exceções dentro das rotas isoladas: integrações da Matriz que não separam empresas.
MATRIZ_ONLY_PATHS = (
    '/api/usuarios/nio-terceiros/',
)


def caminho_casa(path, padroes):
    """Um padrão terminado em "/" casa como prefixo; os demais, como caminho exato."""
    for padrao in padroes:
        if padrao.endswith('/'):
            if path.startswith(padrao):
                return True
        elif path == padrao:
            return True
    return False


def caminho_publico(path):
    """Indica se ``path`` é rota pública (login, webhooks, infraestrutura)."""
    return caminho_casa(path, getattr(settings, 'TENANT_PUBLIC_PATHS', PUBLIC_PATHS))


def caminho_de_api(path):
    """Indica se ``path`` está sob os prefixos de API sujeitos ao controle de tenant."""
    return caminho_casa(path, getattr(settings, 'TENANT_PROTECTED_PREFIXES', PROTECTED_PREFIXES))


def exige_tenant(path):
    """Indica se ``path`` (sem o prefixo ``/t/<slug>``) só pode ser atendido com tenant."""
    if not caminho_de_api(path):
        return False
    if caminho_publico(path):
        return False
    if caminho_casa(path, PLATFORM_PATHS):
        return False
    if caminho_casa(path, getattr(settings, 'TENANT_MIGRATED_PATHS', MIGRATED_PATHS)):
        return True
    if caminho_casa(path, getattr(settings, 'TENANT_LEGACY_UNSCOPED_PATHS', LEGACY_UNSCOPED_PATHS)):
        return False
    return True


def restrita_a_matriz(path):
    """
    Indica se ``path`` só atende a Empresa Matriz (contenção das rotas herdadas).

    São o admin do Django, que expõe todos os modelos sem separar empresas, e as
    APIs herdadas ainda não migradas. Rotas públicas, migradas e novas não entram:
    as duas últimas já exigem tenant e isolam os dados.
    """
    if caminho_casa(path, ADMIN_PATHS):
        return True
    if not caminho_de_api(path) or caminho_publico(path):
        return False
    if caminho_casa(path, getattr(settings, 'TENANT_MIGRATED_PATHS', MIGRATED_PATHS)):
        return False
    if not caminho_casa(path, getattr(settings, 'TENANT_LEGACY_UNSCOPED_PATHS', LEGACY_UNSCOPED_PATHS)):
        return False
    if caminho_casa(path, getattr(settings, 'TENANT_MATRIZ_ONLY_PATHS', MATRIZ_ONLY_PATHS)):
        return True
    return not caminho_casa(path, getattr(settings, 'TENANT_ISOLATED_LEGACY_PATHS', ISOLATED_LEGACY_PATHS))


def _erro(status, code, detail):
    return JsonResponse({'detail': detail, 'code': code}, status=status)


class TenantMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        limpar_contexto()
        request.empresa = None
        try:
            erro = self._resolver_tenant(request) or self._conter(request)
            if erro is not None:
                return erro
            return self.get_response(request)
        finally:
            limpar_contexto()

    @staticmethod
    def _conter(request):
        """
        Contenção: rota restrita à Matriz não atende outra empresa.

        Vale tanto para a empresa da requisição quanto para a do usuário. Conferir
        só a primeira deixaria o usuário de outra empresa passar enviando o slug da
        Matriz nas views que não são do DRF, onde ``IsTenantMember`` não roda.
        """
        if not restrita_a_matriz(request.path_info):
            return None

        empresas = [request.empresa]
        usuario = identificar_usuario(request)
        if usuario is not None and not eh_usuario_global(usuario):
            empresas.append(usuario.empresa)

        if any(empresa is not None and empresa.slug != MATRIZ_SLUG for empresa in empresas):
            return _erro(
                403,
                'module_unavailable',
                'Este módulo ainda não está disponível para a sua empresa.',
            )
        return None

    def _resolver_tenant(self, request):
        slug_url = None
        casamento = TENANT_URL_RE.match(request.path_info)
        if casamento:
            slug_url = casamento['slug']
            request.path_info = casamento['resto'] or '/'

        slug_header = (request.META.get(TENANT_HEADER) or '').strip() or None

        if slug_url and slug_header and slug_url != slug_header:
            return _erro(
                400,
                'tenant_conflict',
                'O slug da URL e o cabeçalho X-Tenant-Slug indicam empresas diferentes.',
            )

        slug = slug_url or slug_header
        protegida = exige_tenant(request.path_info)

        if not slug:
            if protegida:
                return _erro(
                    400,
                    'tenant_required',
                    'Informe a empresa no cabeçalho X-Tenant-Slug ou no prefixo /t/<slug>/ da URL.',
                )
            return self._aplicar_contexto_sem_slug(request)

        empresa = self._buscar_empresa(slug)
        if empresa is None:
            # Slug na URL que não resolve é um endereço inexistente, mesmo em rota pública.
            if protegida or slug_url:
                return _erro(404, 'tenant_not_found', 'Empresa não encontrada ou inativa.')
            return None

        request.empresa = empresa
        set_current_tenant(empresa)
        return None

    @staticmethod
    def _aplicar_contexto_sem_slug(request):
        """
        Requisição sem slug: o contexto vem de quem está autenticado.

        - Diretoria Fhub (usuário global): escopo global, enxerga todas as empresas —
          menos numa API contida, em que opera sobre os dados da Matriz.
        - Usuário de empresa: opera dentro da própria empresa. Numa rota de API
          herdada isso vale por inteiro (``request.empresa``, com paywall e
          verificação de vínculo); em páginas e no admin, só o escopo de dados.
        - Anônimo e rotas públicas (webhooks, links públicos, login): nenhum
          contexto — as consultas caem na Empresa Matriz (``TenantManager``).
        """
        path = request.path_info
        publica = caminho_publico(path)
        if publica and not caminho_casa(path, ADMIN_PATHS):
            return None

        usuario = identificar_usuario(request)
        if usuario is None:
            return None
        if eh_usuario_global(usuario):
            # Numa API contida os dados são os da Matriz, também para a Diretoria:
            # com o escopo global, ela misturaria os catálogos de todas as empresas
            # (status e planos de mesmo nome) nas telas herdadas.
            matriz = buscar_matriz() if caminho_de_api(path) and restrita_a_matriz(path) else None
            if matriz is not None:
                set_current_tenant(matriz)
            else:
                ativar_escopo_global()
            return None

        empresa = usuario.empresa
        if publica or not caminho_de_api(path):
            set_current_tenant(empresa)
            return None

        if not empresa.ativo:
            return _erro(404, 'tenant_not_found', 'Empresa não encontrada ou inativa.')

        request.empresa = empresa
        set_current_tenant(empresa)
        return None

    @staticmethod
    def _buscar_empresa(slug):
        if len(slug) > SLUG_MAX_LENGTH or not slug_re.match(slug):
            return None
        try:
            empresa = Empresa.objects.get(slug=slug)
        except Empresa.DoesNotExist:
            return None
        return empresa if empresa.ativo else None
