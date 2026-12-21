"""
Views do Control Plane SaaS (``/api/platform/``).

Separa rigorosamente ``PLATFORM_ADMIN`` e ``PLATFORM_SUPPORT`` e impede que
qualquer usuário comum de tenant acesse estes endpoints.
"""
import logging
import uuid
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import AccessToken

from billing.gateways import (
    PaymentGatewayError,
    PaymentGatewayNotConfiguredError,
    get_payment_gateway,
)
from billing.models import Assinatura, ConsumoVendaFaturada, FaturaSaaS, Plano, WebhookEventLog
from billing.serializers import FaturaSaaSSerializer, WebhookEventLogSerializer
from billing.services import criar_assinatura_inicial
from billing.usage_service import simular_consumo_atual
from billing.webhook_handlers import _ts_para_datetime, _upsert_fatura

from .matriz import MATRIZ_SLUG
from .models import Empresa, PlatformAuditLog
from .plataforma import alterar_empresa, criar_empresa, listar_empresas
from .platform_permissions import (
    PLATFORM_ADMIN,
    PLATFORM_ROLES,
    IsPlatformAdmin,
    IsPlatformSupportOrAdmin,
    eh_platform_admin,
    obter_impersonation_da_requisicao,
    obter_papel_plataforma,
    registrar_audit_log,
)
from .platform_serializers import (
    ImpersonationStartSerializer,
    PlatformAuditLogSerializer,
    PlatformCheckoutLinkSerializer,
    PlatformClientUserSerializer,
    PlatformInvoiceSubscriptionSerializer,
    PlatformOneTimeChargeSerializer,
    PlatformPlanAdminSerializer,
    PlatformPlanSupportSerializer,
    PlatformTeamCreateSerializer,
    PlatformTeamPromoteSerializer,
    PlatformTeamUpdateSerializer,
    PlatformTeamUserSerializer,
    PlatformTenantAdminSerializer,
    PlatformTenantCreateSerializer,
    PlatformTenantSupportSerializer,
    PlatformTenantUpdateSerializer,
)
from .signals import gerar_senha_segura

logger = logging.getLogger(__name__)
Usuario = get_user_model()
IMPERSONATION_LIFETIME = timedelta(minutes=30)


def _tentar_sincronizar_plano_stripe(
    plano: Plano,
    *,
    preco_anterior: Decimal | None = None,
) -> tuple[bool, str | None]:
    """
    Sincroniza produto/preço do ``plano`` na Stripe quando configurada.
    Nunca falha o cadastro local caso a Stripe esteja sem chave ou indisponível.
    """
    gateway = get_payment_gateway()
    estado = gateway.get_status()
    if not estado.get('configured'):
        return False, 'Stripe não configurada no ambiente; sincronize o plano quando a chave estiver ativa.'
    try:
        gateway.sync_plan_to_stripe(plano, preco_anterior=preco_anterior)
        return True, None
    except PaymentGatewayError as exc:
        logger.warning('Falha ao sincronizar plano %s na Stripe: %s', plano.pk, exc)
        return False, f'Plano salvo, mas a sincronização com a Stripe falhou: {exc}'


def _tentar_sincronizar_cliente_stripe(
    empresa: Empresa,
    *,
    sync_details: bool = True,
) -> tuple[str | None, str | None]:
    """
    Cria ou atualiza o ``stripe.Customer`` da empresa sem travar o cadastro
    local caso a Stripe não esteja configurada ou esteja indisponível.
    """
    gateway = get_payment_gateway()
    estado = gateway.get_status()
    if not estado.get('configured'):
        return None, None
    try:
        customer_id = gateway.get_or_create_customer(empresa, sync_details=sync_details)
        return customer_id, None
    except PaymentGatewayError as exc:
        logger.warning('Falha ao sincronizar cliente Stripe para empresa %s: %s', empresa.slug, exc)
        return None, f'Empresa salva, mas a sincronização do cliente na Stripe falhou: {exc}'


def _obter_tenant_ou_404(slug: str) -> Empresa:
    empresa = listar_empresas().filter(slug=slug).first()
    if empresa is None:
        raise NotFound('Empresa não encontrada.')
    return empresa


