"""Settings para testes locais e CI em SQLite (ignora DATABASE_URL/REDIS_URL do .env)."""

from gestao_equipes.settings import *  # noqa: F401, F403

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'test_db.sqlite3',  # noqa: F405
    }
}
DATABASES.pop('unpooled', None)

CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
        'LOCATION': 'fhub-test-local',
    }
}

STORAGES = {
    **STORAGES,  # noqa: F405
    'staticfiles': {
        'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage',
    },
}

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

if not globals().get('TELEFONIA_FERNET_KEY'):
    from cryptography.fernet import Fernet as _Fernet

    TELEFONIA_FERNET_KEY = _Fernet.generate_key().decode('utf-8')
