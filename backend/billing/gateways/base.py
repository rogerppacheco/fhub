"""
Interface abstrata (Adapter Pattern) para provedores de pagamento recorrente.
"""
from abc import ABC, abstractmethod
from decimal import Decimal
from typing import Any


class PaymentGatewayError(Exception):
    """Erro operacional retornado pelo provedor de pagamento."""


class PaymentGatewayNotConfiguredError(PaymentGatewayError):
    """Credenciais ou configuração obrigatória do gateway ausentes."""


class BasePaymentGateway(ABC):
    """Contrato desacoplado que qualquer gateway (Stripe, Asaas, etc.) deve cumprir."""

    @abstractmethod
    def get_status(self) -> dict[str, Any]:
        """Retorna estado da integração sem jamais expor credenciais secretas."""

    @abstractmethod
    def sync_plan_to_stripe(
        self,
        plano: Any,
        *,
        preco_anterior: Decimal | None = None,
    ) -> dict[str, Any]:
        """Sincroniza produto e preço recorrente mensal do plano com o gateway."""

    @abstractmethod
    def get_or_create_customer(self, empresa: Any, *, sync_details: bool = False) -> str:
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
    def create_invoice_subscription(
        self,
        empresa: Any,
        plano: Any,
        *,
        days_until_due: int = 5,
    ) -> dict[str, Any]:
        """Cria assinatura recorrente via fatura/boleto (``send_invoice``) e retorna assinatura + fatura inicial."""

    @abstractmethod
    def create_one_time_invoice(
        self,
        empresa: Any,
        *,
        descricao: str,
        valor: Decimal,
        days_until_due: int = 5,
    ) -> dict[str, Any]:
        """Cria, finaliza e envia uma cobrança avulsa (ex.: setup/implantação) via fatura."""

    @abstractmethod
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
        """Adiciona um item de consumo variável a uma fatura rascunho de forma idempotente."""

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