class PlatformDashboardView(APIView):
    """``GET /api/platform/dashboard/``: métricas financeiras e de tenants (somente ``PLATFORM_ADMIN``)."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request: Request) -> Response:
        agora = timezone.now()
        inicio_mes = agora.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

        mrr = (
            Assinatura.objects.filter(
                status=Assinatura.Status.ACTIVE,
                empresa__ativo=True,
            )
            .aggregate(total=Sum('plano__preco_mensal'))
            .get('total')
            or Decimal('0.00')
        )

        contagens = Empresa.objects.aggregate(
            total=Count('id'),
            ativos=Count('id', filter=Q(ativo=True, status=Empresa.Status.ACTIVE)),
            trial=Count('id', filter=Q(ativo=True, status=Empresa.Status.TRIAL)),
            past_due=Count('id', filter=Q(ativo=True, status=Empresa.Status.PAST_DUE)),
            suspended=Count('id', filter=Q(ativo=True, status=Empresa.Status.SUSPENDED)),
            canceled=Count('id', filter=Q(status=Empresa.Status.CANCELED)),
            inativos=Count('id', filter=Q(ativo=False)),
        )

        inadimplencia_qs = FaturaSaaS.objects.filter(
            status__in=(FaturaSaaS.Status.OPEN, FaturaSaaS.Status.UNCOLLECTIBLE),
        ).filter(Q(vencimento__gte=inicio_mes) | Q(vencimento__isnull=True, criado_em__gte=inicio_mes))
        inadimplencia = inadimplencia_qs.aggregate(
            valor=Sum('valor'),
            quantidade=Count('id'),
        )

        recebido_mes = (
            FaturaSaaS.objects.filter(
                status=FaturaSaaS.Status.PAID,
                pago_em__gte=inicio_mes,
            )
            .aggregate(total=Sum('valor'))
            .get('total')
            or Decimal('0.00')
        )

        return Response(
            {
                'mrr': str(mrr),
                'recebido_mes': str(recebido_mes),
                'inadimplencia_mes': {
                    'valor': str(inadimplencia.get('valor') or Decimal('0.00')),
                    'quantidade': inadimplencia.get('quantidade') or 0,
                },
                'tenants': contagens,
            }
        )


class PlatformTenantsView(APIView):
    """
    ``GET /api/platform/tenants/``: ``PLATFORM_ADMIN`` e ``PLATFORM_SUPPORT`` (sem dados financeiros para suporte).
    ``POST /api/platform/tenants/``: apenas ``PLATFORM_ADMIN``.
    """

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAuthenticated(), IsPlatformAdmin()]
        return [IsAuthenticated(), IsPlatformSupportOrAdmin()]

    def get(self, request: Request) -> Response:
        qs = listar_empresas()
        busca = (request.query_params.get('q') or '').strip()
        if busca:
            qs = qs.filter(
                Q(nome__icontains=busca) | Q(slug__icontains=busca) | Q(cnpj__icontains=busca)
            )
        status_filtro = (request.query_params.get('status') or '').strip().upper()
        if status_filtro in Empresa.Status.values:
            qs = qs.filter(status=status_filtro)

        serializer_cls = (
            PlatformTenantAdminSerializer
            if eh_platform_admin(request.user)
            else PlatformTenantSupportSerializer
        )
        return Response(serializer_cls(qs, many=True).data)

    def post(self, request: Request) -> Response:
        entrada = PlatformTenantCreateSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        dados = dict(entrada.validated_data)
        plano = dados.pop('assinatura_plano', None)
        dias_carencia = dados.pop('dias_carencia', None)

        try:
            with transaction.atomic():
                empresa, acesso = criar_empresa(**dados, autor=request.user)
                assinatura = empresa.assinatura
                campos_assinatura = []
                if plano is not None and assinatura.plano_id != plano.pk:
                    assinatura.plano = plano
                    campos_assinatura.append('plano')
                if dias_carencia is not None:
                    assinatura.dias_carencia = dias_carencia
                    campos_assinatura.append('dias_carencia')
                elif plano is not None and plano.dias_carencia_padrao:
                    assinatura.dias_carencia = plano.dias_carencia_padrao
                    campos_assinatura.append('dias_carencia')
                if campos_assinatura:
                    assinatura.save()
        except IntegrityError:
            raise ValidationError({'slug': ['Já existe uma empresa com este identificador.']}) from None

        _, stripe_warning = _tentar_sincronizar_cliente_stripe(empresa, sync_details=True)

        registrar_audit_log(
            acao='TENANT_CREATED',
            usuario=request.user,
            tenant_alvo=empresa,
            metadados={
                'slug': empresa.slug,
                'plano_id': empresa.assinatura.plano_id,
                'status': empresa.assinatura.status,
                'stripe_customer_id': empresa.stripe_customer_id,
            },
            request=request,
        )
        corpo = {
            'empresa': PlatformTenantAdminSerializer(_obter_tenant_ou_404(empresa.slug)).data,
            'acesso_inicial': {'username': acesso.username, 'senha': acesso.senha},
        }
        if stripe_warning:
            corpo['stripe_warning'] = stripe_warning
        return Response(corpo, status=status.HTTP_201_CREATED)


class PlatformTenantDetailView(APIView):
    """
    ``GET /api/platform/tenants/<slug>/``: Admin ou Suporte.
    ``PATCH /api/platform/tenants/<slug>/``: apenas Admin.
    """

    def get_permissions(self):
        if self.request.method in ('PATCH', 'PUT', 'DELETE'):
            return [IsAuthenticated(), IsPlatformAdmin()]
        return [IsAuthenticated(), IsPlatformSupportOrAdmin()]

    def get(self, request: Request, slug: str) -> Response:
        empresa = _obter_tenant_ou_404(slug)
        serializer_cls = (
            PlatformTenantAdminSerializer
            if eh_platform_admin(request.user)
            else PlatformTenantSupportSerializer
        )
        return Response(serializer_cls(empresa).data)

    def patch(self, request: Request, slug: str) -> Response:
        empresa = _obter_tenant_ou_404(slug)
        entrada = PlatformTenantUpdateSerializer(empresa, data=request.data, partial=True)
        entrada.is_valid(raise_exception=True)
        dados = dict(entrada.validated_data)
        dias_carencia = dados.pop('dias_carencia', None)
        tem_inicio_variavel = 'inicio_cobranca_variavel' in dados
        inicio_variavel = dados.pop('inicio_cobranca_variavel', None)
        inicio_variavel_anterior = None

        with transaction.atomic():
            if dados:
                alterar_empresa(empresa, dados, autor=request.user)
            if dias_carencia is not None or tem_inicio_variavel:
                assinatura = getattr(empresa, 'assinatura', None) or criar_assinatura_inicial(empresa)
                inicio_variavel_anterior = (
                    assinatura.inicio_cobranca_variavel.isoformat()
                    if assinatura.inicio_cobranca_variavel
                    else None
                )
                if dias_carencia is not None:
                    assinatura.dias_carencia = dias_carencia
                    assinatura.save(update_fields=['dias_carencia'])
                if tem_inicio_variavel:
                    Assinatura.objects.filter(pk=assinatura.pk).update(
                        inicio_cobranca_variavel=inicio_variavel
                    )
                    assinatura.inicio_cobranca_variavel = inicio_variavel

        _, stripe_warning = _tentar_sincronizar_cliente_stripe(empresa, sync_details=True)

        metadados_log = {
            'campos': list(entrada.validated_data.keys()),
            'status_atual': empresa.assinatura.status if hasattr(empresa, 'assinatura') else None,
            'stripe_customer_id': empresa.stripe_customer_id,
        }
        if tem_inicio_variavel:
            metadados_log['inicio_cobranca_variavel_anterior'] = inicio_variavel_anterior
            metadados_log['inicio_cobranca_variavel_novo'] = (
                inicio_variavel.isoformat() if inicio_variavel else None
            )

        registrar_audit_log(
            acao='TENANT_UPDATED',
            usuario=request.user,
            tenant_alvo=empresa,
            metadados=metadados_log,
            request=request,
        )
        resposta = dict(PlatformTenantAdminSerializer(_obter_tenant_ou_404(slug)).data)
        if stripe_warning:
            resposta['stripe_warning'] = stripe_warning
        return Response(resposta)


class PlatformTenantStatusActionView(APIView):
    """
    ``POST /api/platform/tenants/<slug>/<acao>/`` (``suspend``, ``activate``, ``cancel``).
    Apenas ``PLATFORM_ADMIN``.
    """

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request: Request, slug: str, acao: str) -> Response:
        empresa = _obter_tenant_ou_404(slug)
        assinatura = getattr(empresa, 'assinatura', None) or criar_assinatura_inicial(empresa)

        if acao in ('suspend', 'cancel') and empresa.slug == MATRIZ_SLUG:
            raise ValidationError({'detail': 'A Empresa Matriz não pode ser suspensa ou cancelada.'})

        if acao == 'suspend':
            assinatura.status = Assinatura.Status.SUSPENDED
            assinatura.save()
            acao_log = 'TENANT_SUSPENDED'
        elif acao == 'activate':
            if not empresa.ativo:
                empresa.ativo = True
                empresa.save(update_fields=['ativo', 'atualizado_em'])
            assinatura.status = Assinatura.Status.ACTIVE
            assinatura.past_due_since = None
            assinatura.save()
            acao_log = 'TENANT_ACTIVATED'
        elif acao == 'cancel':
            cancelar_stripe = bool(request.data.get('cancel_stripe', False))
            if cancelar_stripe and assinatura.stripe_subscription_id:
                try:
                    get_payment_gateway().cancel_subscription(assinatura.stripe_subscription_id)
                except PaymentGatewayError as exc:
                    raise ValidationError({'detail': str(exc)}) from None
            assinatura.status = Assinatura.Status.CANCELED
            assinatura.save()
            acao_log = 'TENANT_CANCELED'
        else:
            raise NotFound('Ação desconhecida.')

        registrar_audit_log(
            acao=acao_log,
            usuario=request.user,
            tenant_alvo=empresa,
            metadados={'novo_status': assinatura.status},
            request=request,
        )
        return Response(PlatformTenantAdminSerializer(_obter_tenant_ou_404(slug)).data)


class PlatformTenantUsersView(APIView):
    """``GET /api/platform/tenants/<slug>/users/``: lista usuários do tenant para suporte operacional."""

    permission_classes = [IsAuthenticated, IsPlatformSupportOrAdmin]

    def get(self, request: Request, slug: str) -> Response:
        empresa = _obter_tenant_ou_404(slug)
        usuarios = Usuario.objects.filter(empresa=empresa).select_related('perfil').order_by('username')
        return Response(PlatformClientUserSerializer(usuarios, many=True).data)


class PlatformTenantUserResetPasswordView(APIView):
    """``POST /api/platform/tenants/<slug>/users/<int:user_id>/reset-password/``."""

    permission_classes = [IsAuthenticated, IsPlatformSupportOrAdmin]

    def post(self, request: Request, slug: str, user_id: int) -> Response:
        empresa = _obter_tenant_ou_404(slug)
        alvo = Usuario.objects.filter(pk=user_id, empresa=empresa).first()
        if alvo is None:
            raise NotFound('Usuário não encontrado nesta empresa.')

        senha_temp = gerar_senha_segura()
        alvo.set_password(senha_temp)
        alvo.obriga_troca_senha = True
        alvo.save(update_fields=['password', 'obriga_troca_senha'])

        registrar_audit_log(
            acao='SUPPORT_RESET_USER_PASSWORD',
            usuario=request.user,
            tenant_alvo=empresa,
            metadados={'target_user_id': alvo.pk, 'target_username': alvo.username},
            request=request,
        )
        return Response({'username': alvo.username, 'senha_temporaria': senha_temp})


class PlatformTenantUserUnlockView(APIView):
    """``POST /api/platform/tenants/<slug>/users/<int:user_id>/unlock/``."""

    permission_classes = [IsAuthenticated, IsPlatformSupportOrAdmin]

    def post(self, request: Request, slug: str, user_id: int) -> Response:
        empresa = _obter_tenant_ou_404(slug)
        alvo = Usuario.objects.filter(pk=user_id, empresa=empresa).first()
        if alvo is None:
            raise NotFound('Usuário não encontrado nesta empresa.')

        alvo.is_active = True
        alvo.save(update_fields=['is_active'])

        registrar_audit_log(
            acao='SUPPORT_UNLOCK_USER',
            usuario=request.user,
            tenant_alvo=empresa,
            metadados={'target_user_id': alvo.pk, 'target_username': alvo.username},
            request=request,
        )
        return Response(PlatformClientUserSerializer(alvo).data)


class PlatformPlansView(APIView):
    """``GET/POST /api/platform/plans/``: planos SaaS."""

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAuthenticated(), IsPlatformAdmin()]
        return [IsAuthenticated(), IsPlatformSupportOrAdmin()]

    def get(self, request: Request) -> Response:
        qs = Plano.objects.all().order_by('preco_mensal', 'nome')
        serializer_cls = (
            PlatformPlanAdminSerializer
            if eh_platform_admin(request.user)
            else PlatformPlanSupportSerializer
        )
        return Response(serializer_cls(qs, many=True).data)

    def post(self, request: Request) -> Response:
        entrada = PlatformPlanAdminSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        plano = entrada.save()
        sincronizado, stripe_warning = _tentar_sincronizar_plano_stripe(plano)
        registrar_audit_log(
            acao='PLAN_CREATED',
            usuario=request.user,
            metadados={
                'plano_id': plano.pk,
                'nome': plano.nome,
                'stripe_product_id': plano.stripe_product_id,
                'stripe_price_id': plano.stripe_price_id,
                'stripe_synced': sincronizado,
            },
            request=request,
        )
        resposta = dict(PlatformPlanAdminSerializer(plano).data)
        if stripe_warning:
            resposta['stripe_warning'] = stripe_warning
        return Response(resposta, status=status.HTTP_201_CREATED)


class PlatformPlanDetailView(APIView):
    """``PATCH /api/platform/plans/<int:pk>/``: atualização de plano SaaS (somente ``PLATFORM_ADMIN``)."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def patch(self, request: Request, pk: int) -> Response:
        plano = Plano.objects.filter(pk=pk).first()
        if plano is None:
            raise NotFound('Plano não encontrado.')
        preco_anterior = plano.preco_mensal
        entrada = PlatformPlanAdminSerializer(plano, data=request.data, partial=True)
        entrada.is_valid(raise_exception=True)
        plano = entrada.save()
        sincronizado, stripe_warning = _tentar_sincronizar_plano_stripe(
            plano,
            preco_anterior=preco_anterior,
        )
        registrar_audit_log(
            acao='PLAN_UPDATED',
            usuario=request.user,
            metadados={
                'plano_id': plano.pk,
                'campos': list(entrada.validated_data.keys()),
                'stripe_product_id': plano.stripe_product_id,
                'stripe_price_id': plano.stripe_price_id,
                'stripe_synced': sincronizado,
            },
            request=request,
        )
        resposta = dict(PlatformPlanAdminSerializer(plano).data)
        if stripe_warning:
            resposta['stripe_warning'] = stripe_warning
        return Response(resposta)


