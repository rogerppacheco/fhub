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
