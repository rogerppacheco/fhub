from django.apps import AppConfig


class TenantsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'tenants'
    verbose_name = 'Empresas (multi-tenant)'

    def ready(self):
        from . import enforcement, signals  # noqa: F401 — signals registra o onboarding da Empresa

        # Faz toda view do DRF conferir o vínculo do usuário com a empresa da requisição.
        enforcement.instalar()