class PlatformPlanSyncStripeView(APIView):
    """``POST /api/platform/plans/<int:pk>/sync-stripe/``: sincroniza manualmente o plano na Stripe."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request: Request, pk: int) -> Response:
        plano = Plano.objects.filter(pk=pk).first()
        if plano is None:
            raise NotFound('Plano não encontrado.')
        try:
            resultado = get_payment_gateway().sync_plan_to_stripe(plano)
        except PaymentGatewayNotConfiguredError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except PaymentGatewayError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        registrar_audit_log(
            acao='PLAN_STRIPE_SYNCED',
            usuario=request.user,
            metadados={
                'plano_id': plano.pk,
                'nome': plano.nome,
                **resultado,
            },
            request=request,
        )
        return Response(PlatformPlanAdminSerializer(plano).data)


def _contar_platform_admins_ativos() -> int:
    """Conta usuários ativos cujo papel efetivo na plataforma é ``PLATFORM_ADMIN``."""
    return (
        Usuario.objects.filter(is_active=True)
        .filter(
            Q(platform_role=PLATFORM_ADMIN)
            | (Q(platform_role__isnull=True) & (Q(is_superuser=True) | Q(empresa__isnull=True)))
        )
        .distinct()
        .count()
    )


class PlatformTeamView(APIView):
    """``GET/POST /api/platform/team/``: gestão de usuários internos da plataforma (somente ``PLATFORM_ADMIN``)."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request: Request) -> Response:
        qs = (
            Usuario.objects.filter(
                Q(platform_role__in=PLATFORM_ROLES) | Q(empresa__isnull=True) | Q(is_superuser=True)
            )
            .distinct()
            .order_by('username')
        )
        return Response(PlatformTeamUserSerializer(qs, many=True).data)

    def post(self, request: Request) -> Response:
        entrada = PlatformTeamCreateSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        dados = entrada.validated_data
        senha = dados.get('password') or gerar_senha_segura()
        gerou_senha = not bool(dados.get('password'))

        usuario = Usuario.objects.create_user(
            username=dados['username'],
            email=dados.get('email', ''),
            first_name=dados.get('first_name', ''),
            last_name=dados.get('last_name', ''),
            password=senha,
            empresa=None,
            platform_role=dados['platform_role'],
            obriga_troca_senha=gerou_senha,
        )
        registrar_audit_log(
            acao='PLATFORM_USER_CREATED',
            usuario=request.user,
            metadados={'target_user_id': usuario.pk, 'username': usuario.username, 'role': usuario.platform_role},
            request=request,
        )
        corpo = {'usuario': PlatformTeamUserSerializer(usuario).data}
        if gerou_senha:
            corpo['senha_temporaria'] = senha
        return Response(corpo, status=status.HTTP_201_CREATED)


