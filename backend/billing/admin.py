from django.contrib import admin

from .models import Assinatura, Plano


@admin.register(Plano)
class PlanoAdmin(admin.ModelAdmin):
    list_display = ('nome', 'preco_mensal', 'max_usuarios', 'ativo')
    list_filter = ('ativo',)
    search_fields = ('nome',)


@admin.register(Assinatura)
class AssinaturaAdmin(admin.ModelAdmin):
    list_display = ('empresa', 'plano', 'status', 'data_vencimento', 'gateway_customer_id')
    list_filter = ('status', 'plano')
    search_fields = ('empresa__nome', 'empresa__slug', 'gateway_customer_id')
    list_select_related = ('empresa', 'plano')
