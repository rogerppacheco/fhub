"""
Interface abstrata (Adapter Pattern) para provedores de pagamento recorrente.
"""
from abc import ABC, abstractmethod
from typing import Any


class PaymentGatewayError(Exception):
    """Erro operacional retornado pelo provedor de pagamento."""


class PaymentGatewayNotConfiguredError(PaymentGatewayError):
    """Credenciais ou configuração obrigatória do gateway ausentes."""


class BasePaymentGateway(ABC):
    """Contrato desacoplado que qualquer gateway (Stripe, Asaas, etc.) deve cumprir."""

    @abstractmethod
    def get_or_create_customer(self, empresa: Any) -> str:
        """Retorna o ID do cliente no gateway para ``empresa``, criando-o se necessário."""

    @abstractmethod
    def create_checkout_session(
        self,
        empresa: Any,
        plano: Any,
        *,
        success_url: str | None = None,
        cancel_url: str | None = None,
    ) -> dict[str, Any]:
        """Cria uma sessão de checkout de assinatura recorrente e retorna ``{id, url}``."""

    @abstractmethod
    def create_billing_portal_session(
        self,
        empresa: Any,
        *,
        return_url: str | None = None,
    ) -> dict[str, Any]:
        """Cria uma sessão do portal do cliente para cartão/faturas e retorna ``{id, url}``."""

    @abstractmethod
    def cancel_subscription(self, subscription_id: str) -> dict[str, Any]:
        """Cancela a assinatura recorrente no gateway."""

    @abstractmethod
    def construct_webhook_event(self, payload: bytes, sig_header: str) -> dict[str, Any]:
        """Valida a assinatura criptográfica do webhook e devolve o evento decodificado."""