class PlatformTeamPromoteView(APIView):
    """
    ``POST /api/platform/team/promote/``: promove um usuário existente para a equipe
    interna da plataforma (somente ``PLATFORM_ADMIN``), desvinculando-o da empresa
    anterior para preservar o isolamento entre Control Plane e Tenant Plane.
    """

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request: Request) -> Response:
        entrada = PlatformTeamPromoteSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        dados = entrada.validated_data
        username = dados['username']
        email = dados['email']
        novo_papel = dados['platform_role']
        desvincular_empresa = dados['desvincular_empresa']

        if username:
            candidatos = list(Usuario.objects.select_related('empresa').filter(username__iexact=username)[:2])
        else:
            candidatos = list(Usuario.objects.select_related('empresa').filter(email__iexact=email)[:2])
            if len(candidatos) > 1:
                raise ValidationError(
                    {
                        'email': [
                            'Existe mais de um usuário cadastrado com este e-mail. '
                            'Informe o login (username) para promover o usuário correto.'
                        ]
                    }
                )

        if not candidatos:
            raise NotFound('Usuário não encontrado.')

        alvo = candidatos[0]

        if obter_papel_plataforma(alvo) in PLATFORM_ROLES:
            raise ValidationError({'detail': 'Este usuário já faz parte da equipe interna da plataforma.'})

        if alvo.empresa_id is not None and not desvincular_empresa:
            raise ValidationError(
                {
                    'desvincular_empresa': [
                        'Este usuário está vinculado a uma empresa. Confirme desvincular_empresa=True '
                        'para desvinculá-lo do tenant e promovê-lo à equipe da plataforma.'
                    ]
                }
            )

        empresa_anterior = alvo.empresa
        with transaction.atomic():
            alvo.empresa = None
            alvo.platform_role = novo_papel
            alvo.save(update_fields=['empresa', 'platform_role'])

        registrar_audit_log(
            acao='PLATFORM_MEMBER_PROMOTED',
            usuario=request.user,
            tenant_alvo=empresa_anterior,
            metadados={
                'promoted_by_id': request.user.pk,
                'promoted_by_username': request.user.username,
                'target_user_id': alvo.pk,
                'target_username': alvo.username,
                'previous_tenant_id': empresa_anterior.pk if empresa_anterior else None,
                'previous_tenant_slug': empresa_anterior.slug if empresa_anterior else None,
                'previous_tenant_nome': empresa_anterior.nome if empresa_anterior else None,
                'new_role': novo_papel,
            },
            request=request,
        )
        return Response({'usuario': PlatformTeamUserSerializer(alvo).data}, status=status.HTTP_200_OK)


