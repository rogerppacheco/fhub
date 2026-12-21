from django.contrib import admin

from .models import Assinatura, FaturaSaaS, Plano, WebhookEventLog


@admin.register(Plano)
class PlanoAdmin(admin.ModelAdmin):
    list_display = (
        'nome',
        'preco_mensal',
        'max_usuarios',
        'stripe_product_id',
        'stripe_price_id',
        'dias_carencia_padrao',
        'ativo',
    )
    list_filter = ('ativo',)
    search_fields = ('nome', 'stripe_product_id', 'stripe_price_id')


@admin.register(Assinatura)
class AssinaturaAdmin(admin.ModelAdmin):
    list_display = (
        'empresa',
        'plano',
        'status',
        'dias_carencia',
        'data_vencimento',
        'current_period_end',
        'stripe_customer_id',
        'stripe_subscription_id',
    )
    list_filter = ('status', 'plano')
    search_fields = (
        'empresa__nome',
        'empresa__slug',
        'gateway_customer_id',
        'stripe_customer_id',
        'stripe_subscription_id',
    )
    list_select_related = ('empresa', 'plano')


@admin.register(FaturaSaaS)
class FaturaSaaSAdmin(admin.ModelAdmin):
    list_display = ('stripe_invoice_id', 'empresa', 'valor', 'moeda', 'status', 'vencimento', 'pago_em')
    list_filter = ('status', 'moeda')
    search_fields = ('stripe_invoice_id', 'empresa__nome', 'empresa__slug')
    list_select_related = ('empresa', 'assinatura')


@admin.register(WebhookEventLog)
class WebhookEventLogAdmin(admin.ModelAdmin):
    list_display = ('event_id', 'provider', 'event_type', 'status', 'processed_at')
    list_filter = ('provider', 'status', 'event_type')
    search_fields = ('event_id', 'event_type')
    readonly_fields = ('provider', 'event_id', 'event_type', 'payload', 'processed_at')
