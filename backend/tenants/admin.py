from django.contrib import admin

from .models import Empresa, PlatformAuditLog


@admin.register(Empresa)
class EmpresaAdmin(admin.ModelAdmin):
    list_display = ('nome', 'slug', 'cnpj', 'status', 'ativo', 'stripe_customer_id', 'criado_em')
    list_filter = ('ativo', 'status')
    search_fields = ('nome', 'slug', 'cnpj', 'stripe_customer_id')
    prepopulated_fields = {'slug': ('nome',)}
    readonly_fields = ('criado_em', 'atualizado_em')


@admin.register(PlatformAuditLog)
class PlatformAuditLogAdmin(admin.ModelAdmin):
    list_display = ('timestamp', 'acao', 'usuario', 'tenant_alvo', 'ip')
    list_filter = ('acao',)
    search_fields = ('acao', 'usuario__username', 'tenant_alvo__slug', 'ip')
    readonly_fields = ('usuario', 'acao', 'tenant_alvo', 'metadados', 'ip', 'timestamp')