class PlatformTeamDetailView(APIView):
    """``PATCH /api/platform/team/<int:pk>/``: edita papel/status de membro da plataforma."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def patch(self, request: Request, pk: int) -> Response:
        alvo = Usuario.objects.filter(
            Q(pk=pk),
            Q(platform_role__in=PLATFORM_ROLES) | Q(empresa__isnull=True) | Q(is_superuser=True),
        ).first()
        if alvo is None:
            raise NotFound('Usuário da plataforma não encontrado.')

        entrada = PlatformTeamUpdateSerializer(data=request.data, partial=True)
        entrada.is_valid(raise_exception=True)
        dados = entrada.validated_data

        if alvo.pk == request.user.pk:
            if dados.get('is_active') is False:
                raise ValidationError({'is_active': ['Você não pode desativar o próprio usuário.']})
            if dados.get('platform_role') and dados['platform_role'] != PLATFORM_ADMIN:
                raise ValidationError(
                    {'platform_role': ['Você não pode remover o próprio papel de PLATFORM_ADMIN.']}
                )

        alvo_eh_admin_ativo = alvo.is_active and obter_papel_plataforma(alvo) == PLATFORM_ADMIN
        removendo_admin = dados.get('is_active') is False or (
            'platform_role' in dados and dados['platform_role'] != PLATFORM_ADMIN
        )
        if alvo_eh_admin_ativo and removendo_admin and _contar_platform_admins_ativos() <= 1:
            raise ValidationError(
                {'detail': 'Não é possível remover ou desativar o último PLATFORM_ADMIN ativo da plataforma.'}
            )

        campos = []
        for campo in ('email', 'first_name', 'last_name', 'platform_role', 'is_active'):
            if campo in dados:
                setattr(alvo, campo, dados[campo])
                campos.append(campo)
        if dados.get('password'):
            alvo.set_password(dados['password'])
            campos.append('password')
        if campos:
            alvo.save(update_fields=campos)

        registrar_audit_log(
            acao='PLATFORM_USER_UPDATED',
            usuario=request.user,
            metadados={'target_user_id': alvo.pk, 'campos': [c for c in campos if c != 'password']},
            request=request,
        )
        return Response(PlatformTeamUserSerializer(alvo).data)


class PlatformImpersonationStartView(APIView):
    """
    ``POST /api/platform/impersonation/start/``

    Gera um JWT temporário de 30 minutos para ``PLATFORM_ADMIN`` ou
    ``PLATFORM_SUPPORT`` operar em modo assistido exclusivamente no tenant alvo,
    registrando o início no ``PlatformAuditLog``.
    """

    permission_classes = [IsAuthenticated, IsPlatformSupportOrAdmin]

    def post(self, request: Request) -> Response:
        entrada = ImpersonationStartSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        empresa = _obter_tenant_ou_404(entrada.validated_data['tenant_slug'])
        motivo = entrada.validated_data.get('motivo', '')

        papel = obter_papel_plataforma(request.user)
        impersonation_id = str(uuid.uuid4())
        token = AccessToken.for_user(request.user)
        token.set_exp(lifetime=IMPERSONATION_LIFETIME)
        token['impersonation'] = True
        token['impersonation_id'] = impersonation_id
        token['impersonated_by'] = request.user.pk
        token['impersonated_by_username'] = request.user.username
        token['impersonated_role'] = papel
        token['impersonated_tenant_id'] = empresa.pk
        token['impersonated_tenant_slug'] = empresa.slug
        token['impersonated_tenant_nome'] = empresa.nome

        registrar_audit_log(
            acao='IMPERSONATION_STARTED',
            usuario=request.user,
            tenant_alvo=empresa,
            metadados={
                'impersonation_id': impersonation_id,
                'role': papel,
                'motivo': motivo,
                'expires_in_seconds': int(IMPERSONATION_LIFETIME.total_seconds()),
            },
            request=request,
        )

        return Response(
            {
                'access': str(token),
                'expires_in': int(IMPERSONATION_LIFETIME.total_seconds()),
                'impersonation': {
                    'ativo': True,
                    'impersonation_id': impersonation_id,
                    'empresa_id': empresa.pk,
                    'empresa_slug': empresa.slug,
                    'empresa_nome': empresa.nome,
                    'iniciado_por': request.user.username,
                    'papel': papel,
                },
            }
        )


class PlatformImpersonationEndView(APIView):
    """
    ``POST /api/platform/impersonation/end/``

    Registra o encerramento explícito da sessão de Impersonation no ``PlatformAuditLog``.
    Aceita tanto o próprio token temporário quanto o token normal da plataforma.
    """

    permission_classes = [IsAuthenticated, IsPlatformSupportOrAdmin]
    permitir_em_impersonation = True

    def post(self, request: Request) -> Response:
        info = obter_impersonation_da_requisicao(request)
        tenant_slug = (info or {}).get('empresa_slug') or request.data.get('tenant_slug')
        impersonation_id = (info or {}).get('impersonation_id') or request.data.get('impersonation_id')
        empresa = Empresa.objects.filter(slug=tenant_slug).first() if tenant_slug else None

        registrar_audit_log(
            acao='IMPERSONATION_ENDED',
            usuario=request.user,
            tenant_alvo=empresa,
            metadados={
                'impersonation_id': impersonation_id,
                'role': obter_papel_plataforma(request.user),
            },
            request=request,
        )
        return Response({'detail': 'Acesso assistido encerrado com sucesso.'})


class PlatformAuditLogListView(APIView):
    """``GET /api/platform/audit-logs/``: logs de auditoria e operações para Admin/Suporte."""

    permission_classes = [IsAuthenticated, IsPlatformSupportOrAdmin]

    def get(self, request: Request) -> Response:
        qs = PlatformAuditLog.objects.select_related('usuario', 'tenant_alvo').order_by('-timestamp', '-id')
        tenant_slug = (request.query_params.get('tenant_slug') or '').strip()
        if tenant_slug:
            qs = qs.filter(tenant_alvo__slug=tenant_slug)
        acao = (request.query_params.get('acao') or '').strip()
        if acao:
            qs = qs.filter(acao__icontains=acao)
        return Response(PlatformAuditLogSerializer(qs[:200], many=True).data)


class PlatformBillingStripeStatusView(APIView):
    """
    ``GET /api/platform/billing/stripe-status/``: informa se a Stripe está
    configurada, em qual modo (``test`` / ``live`` / ``unconfigured``) e se o
    webhook secret está presente. Jamais expõe a chave secreta.
    """

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request: Request) -> Response:
        return Response(get_payment_gateway().get_status())


class PlatformBillingInvoicesView(APIView):
    """``GET /api/platform/billing/invoices/``: todas as faturas SaaS (somente ``PLATFORM_ADMIN``)."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request: Request) -> Response:
        qs = FaturaSaaS.objects.select_related('empresa', 'assinatura').order_by('-vencimento', '-criado_em')
        status_filtro = (request.query_params.get('status') or '').strip().upper()
        if status_filtro in FaturaSaaS.Status.values:
            qs = qs.filter(status=status_filtro)
        tenant_slug = (request.query_params.get('tenant_slug') or '').strip()
        if tenant_slug:
            qs = qs.filter(empresa__slug=tenant_slug)
        return Response(FaturaSaaSSerializer(qs[:200], many=True).data)


