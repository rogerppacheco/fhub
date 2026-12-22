"""
Configuração isolada para a suíte E2E local (Playwright).

Garante isolamento absoluto:
- Banco SQLite exclusivo (`e2e_db.sqlite3`), nunca toca em PostgreSQL/produção;
- Credenciais de provedores externos (WhatsApp, Stripe, PAP, OpenAI) neutralizadas
  para impedir qualquer disparo real durante o crawler/E2E.
"""
from .settings import *  # noqa: F401, F403

DEBUG = True

ALLOWED_HOSTS = ['127.0.0.1', 'localhost', 'testserver']

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'e2e_db.sqlite3',  # noqa: F405
    }
}

# Desabilita caches externos e força memória local
CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
        'LOCATION': 'fhub-e2e-local',
    }
}

STORAGES = {
    **STORAGES,  # noqa: F405
    'staticfiles': {
        'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage',
    },
}

# Evita 429 durante o crawler Playwright de 160 cenários
REST_FRAMEWORK = {
    **REST_FRAMEWORK,  # noqa: F405
    'DEFAULT_THROTTLE_RATES': {
        'anon': '100000/min',
        'user': '100000/min',
        'login': '100000/min',
        'token_refresh': '100000/min',
        'prevenda_publica': '100000/min',
        'exportacao': '100000/min',
    },
}

# Neutraliza integrações externas (nunca disparar WhatsApp / Stripe / PAP reais)
ZAPI_INSTANCE_ID = ''
ZAPI_TOKEN = ''
ZAPI_CLIENT_TOKEN = ''
EVOLUTION_API_URL = ''
EVOLUTION_API_KEY = ''
EVOLUTION_INSTANCE = ''
WHATSATENDE_BASE_URL = ''
WHATSATENDE_TOKEN = ''
META_WHATSAPP_TOKEN = ''
META_WHATSAPP_PHONE_NUMBER_ID = ''
N8N_WEBHOOK_URL = ''
STRIPE_SECRET_KEY = ''
STRIPE_WEBHOOK_SECRET = ''
OPENAI_API_KEY = ''
EMAIL_BACKEND = 'django.core.mail.backends.locmem.EmailBackend'
