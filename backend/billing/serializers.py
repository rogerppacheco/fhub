"""
Serializers de cobrança SaaS (área do cliente e relatórios de faturamento).
"""
from rest_framework import serializers

from .models import Assinatura, FaturaSaaS, Plano, WebhookEventLog


class PlanoSaaSSerializer(serializers.ModelSerializer):
    class Meta:
        model = Plano
        fields = (
            'id',
            'nome',
            'preco_mensal',
            'max_usuarios',
            'ativo',
            'stripe_product_id',
            'stripe_price_id',
            'features',
            'dias_carencia_padrao',
            'cobra_por_uso',
            'valor_setup',
            'modo_faixa_pedido',
            'faixas_pedido_pap',
            'valor_venda_instalada',
        )


class FaturaSaaSSerializer(serializers.ModelSerializer):
    empresa_nome = serializers.CharField(source='empresa.nome', read_only=True)
    empresa_slug = serializers.CharField(source='empresa.slug', read_only=True)

    class Meta:
        model = FaturaSaaS
        fields = (
            'id',
            'empresa',
            'empresa_nome',
            'empresa_slug',
            'assinatura',
            'stripe_invoice_id',
            'valor',
            'moeda',
            'vencimento',
            'pago_em',
            'status',
            'hosted_invoice_url',
            'invoice_pdf',
            'descricao',
            'detalhes_consumo',
            'criado_em',
        )


class AssinaturaDetalheSerializer(serializers.ModelSerializer):
    plano = PlanoSaaSSerializer(read_only=True)
    bloqueada = serializers.BooleanField(read_only=True)
    dentro_da_carencia = serializers.SerializerMethodField()

    class Meta:
        model = Assinatura
        fields = (
            'id',
            'status',
            'plano',
            'stripe_customer_id',
            'stripe_subscription_id',
            'current_period_end',
            'data_vencimento',
            'dias_carencia',
            'past_due_since',
            'inicio_cobranca_variavel',
            'bloqueada',
            'dentro_da_carencia',
        )

    def get_dentro_da_carencia(self, obj: Assinatura) -> bool:
        return obj.dentro_da_carencia()


class WebhookEventLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = WebhookEventLog
        fields = (
            'id',
            'provider',
            'event_id',
            'event_type',
            'status',
            'error_message',
            'processed_at',
        )


class CheckoutSessionRequestSerializer(serializers.Serializer):
    plano_id = serializers.IntegerField(min_value=1)
    success_url = serializers.URLField(required=False, allow_blank=True)
    cancel_url = serializers.URLField(required=False, allow_blank=True)


class BillingPortalRequestSerializer(serializers.Serializer):
    return_url = serializers.URLField(required=False, allow_blank=True)
