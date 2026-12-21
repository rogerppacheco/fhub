"""
Implementação Stripe do ``BasePaymentGateway`` usando o SDK oficial ``stripe``.
"""
import os
from typing import Any

import stripe
from django.conf import settings

from .base import (
    BasePaymentGateway,
    PaymentGatewayError,
    PaymentGatewayNotConfiguredError,
)


def _env_or_setting(name: str, default: str = '') -> str:
    val = getattr(settings, name, None)
    if val:
        return str(val)
    return os.environ.get(name, default)


def _formatar_url_tenant(template: str, empresa: Any) -> str:
    if '{slug}' in template:
        return template.replace('{slug}', getattr(empresa, 'slug', ''))
    return template


class StripeGateway(BasePaymentGateway):
    """Adaptador isolado para o Stripe Billing."""

    def __init__(
        self,
        *,
        secret_key: str | None = None,
        publishable_key: str | None = None,
        webhook_secret: str | None = None,
        success_url: str | None = None,
        cancel_url: str | None = None,
    ):
        self.secret_key = secret_key if secret_key is not None else _env_or_setting('STRIPE_SECRET_KEY')
        self.publishable_key = (
            publishable_key if publishable_key is not None else _env_or_setting('STRIPE_PUBLISHABLE_KEY')
        )
        self.webhook_secret = (
            webhook_secret if webhook_secret is not None else _env_or_setting('STRIPE_WEBHOOK_SECRET')
        )
        self.success_url = (
            success_url
            if success_url is not None
            else _env_or_setting(
                'STRIPE_SUCCESS_URL',
                'http://localhost:3000/t/{slug}/meu-plano?checkout=success',
            )
        )
        self.cancel_url = (
            cancel_url
            if cancel_url is not None
            else _env_or_setting(
                'STRIPE_CANCEL_URL',
                'http://localhost:3000/t/{slug}/meu-plano?checkout=canceled',
            )
        )

    def _garantir_api_key(self) -> None:
        if not self.secret_key:
            raise PaymentGatewayNotConfiguredError(
                'STRIPE_SECRET_KEY não configurada no ambiente.'
            )
        stripe.api_key = self.secret_key

    def get_or_create_customer(self, empresa: Any) -> str:
        assinatura = getattr(empresa, 'assinatura', None)
        customer_id = (
            getattr(empresa, 'stripe_customer_id', None)
            or (getattr(assinatura, 'stripe_customer_id', None) if assinatura else None)
            or (
                assinatura.gateway_customer_id
                if assinatura and (assinatura.gateway_customer_id or '').startswith('cus_')
                else None
            )
        )
        if customer_id:
            self._persistir_customer_id(empresa, assinatura, customer_id)
            return customer_id

        self._garantir_api_key()
        try:
            customer = stripe.Customer.create(
                name=empresa.nome,
                metadata={
                    'empresa_id': str(empresa.pk),
                    'empresa_slug': empresa.slug,
                    'cnpj': empresa.cnpj or '',
                },
            )
        except Exception as exc:
            raise PaymentGatewayError(f'Falha ao criar cliente na Stripe: {exc}') from exc

        customer_id = customer['id']
        self._persistir_customer_id(empresa, assinatura, customer_id)
        return customer_id

    @staticmethod
    def _persistir_customer_id(empresa: Any, assinatura: Any, customer_id: str) -> None:
        if getattr(empresa, 'stripe_customer_id', None) != customer_id:
            type(empresa).objects.filter(pk=empresa.pk).update(stripe_customer_id=customer_id)
            empresa.stripe_customer_id = customer_id
        if assinatura is not None and (
            assinatura.stripe_customer_id != customer_id
            or assinatura.gateway_customer_id != customer_id
        ):
            type(assinatura).objects.filter(pk=assinatura.pk).update(
                stripe_customer_id=customer_id,
                gateway_customer_id=customer_id,
            )
            assinatura.stripe_customer_id = customer_id
            assinatura.gateway_customer_id = customer_id

    def create_checkout_session(
        self,
        empresa: Any,
        plano: Any,
        *,
        success_url: str | None = None,
        cancel_url: str | None = None,
    ) -> dict[str, Any]:
        if not getattr(plano, 'stripe_price_id', ''):
            raise PaymentGatewayError(
                f'O plano "{plano.nome}" não possui stripe_price_id configurado.'
            )

        self._garantir_api_key()
        customer_id = self.get_or_create_customer(empresa)
        url_sucesso = _formatar_url_tenant(success_url or self.success_url, empresa)
        url_cancel = _formatar_url_tenant(cancel_url or self.cancel_url, empresa)

        metadata = {
            'empresa_id': str(empresa.pk),
            'empresa_slug': empresa.slug,
            'plano_id': str(plano.pk),
        }
        try:
            session = stripe.checkout.Session.create(
                mode='subscription',
                customer=customer_id,
                line_items=[{'price': plano.stripe_price_id, 'quantity': 1}],
                success_url=url_sucesso,
                cancel_url=url_cancel,
                metadata=metadata,
                subscription_data={'metadata': metadata},
                allow_promotion_codes=True,
            )
        except Exception as exc:
            raise PaymentGatewayError(f'Falha ao criar Checkout Session na Stripe: {exc}') from exc

        return {'id': session['id'], 'url': session['url']}

    def create_billing_portal_session(
        self,
        empresa: Any,
        *,
        return_url: str | None = None,
    ) -> dict[str, Any]:
        self._garantir_api_key()
        customer_id = self.get_or_create_customer(empresa)
        destino = _formatar_url_tenant(return_url or self.cancel_url, empresa)
        try:
            portal = stripe.billing_portal.Session.create(
                customer=customer_id,
                return_url=destino,
            )
        except Exception as exc:
            raise PaymentGatewayError(
                f'Falha ao criar sessão do Stripe Customer Portal: {exc}'
            ) from exc

        return {'id': portal['id'], 'url': portal['url']}

    def cancel_subscription(self, stripe_subscription_id: str) -> dict[str, Any]:
        if not stripe_subscription_id:
            raise PaymentGatewayError('stripe_subscription_id é obrigatório para cancelamento.')
        self._garantir_api_key()
        try:
            result = stripe.Subscription.cancel(stripe_subscription_id)
        except Exception as exc:
            raise PaymentGatewayError(f'Falha ao cancelar assinatura na Stripe: {exc}') from exc
        return {'id': result['id'], 'status': result.get('status')}

    def construct_webhook_event(self, payload: bytes, sig_header: str) -> dict[str, Any]:
        if not self.webhook_secret:
            raise PaymentGatewayNotConfiguredError(
                'STRIPE_WEBHOOK_SECRET não configurada no ambiente.'
            )
        if not sig_header:
            raise PaymentGatewayError('Cabeçalho Stripe-Signature ausente.')
        try:
            return stripe.Webhook.construct_event(payload, sig_header, self.webhook_secret)
        except stripe.error.SignatureVerificationError as exc:
            raise PaymentGatewayError('Assinatura de webhook Stripe inválida.') from exc
        except ValueError as exc:
            raise PaymentGatewayError('Payload de webhook Stripe inválido.') from exc
