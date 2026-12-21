"""
Implementação Stripe do ``BasePaymentGateway`` usando o SDK oficial ``stripe``.
"""
import os
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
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


def _decimal_para_centavos(valor: Any) -> int:
    """Converte um valor monetário BRL para centavos inteiros usando ``Decimal`` (nunca ``float``)."""
    try:
        dec = Decimal(str(valor)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    except (InvalidOperation, TypeError, ValueError) as exc:
        raise PaymentGatewayError('Valor monetário inválido.') from exc
    return int((dec * Decimal('100')).to_integral_value(rounding=ROUND_HALF_UP))


def _para_dict_stripe(obj: Any) -> dict[str, Any]:
    if obj is None:
        return {}
    if isinstance(obj, dict):
        return obj
    if hasattr(obj, 'to_dict_recursive'):
        return obj.to_dict_recursive()
    return dict(obj)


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

    def get_status(self) -> dict[str, Any]:
        key = (self.secret_key or '').strip()
        if not key:
            mode = 'unconfigured'
            configured = False
        elif key.startswith(('sk_test_', 'rk_test_')):
            mode = 'test'
            configured = True
        elif key.startswith(('sk_live_', 'rk_live_')):
            mode = 'live'
            configured = True
        else:
            mode = 'test' if 'test' in key.lower() else 'live'
            configured = True
        return {
            'configured': configured,
            'mode': mode,
            'webhook_configured': bool((self.webhook_secret or '').strip()),
        }

    def _garantir_api_key(self) -> None:
        if not (self.secret_key or '').strip():
            raise PaymentGatewayNotConfiguredError(
                'STRIPE_SECRET_KEY não configurada no ambiente.'
            )
        stripe.api_key = self.secret_key

    def sync_plan_to_stripe(
        self,
        plano: Any,
        *,
        preco_anterior: Decimal | None = None,
    ) -> dict[str, Any]:
        self._garantir_api_key()
        centavos = _decimal_para_centavos(plano.preco_mensal)
        if centavos <= 0:
            raise PaymentGatewayError(
                f'O plano "{plano.nome}" precisa ter valor mensal maior que R$ 0,00 para sincronizar com a Stripe.'
            )

        campos_atualizados: list[str] = []
        product_id = (getattr(plano, 'stripe_product_id', '') or '').strip()
        if not product_id:
            try:
                product = stripe.Product.create(
                    name=plano.nome,
                    metadata={'plano_id': str(plano.pk)},
                )
            except Exception as exc:
                raise PaymentGatewayError(f'Falha ao criar produto na Stripe: {exc}') from exc
            product_id = product['id']
            plano.stripe_product_id = product_id
            campos_atualizados.append('stripe_product_id')
        else:
            try:
                stripe.Product.modify(
                    product_id,
                    name=plano.nome,
                    metadata={'plano_id': str(plano.pk)},
                )
            except Exception as exc:
                raise PaymentGatewayError(f'Falha ao atualizar produto na Stripe: {exc}') from exc

        preco_atual_dec = Decimal(str(plano.preco_mensal)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        preco_mudou = (
            preco_anterior is not None
            and Decimal(str(preco_anterior)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP) != preco_atual_dec
        )
        price_id_anterior = (getattr(plano, 'stripe_price_id', '') or '').strip()
        price_rotated = False

        if not price_id_anterior or preco_mudou:
            try:
                price = stripe.Price.create(
                    product=product_id,
                    unit_amount=centavos,
                    currency='brl',
                    recurring={'interval': 'month'},
                    metadata={'plano_id': str(plano.pk)},
                )
            except Exception as exc:
                raise PaymentGatewayError(f'Falha ao criar preço mensal na Stripe: {exc}') from exc

            novo_price_id = price['id']
            plano.stripe_price_id = novo_price_id
            campos_atualizados.append('stripe_price_id')

            if price_id_anterior and price_id_anterior != novo_price_id:
                try:
                    stripe.Price.modify(price_id_anterior, active=False)
                except Exception as exc:
                    raise PaymentGatewayError(
                        f'Novo preço criado ({novo_price_id}), mas falhou ao arquivar preço antigo ({price_id_anterior}): {exc}'
                    ) from exc
                price_rotated = True

        if campos_atualizados:
            plano.save(update_fields=list(dict.fromkeys(campos_atualizados)))

        return {
            'stripe_product_id': plano.stripe_product_id,
            'stripe_price_id': plano.stripe_price_id,
            'price_rotated': price_rotated,
        }

    def get_or_create_customer(self, empresa: Any, *, sync_details: bool = False) -> str:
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
        email_fin = (getattr(empresa, 'email_financeiro', None) or '').strip()
        metadata = {
            'empresa_id': str(empresa.pk),
            'empresa_slug': empresa.slug,
            'cnpj': empresa.cnpj or '',
        }

        if customer_id:
            self._persistir_customer_id(empresa, assinatura, customer_id)
            if sync_details:
                self._garantir_api_key()
                params: dict[str, Any] = {'name': empresa.nome, 'metadata': metadata}
                if email_fin:
                    params['email'] = email_fin
                try:
                    stripe.Customer.modify(customer_id, **params)
                except Exception as exc:
                    raise PaymentGatewayError(f'Falha ao atualizar cliente na Stripe: {exc}') from exc
            return customer_id

        self._garantir_api_key()
        params = {'name': empresa.nome, 'metadata': metadata}
        if email_fin:
            params['email'] = email_fin
        try:
            customer = stripe.Customer.create(**params)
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
        self._garantir_api_key()
        if not (getattr(plano, 'stripe_price_id', '') or '').strip():
            self.sync_plan_to_stripe(plano)

        customer_id = self.get_or_create_customer(
            empresa,
            sync_details=bool((getattr(empresa, 'email_financeiro', None) or '').strip()),
        )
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

    def create_invoice_subscription(
        self,
        empresa: Any,
        plano: Any,
        *,
        days_until_due: int = 5,
    ) -> dict[str, Any]:
        email_fin = (getattr(empresa, 'email_financeiro', None) or '').strip()
        if not email_fin:
            raise PaymentGatewayError(
                'A empresa precisa ter o e-mail financeiro preenchido para assinatura via fatura/boleto.'
            )

        self._garantir_api_key()
        if not (getattr(plano, 'stripe_price_id', '') or '').strip():
            self.sync_plan_to_stripe(plano)

        customer_id = self.get_or_create_customer(empresa, sync_details=True)
        metadata = {
            'empresa_id': str(empresa.pk),
            'empresa_slug': empresa.slug,
            'plano_id': str(plano.pk),
            'charge_type': 'subscription',
        }

        try:
            subscription = stripe.Subscription.create(
                customer=customer_id,
                items=[{'price': plano.stripe_price_id}],
                collection_method='send_invoice',
                days_until_due=int(days_until_due),
                metadata=metadata,
                expand=['latest_invoice'],
            )
        except Exception as exc:
            raise PaymentGatewayError(
                f'Falha ao criar assinatura por fatura na Stripe: {exc}'
            ) from exc

        sub_dict = _para_dict_stripe(subscription)
        latest_invoice = sub_dict.get('latest_invoice')
        if isinstance(latest_invoice, str):
            try:
                latest_invoice = _para_dict_stripe(stripe.Invoice.retrieve(latest_invoice))
            except Exception as exc:
                raise PaymentGatewayError(
                    f'Assinatura criada ({sub_dict.get("id")}), mas falhou ao obter a fatura inicial: {exc}'
                ) from exc
        else:
            latest_invoice = _para_dict_stripe(latest_invoice)

        inv_id = latest_invoice.get('id')
        inv_status = (latest_invoice.get('status') or '').lower()
        if inv_id and inv_status == 'draft':
            try:
                latest_invoice = _para_dict_stripe(stripe.Invoice.finalize_invoice(inv_id))
                inv_status = (latest_invoice.get('status') or '').lower()
            except Exception as exc:
                raise PaymentGatewayError(
                    f'Falha ao finalizar fatura inicial ({inv_id}) na Stripe: {exc}'
                ) from exc
        if inv_id and inv_status == 'open':
            try:
                latest_invoice = _para_dict_stripe(stripe.Invoice.send_invoice(inv_id))
            except Exception as exc:
                raise PaymentGatewayError(
                    f'Falha ao enviar fatura inicial ({inv_id}) na Stripe: {exc}'
                ) from exc

        return {
            'subscription_id': sub_dict.get('id'),
            'status': sub_dict.get('status'),
            'current_period_end': sub_dict.get('current_period_end'),
            'customer_id': customer_id,
            'invoice': latest_invoice,
        }

    def create_one_time_invoice(
        self,
        empresa: Any,
        *,
        descricao: str,
        valor: Decimal,
        days_until_due: int = 5,
    ) -> dict[str, Any]:
        email_fin = (getattr(empresa, 'email_financeiro', None) or '').strip()
        if not email_fin:
            raise PaymentGatewayError(
                'A empresa precisa ter o e-mail financeiro preenchido para emitir cobrança avulsa.'
            )

        centavos = _decimal_para_centavos(valor)
        if centavos <= 0:
            raise PaymentGatewayError('O valor da cobrança avulsa deve ser maior que R$ 0,00.')

        self._garantir_api_key()
        customer_id = self.get_or_create_customer(empresa, sync_details=True)
        metadata = {
            'charge_type': 'one_time',
            'empresa_id': str(empresa.pk),
            'empresa_slug': empresa.slug,
        }

        try:
            invoice = stripe.Invoice.create(
                customer=customer_id,
                collection_method='send_invoice',
                days_until_due=int(days_until_due),
                auto_advance=True,
                pending_invoice_items_behavior='exclude',
                description=descricao,
                metadata=metadata,
            )
            invoice_id = invoice['id']
            stripe.InvoiceItem.create(
                customer=customer_id,
                invoice=invoice_id,
                amount=centavos,
                currency='brl',
                description=descricao,
                metadata=metadata,
            )
            invoice = stripe.Invoice.finalize_invoice(invoice_id)
            invoice = stripe.Invoice.send_invoice(invoice_id)
        except Exception as exc:
            raise PaymentGatewayError(f'Falha ao criar cobrança avulsa na Stripe: {exc}') from exc

        return {
            'customer_id': customer_id,
            'invoice': _para_dict_stripe(invoice),
        }

    def add_invoice_item(
        self,
        customer_id: str,
        invoice_id: str,
        description: str,
        amount_brl: Decimal,
        *,
        idempotency_key: str,
        metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        centavos = _decimal_para_centavos(amount_brl)
        if centavos <= 0:
            raise PaymentGatewayError('O valor do item de fatura deve ser maior que R$ 0,00.')
        if not customer_id or not invoice_id:
            raise PaymentGatewayError('customer_id e invoice_id são obrigatórios para anexar item na fatura.')

        self._garantir_api_key()
        try:
            item = stripe.InvoiceItem.create(
                customer=customer_id,
                invoice=invoice_id,
                amount=centavos,
                currency='brl',
                description=description,
                metadata=metadata or {},
                idempotency_key=idempotency_key,
            )
        except Exception as exc:
            raise PaymentGatewayError(
                f'Falha ao anexar item de consumo na fatura {invoice_id} na Stripe: {exc}'
            ) from exc

        return _para_dict_stripe(item)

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
