"""
Endpoints de Billing do tenant (``/api/billing/``) e Webhook Stripe.

Todas as rotas sob ``/api/billing/`` são isentas do paywall HTTP 402 para que um
tenant inadimplente ou suspenso consiga consultar seu plano e regularizar o
pagamento via Stripe Checkout ou Customer Portal.
"""
import logging

from django.http import HttpResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST
from rest_framework import status
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from tenants.permissions import IsTenantMember
from tenants.platform_permissions import (
    PLATFORM_SUPPORT,
    obter_impersonation_da_requisicao,
    registrar_audit_log,
)
from usuarios.permissions import administra_a_empresa

from .gateways import (
    PaymentGatewayError,
    PaymentGatewayNotConfiguredError,
    get_payment_gateway,
)
from .models import Assinatura, FaturaSaaS, Plano
from .serializers import (
    AssinaturaDetalheSerializer,
    BillingPortalRequestSerializer,
    CheckoutSessionRequestSerializer,
    FaturaSaaSSerializer,
    PlanoSaaSSerializer,
)
from .services import criar_assinatura_inicial
from .usage_service import simular_consumo_atual
from .webhook_handlers import processar_evento_stripe

logger = logging.getLogger(__name__)


def _bloquear_suporte_em_impersonation(request: Request) -> None:
    """
    Ajuste de segurança: durante Impersonation iniciado por ``PLATFORM_SUPPORT``,
    bloqueia ações financeiras de Checkout ou Customer Portal (HTTP 403).
    """
    impersonation = obter_impersonation_da_requisicao(request)
    if impersonation is not None and impersonation.get('impersonated_role') == PLATFORM_SUPPORT:
        raise PermissionDenied(
            'Usuários de suporte em acesso assistido não podem iniciar checkout ou acessar o portal financeiro.'
        )


def _exigir_gestor_para_pagamento(request: Request) -> None:
    _bloquear_suporte_em_impersonation(request)
    if not administra_a_empresa(request.user):
        raise PermissionDenied('Apenas gestores da empresa podem gerenciar a assinatura e pagamentos.')


def _obter_empresa_da_requisicao(request: Request):
    empresa = getattr(request, 'empresa', None)
    if empresa is None:
        raise ValidationError({'detail': 'Informe a empresa no cabeçalho X-Tenant-Slug.'})
    return empresa


class MeuPlanoView(APIView):
    """``GET /api/billing/meu-plano/``: plano atual, planos disponíveis e faturas do tenant."""

    permission_classes = [IsAuthenticated, IsTenantMember]

    def get(self, request: Request) -> Response:
        empresa = _obter_empresa_da_requisicao(request)
        assinatura = (
            Assinatura.objects.select_related('plano')
            .filter(empresa=empresa)
            .first()
        )
        if assinatura is None:
            assinatura = criar_assinatura_inicial(empresa)

        planos = Plano.objects.filter(ativo=True).order_by('preco_mensal', 'nome')
        faturas = FaturaSaaS.objects.filter(empresa=empresa).order_by('-vencimento', '-criado_em')[:50]
        impersonation = obter_impersonation_da_requisicao(request)
        pode_gerenciar = administra_a_empresa(request.user) and not (
            impersonation is not None and impersonation.get('impersonated_role') == PLATFORM_SUPPORT
        )
        consumo_parcial = (
            simular_consumo_atual(assinatura) if assinatura.plano.cobra_por_uso else None
        )

        return Response(
            {
                'empresa': {
                    'id': empresa.pk,
                    'slug': empresa.slug,
                    'nome': empresa.nome,
                    'status': empresa.status,
                },
                'assinatura': AssinaturaDetalheSerializer(assinatura).data,
                'consumo_parcial': consumo_parcial,
                'planos_disponiveis': PlanoSaaSSerializer(planos, many=True).data,
                'faturas': FaturaSaaSSerializer(faturas, many=True).data,
                'pode_gerenciar_pagamento': pode_gerenciar,
            }
        )


class CriarCheckoutSessionView(APIView):
    """``POST /api/billing/checkout/``: abre Stripe Checkout Session para assinar/trocar plano."""

    permission_classes = [IsAuthenticated, IsTenantMember]

    def post(self, request: Request) -> Response:
        empresa = _obter_empresa_da_requisicao(request)
        _exigir_gestor_para_pagamento(request)

        entrada = CheckoutSessionRequestSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)

        plano = Plano.objects.filter(pk=entrada.validated_data['plano_id'], ativo=True).first()
        if plano is None:
            raise NotFound('Plano não encontrado ou inativo.')

        gateway = get_payment_gateway()
        try:
            sessao = gateway.create_checkout_session(
                empresa,
                plano,
                success_url=entrada.validated_data.get('success_url') or None,
                cancel_url=entrada.validated_data.get('cancel_url') or None,
            )
        except PaymentGatewayNotConfiguredError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except PaymentGatewayError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        registrar_audit_log(
            acao='BILLING_CHECKOUT_CREATED',
            usuario=request.user,
            tenant_alvo=empresa,
            metadados={'plano_id': plano.pk, 'plano_nome': plano.nome, 'session_id': sessao['id']},
            request=request,
        )
        return Response({'session_id': sessao['id'], 'checkout_url': sessao['url']})


class CriarBillingPortalSessionView(APIView):
    """``POST /api/billing/portal/``: abre Stripe Customer Portal para cartão e faturas."""

    permission_classes = [IsAuthenticated, IsTenantMember]

    def post(self, request: Request) -> Response:
        empresa = _obter_empresa_da_requisicao(request)
        _exigir_gestor_para_pagamento(request)

        entrada = BillingPortalRequestSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)

        gateway = get_payment_gateway()
        try:
            portal = gateway.create_billing_portal_session(
                empresa,
                return_url=entrada.validated_data.get('return_url') or None,
            )
        except PaymentGatewayNotConfiguredError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except PaymentGatewayError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        registrar_audit_log(
            acao='BILLING_PORTAL_OPENED',
            usuario=request.user,
            tenant_alvo=empresa,
            metadados={'portal_id': portal['id']},
            request=request,
        )
        return Response({'portal_id': portal['id'], 'portal_url': portal['url']})


@csrf_exempt
@require_POST
def stripe_webhook_view(request) -> HttpResponse:
    """
    ``POST /api/billing/webhooks/stripe/``

    Lê o corpo bruto (``request.body``), valida obrigatoriamente a assinatura com
    ``stripe.Webhook.construct_event`` e processa de forma atômica e idempotente.
    """
    payload = request.body
    sig_header = request.META.get('HTTP_STRIPE_SIGNATURE', '')
    gateway = get_payment_gateway()

    try:
        event = gateway.construct_webhook_event(payload, sig_header)
    except (PaymentGatewayError, PaymentGatewayNotConfiguredError) as exc:
        logger.warning('Webhook Stripe rejeitado: %s', exc)
        return JsonResponse({'detail': str(exc)}, status=400)

    try:
        resultado = processar_evento_stripe(event)
    except ValueError as exc:
        return JsonResponse({'detail': str(exc)}, status=400)
    except Exception:
        return JsonResponse({'detail': 'Erro interno ao processar evento Stripe.'}, status=500)

    return JsonResponse(resultado, status=200)
