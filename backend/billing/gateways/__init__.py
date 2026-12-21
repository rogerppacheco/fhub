"""
Factory do gateway de pagamento ativo (Adapter Pattern).
"""
from .base import BasePaymentGateway, PaymentGatewayError, PaymentGatewayNotConfiguredError
from .stripe_gateway import StripeGateway


def get_payment_gateway() -> BasePaymentGateway:
    return StripeGateway()


__all__ = [
    'BasePaymentGateway',
    'PaymentGatewayError',
    'PaymentGatewayNotConfiguredError',
    'StripeGateway',
    'get_payment_gateway',
]
