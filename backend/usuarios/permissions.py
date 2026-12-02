# usuarios/permissions.py

from rest_framework import permissions

from crm_app.perfis_acesso import is_somente_leitura
from tenants.matriz import MATRIZ_SLUG
from tenants.utils import eh_usuario_global

# Perfis que, na Empresa Matriz, administram o que é compartilhado por todas as
# empresas da plataforma.
PERFIS_ADMINISTRADORES = ('Admin', 'Diretoria')

# Perfis que administram a própria empresa — entre outras coisas, os usuários dela.
# "Gestor" é o perfil do administrador criado no onboarding de cada empresa.
PERFIS_ADMINISTRADORES_DA_EMPRESA = (*PERFIS_ADMINISTRADORES, 'Gestor')


def tem_perfil(usuario, nomes):
    """Indica se ``usuario`` tem um dos perfis ``nomes``, pelo campo perfil ou por grupo."""
    alvo = {nome.lower() for nome in nomes}
    perfil = usuario.perfil if usuario.perfil_id else None
    if perfil is not None and perfil.nome.strip().lower() in alvo:
        return True
    return any(
        nome.strip().lower() in alvo for nome in usuario.groups.values_list('name', flat=True)
    )


def administra_a_plataforma(usuario):
    """
    Indica se ``usuario`` pode mexer no que é compartilhado por todas as empresas:
    perfis, grupos e permissões (tabelas sem empresa).

    São a Diretoria Fhub (usuário global) e os administradores da Empresa Matriz,
    que opera a plataforma. Administrador de outra empresa não entra: uma alteração
    dele valeria para as demais. Contas PAP são por empresa (``administra_a_empresa``).
    """
    if not (usuario and usuario.is_authenticated):
        return False
    if eh_usuario_global(usuario):
        return True
    if usuario.empresa.slug != MATRIZ_SLUG:
        return False
    return tem_perfil(usuario, PERFIS_ADMINISTRADORES)


def administra_a_empresa(usuario):
    """
    Indica se ``usuario`` administra a empresa em que opera: a Diretoria Fhub
    (usuário global) ou quem tem perfil de administrador na própria empresa.

    Que a empresa da requisição é a dele, quem garante é ``IsTenantMember``.
    """
    if not (usuario and usuario.is_authenticated):
        return False
    return eh_usuario_global(usuario) or tem_perfil(usuario, PERFIS_ADMINISTRADORES_DA_EMPRESA)


class AdministraPlataforma(permissions.BasePermission):
    """Leitura e escrita só para quem administra a plataforma."""
    message = 'Apenas a administração da plataforma Fhub tem acesso a este recurso.'

    def has_permission(self, request, view):
        return administra_a_plataforma(request.user)


class AdministraEmpresa(permissions.BasePermission):
    """Leitura e escrita só para quem administra a empresa do tenant."""
    message = 'Apenas a administração da empresa tem acesso a este recurso.'

    def has_permission(self, request, view):
        return administra_a_empresa(request.user)


class GereUsuarios(permissions.BasePermission):
    """
    Gestão de usuários: só quem administra a empresa.

    A view lista em ``acoes_de_qualquer_usuario`` o que continua aberto a todo
    usuário autenticado — a consulta básica dos colegas e a própria senha.
    """
    message = 'Apenas a administração da empresa pode gerenciar usuários.'

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if view.action in getattr(view, 'acoes_de_qualquer_usuario', ()):
            return True
        return administra_a_empresa(request.user)


class LeituraOuAdministraPlataforma(permissions.BasePermission):
    """Qualquer usuário autenticado lê; só quem administra a plataforma altera."""
    message = 'Apenas a administração da plataforma Fhub pode alterar este recurso.'

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.method in permissions.SAFE_METHODS:
            return True
        return administra_a_plataforma(request.user)

