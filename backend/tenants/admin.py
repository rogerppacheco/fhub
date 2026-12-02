from django.contrib import admin

from .models import Empresa


@admin.register(Empresa)
class EmpresaAdmin(admin.ModelAdmin):
    list_display = ('nome', 'slug', 'cnpj', 'ativo', 'criado_em')
    list_filter = ('ativo',)
    search_fields = ('nome', 'slug', 'cnpj')
    prepopulated_fields = {'slug': ('nome',)}
    readonly_fields = ('criado_em', 'atualizado_em')
