# Imagem única do backend Fhub (Django + Celery + Playwright).
# O papel de cada serviço Railway é definido pela variável FHUB_PROCESS (ver scripts/entrypoint.sh).
FROM python:3.11-bookworm

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

# Bibliotecas de sistema exigidas pelo Chromium do Playwright + tini (PID 1 para colher Chromiums zumbis e propagar SIGTERM)
RUN apt-get update && apt-get install -y --no-install-recommends \
    tini \
    libnss3 libatk-bridge2.0-0 libgtk-3-0 libxss1 libasound2 libx11-xcb1 libxcomposite1 libxdamage1 libxrandr2 libgbm1 libpango-1.0-0 libpangocairo-1.0-0 libatspi2.0-0 libdrm2 libxext6 libxfixes3 libxi6 libxtst6 libwayland-client0 libwayland-cursor0 libwayland-egl1 libxinerama1 libxkbcommon0 libxshmfence1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Dependências primeiro: a camada só é refeita quando requirements.txt muda.
COPY requirements.txt /app/
RUN pip install --upgrade pip && pip install -r requirements.txt
RUN playwright install

COPY . /app/

# Arquivos estáticos (CSS/JS) — obrigatório para WhiteNoise em produção.
# Os valores abaixo valem só para este comando de build; em runtime vêm das variáveis do Railway.
RUN DJANGO_SETTINGS_MODULE=gestao_equipes.settings \
    SECRET_KEY=build-collectstatic-only \
    DEBUG=False \
    python manage.py collectstatic --noinput --clear --skip-checks

# Remove CRLF (Windows) para o shebang funcionar no Linux.
RUN sed -i 's/\r$//' /app/scripts/*.sh && chmod +x /app/scripts/*.sh \
    && mkdir -p /data/pap_sessions

# tini como PID 1 garante coleta de subprocessos Chromium órfãos e entrega limpa de SIGTERM ao worker.
ENTRYPOINT ["/usr/bin/tini", "--"]
# NÃO usar --max-requests no Gunicorn: recycle de worker mata threads daemon (Playwright no webhook).
CMD ["/app/scripts/entrypoint.sh"]
