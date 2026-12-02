"""Configuração da esteira de vendas por empresa (tenant do contexto).

``EsteiraVendasConfig.objects`` já filtra pela empresa corrente (TenantManager).
Fora de ``tenant_context`` / request com slug, cai na Matriz — jobs devem
iterar ``empresas_ativas_para_job`` + ``tenant_context``.
"""
from crm_app.models import EsteiraVendasConfig


def get_esteira_vendas_config() -> EsteiraVendasConfig:
    config = EsteiraVendasConfig.objects.first()
    if not config:
        config = EsteiraVendasConfig.objects.create(whatsapp_backoffice='')
    return config