class PlatformBillingCheckoutLinkView(APIView):
    """``POST /api/platform/billing/tenants/<slug>/checkout-link/``: gera link de checkout para o tenant."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request: Request, slug: str) -> Response:
        empresa = _obter_tenant_ou_404(slug)
        entrada = PlatformCheckoutLinkSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)

        plano_id = entrada.validated_data.get('plano_id')
        if plano_id:
            plano = Plano.objects.filter(pk=plano_id, ativo=True).first()
        else:
            assinatura = getattr(empresa, 'assinatura', None)
            plano = assinatura.plano if assinatura is not None else None
        if plano is None:
            raise NotFound('Plano ativo não encontrado.')

        try:
            sessao = get_payment_gateway().create_checkout_session(empresa, plano)
        except PaymentGatewayNotConfiguredError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except PaymentGatewayError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        registrar_audit_log(
            acao='PLATFORM_CHECKOUT_LINK_CREATED',
            usuario=request.user,
            tenant_alvo=empresa,
            metadados={'plano_id': plano.pk, 'plano_nome': plano.nome, 'session_id': sessao['id']},
            request=request,
        )
        return Response({'session_id': sessao['id'], 'checkout_url': sessao['url']})


class PlatformBillingInvoiceSubscriptionView(APIView):
    """
    ``POST /api/platform/billing/tenants/<slug>/invoice-subscription/``:
    cria assinatura recorrente mensal via fatura/boleto (``collection_method='send_invoice'``),
    protege contra assinatura duplicada, atualiza ``Assinatura`` e registra ``FaturaSaaS`` inicial.
    """

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request: Request, slug: str) -> Response:
        empresa = _obter_tenant_ou_404(slug)
        entrada = PlatformInvoiceSubscriptionSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)

        if not (empresa.email_financeiro or '').strip():
            raise ValidationError(
                {
                    'email_financeiro': [
                        'Cadastre o e-mail financeiro desta empresa antes de criar uma assinatura por fatura/boleto.'
                    ]
                }
            )

        assinatura = getattr(empresa, 'assinatura', None) or criar_assinatura_inicial(empresa)
        if assinatura.stripe_subscription_id and assinatura.status != Assinatura.Status.CANCELED:
            raise ValidationError(
                {
                    'detail': (
                        f'Esta empresa já possui uma assinatura Stripe ativa ou pendente '
                        f'({assinatura.stripe_subscription_id}). Cancele ou gerencie a assinatura atual '
                        'antes de criar uma nova para evitar cobrança duplicada.'
                    )
                }
            )

        plano_id = entrada.validated_data.get('plano_id')
        plano = Plano.objects.filter(pk=plano_id, ativo=True).first() if plano_id else assinatura.plano
        if plano is None:
            raise NotFound('Plano ativo não encontrado.')

        dias_vencimento = entrada.validated_data['dias_vencimento']
        try:
            resultado = get_payment_gateway().create_invoice_subscription(
                empresa,
                plano,
                days_until_due=dias_vencimento,
            )
        except PaymentGatewayNotConfiguredError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except PaymentGatewayError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        invoice_data = resultado.get('invoice') or {}
        with transaction.atomic():
            assinatura.plano = plano
            assinatura.stripe_customer_id = resultado['customer_id']
            assinatura.gateway_customer_id = resultado['customer_id']
            assinatura.stripe_subscription_id = resultado['subscription_id']
            period_end = _ts_para_datetime(resultado.get('current_period_end'))
            if period_end is not None:
                assinatura.current_period_end = period_end
                assinatura.data_vencimento = timezone.localtime(period_end).date()
            if (resultado.get('status') or '').lower() == 'active':
                assinatura.status = Assinatura.Status.ACTIVE
            else:
                assinatura.status = Assinatura.Status.PENDING_PAYMENT
            if assinatura.dias_carencia == 0 and plano.dias_carencia_padrao:
                assinatura.dias_carencia = plano.dias_carencia_padrao
            assinatura.save()

            fatura = None
            if invoice_data.get('id'):
                fatura = _upsert_fatura(
                    empresa,
                    invoice_data,
                    assinatura=assinatura,
                    descricao=f'Assinatura mensal — {plano.nome}',
                )

        registrar_audit_log(
            acao='PLATFORM_INVOICE_SUBSCRIPTION_CREATED',
            usuario=request.user,
            tenant_alvo=empresa,
            metadados={
                'plano_id': plano.pk,
                'plano_nome': plano.nome,
                'dias_vencimento': dias_vencimento,
                'stripe_subscription_id': resultado['subscription_id'],
                'stripe_invoice_id': invoice_data.get('id'),
            },
            request=request,
        )
        return Response(
            {
                'subscription_id': resultado['subscription_id'],
                'status': assinatura.status,
                'hosted_invoice_url': fatura.hosted_invoice_url if fatura else invoice_data.get('hosted_invoice_url', ''),
                'invoice_pdf': fatura.invoice_pdf if fatura else invoice_data.get('invoice_pdf', ''),
                'fatura': FaturaSaaSSerializer(fatura).data if fatura else None,
            },
            status=status.HTTP_201_CREATED,
        )


class PlatformBillingOneTimeChargeView(APIView):
    """
    ``POST /api/platform/billing/tenants/<slug>/one-time-charge/``:
    emite cobrança avulsa (ex.: setup/implantação) via fatura Stripe e registra
    em ``FaturaSaaS`` sem vincular/alterar a assinatura mensal.
    """

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request: Request, slug: str) -> Response:
        empresa = _obter_tenant_ou_404(slug)
        entrada = PlatformOneTimeChargeSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)

        if not (empresa.email_financeiro or '').strip():
            raise ValidationError(
                {
                    'email_financeiro': [
                        'Cadastre o e-mail financeiro desta empresa antes de emitir uma cobrança avulsa.'
                    ]
                }
            )

        descricao = entrada.validated_data['descricao']
        valor = entrada.validated_data['valor']
        dias_vencimento = entrada.validated_data['dias_vencimento']

        try:
            resultado = get_payment_gateway().create_one_time_invoice(
                empresa,
                descricao=descricao,
                valor=valor,
                days_until_due=dias_vencimento,
            )
        except PaymentGatewayNotConfiguredError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except PaymentGatewayError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        invoice_data = resultado.get('invoice') or {}
        fatura = _upsert_fatura(
            empresa,
            invoice_data,
            assinatura=None,
            descricao=descricao,
        )

        registrar_audit_log(
            acao='PLATFORM_ONE_TIME_CHARGE_CREATED',
            usuario=request.user,
            tenant_alvo=empresa,
            metadados={
                'descricao': descricao,
                'valor': str(valor),
                'dias_vencimento': dias_vencimento,
                'stripe_invoice_id': invoice_data.get('id'),
            },
            request=request,
        )
        return Response(
            {
                'invoice_id': invoice_data.get('id'),
                'hosted_invoice_url': fatura.hosted_invoice_url if fatura else invoice_data.get('hosted_invoice_url', ''),
                'invoice_pdf': fatura.invoice_pdf if fatura else invoice_data.get('invoice_pdf', ''),
                'fatura': FaturaSaaSSerializer(fatura).data if fatura else None,
            },
            status=status.HTTP_201_CREATED,
        )


class PlatformBillingTenantUsagePreviewView(APIView):
    """
    ``GET /api/platform/billing/tenants/<slug>/usage-preview/``:
    retorna a prévia completa do ciclo aberto (mensalidade + Pedidos PAP por faixa +
    Taxa GROSS por vendas instaladas + total projetado) e os últimos lançamentos faturados.
    """

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request: Request, slug: str) -> Response:
        empresa = Empresa.objects.filter(slug=slug).first()
        if empresa is None:
            raise NotFound('Empresa não encontrada.')
        assinatura = (
            Assinatura.objects.select_related('empresa', 'plano')
            .filter(empresa=empresa)
            .first()
        )
        if assinatura is None:
            assinatura = criar_assinatura_inicial(empresa)
            assinatura = (
                Assinatura.objects.select_related('empresa', 'plano')
                .get(pk=assinatura.pk)
            )

        previa = simular_consumo_atual(assinatura, limite_amostra=50, incluir_diagnostico=True)
        diagnostico = previa.get('diagnostico') or {}
        lancamentos = list(
            ConsumoVendaFaturada.objects.filter(empresa=empresa)
            .order_by('-criado_em', '-id')[:50]
            .values(
                'id',
                'stripe_invoice_id',
                'venda_id',
                'pedido_pap_snapshot',
                'tipo_evento',
                'competencia_inicio',
                'competencia_fim',
                'criado_em',
            )
        )
        for item in lancamentos:
            for campo_dt in ('competencia_inicio', 'competencia_fim', 'criado_em'):
                if item.get(campo_dt) is not None:
                    item[campo_dt] = item[campo_dt].isoformat()

        faturas = FaturaSaaS.objects.filter(empresa=empresa).order_by('-vencimento', '-criado_em')[:12]

        return Response(
            {
                'empresa': {
                    'id': empresa.pk,
                    'slug': empresa.slug,
                    'nome': empresa.nome,
                },
                'plano': PlatformPlanAdminSerializer(assinatura.plano).data,
                'assinatura': {
                    'id': assinatura.pk,
                    'status': assinatura.status,
                    'inicio_cobranca_variavel': (
                        assinatura.inicio_cobranca_variavel.isoformat()
                        if assinatura.inicio_cobranca_variavel
                        else None
                    ),
                    'current_period_end': (
                        assinatura.current_period_end.isoformat()
                        if assinatura.current_period_end
                        else None
                    ),
                    'data_vencimento': assinatura.data_vencimento.isoformat(),
                },
                'previa': previa,
                'diagnostico': diagnostico,
                'vendas_pendentes': previa.get('vendas_pendentes', []),
                'ultimos_lancamentos': lancamentos,
                'faturas_recentes': FaturaSaaSSerializer(faturas, many=True).data,
            }
        )


class PlatformBillingWebhooksView(APIView):
    """``GET /api/platform/billing/webhooks/``: logs de webhook Stripe (somente ``PLATFORM_ADMIN``)."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request: Request) -> Response:
        qs = WebhookEventLog.objects.order_by('-processed_at', '-id')
        status_filtro = (request.query_params.get('status') or '').strip().upper()
        if status_filtro in WebhookEventLog.Status.values:
            qs = qs.filter(status=status_filtro)
        event_type = (request.query_params.get('event_type') or '').strip()
        if event_type:
            qs = qs.filter(event_type__icontains=event_type)
        return Response(WebhookEventLogSerializer(qs[:200], many=True).data)