class CheckAPIPermission(permissions.BasePermission):
    """
    Verifica as permissões do usuário usando o sistema nativo do Django (Grupos e Permissions).
    
    Mantém a compatibilidade com a lógica antiga de 'resource_name' definida nas Views.
    Exemplo na View:
        class VendaViewSet(viewsets.ModelViewSet):
            permission_classes = [CheckAPIPermission]
            resource_name = 'venda'  # Nome do model (ex: 'venda', 'cliente')
    """
    def has_permission(self, request, view):
        # 1. Verifica se o usuário está logado
        if not request.user or not request.user.is_authenticated:
            return False

        # 2. Superusuário sempre tem acesso total
        if request.user.is_superuser:
            return True

        # 3. Identifica o recurso (Model) que a View está acessando
        resource_name = getattr(view, 'resource_name', None)
        
        # Se a view não definir 'resource_name', tentamos inferir ou permitimos se for IsAuthenticated
        # Para segurança estrita, se não tiver resource_name, usamos a VendaPermission ou bloqueamos.
        if not resource_name:
            return True

        # 4. Mapeia o método HTTP para a ação do Django (view, add, change, delete)
        method_map = {
            'GET': 'view',
            'OPTIONS': 'view',
            'HEAD': 'view',
            'POST': 'add',
            'PUT': 'change',
            'PATCH': 'change',
            'DELETE': 'delete',
        }
        
        action = method_map.get(request.method)
        if not action:
            return False

        # 5. Constrói o codename da permissão (ex: 'crm_app.view_venda')
        app_label = getattr(view, 'resource_app', 'crm_app') 
        permission_codename = f'{app_label}.{action}_{resource_name}'

        # 6. Verifica se o usuário tem essa permissão (via Grupo ou direta)
        return request.user.has_perm(permission_codename)


class CatalogoDaEmpresa(CheckAPIPermission):
    """
    Catálogos da empresa (operadoras, status, motivos de pendência...).

    Quem administra a empresa lê e altera os catálogos dela; os demais seguem as
    permissões por grupo de ``CheckAPIPermission``. Sem isso, o gestor de uma
    empresa recém-criada — que ainda não pertence a grupo algum — não conseguiria
    montar o próprio catálogo. Que a empresa da requisição é a dele, e que ele só
    alcança os registros dela, quem garante são ``IsTenantMember`` e o
    ``TenantManager``.
    """

    def has_permission(self, request, view):
        return administra_a_empresa(request.user) or super().has_permission(request, view)


class LeituraOuGereCatalogo(CatalogoDaEmpresa):
    """
    Catálogos que toda a empresa consulta (planos, formas de pagamento, status de
    agendamento...): qualquer usuário autenticado lê — o cadastro da venda depende
    deles —, mas só altera quem administra a empresa ou recebeu, por grupo, a
    permissão de escrita do catálogo.

    A view precisa declarar ``resource_name``: sem ele ``CheckAPIPermission``
    libera tudo, e a escrita voltaria a ficar aberta a qualquer usuário.
    """
    message = 'Apenas a administração da empresa pode alterar este cadastro.'

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.method in permissions.SAFE_METHODS:
            return True
        if administra_a_empresa(request.user):
            return True
        return bool(getattr(view, 'resource_name', None)) and super().has_permission(request, view)


class VendaPermission(permissions.BasePermission):
    """
    Permissão específica para Vendas.
    Regra:
    1. CREATE: Qualquer autenticado pode criar.
    2. READ: Qualquer autenticado pode ler (o filtro é feito no Queryset da View).
    3. UPDATE: 
       - O dono da venda (vendedor) pode editar.
       - Quem tem permissão 'change_venda' (Backoffice/Gerente) pode editar.
       - Quem tem acesso à 'auditoria' ou 'esteira' pode editar (para mudar status).
    """
    def has_permission(self, request, view):
        # Permite acesso geral à API se estiver logado
        if not request.user.is_authenticated:
            return False
        return True

    def has_object_permission(self, request, view, obj):
        # 1. Superusers e Admins Totais (incluindo BackOffice)
        if request.user.is_superuser or request.user.groups.filter(name__in=['Diretoria', 'Admin', 'BackOffice']).exists():
            return True

        # 2. Métodos de Leitura (GET, HEAD, OPTIONS) são permitidos
        # (A segurança de quem vê o quê é feita no filtro da View, não aqui)
        if request.method in permissions.SAFE_METHODS:
            return True

        # 3. Métodos de Escrita (PUT, PATCH - Edição)
        if request.method in ['PUT', 'PATCH']:
            if is_somente_leitura(request.user):
                return False

            # A) O Vendedor dono da venda pode editar
            if obj.vendedor == request.user:
                return True
            
            # B) CORREÇÃO: Se o usuário tiver a permissão nativa de editar venda, permite.
            # Isso libera o Backoffice que tem 'crm_app.change_venda'
            if request.user.has_perm('crm_app.change_venda'):
                return True
                
            # C) CORREÇÃO EXTRA: Se o usuário tem acesso aos painéis de gestão, 
            # subentende-se que ele precisa alterar status.
            user_perms = request.user.get_all_permissions()
            if 'crm_app.can_view_auditoria' in user_perms or 'crm_app.can_view_esteira' in user_perms:
                 return True

        # 4. DELETE (Geralmente restrito)
        if request.method == 'DELETE':
            if request.user.has_perm('crm_app.delete_venda'):
                return True

        return False
