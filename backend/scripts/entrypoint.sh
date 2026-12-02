#!/bin/sh
# Ponto de entrada único da imagem do backend Fhub.
# Cada serviço Railway define FHUB_PROCESS para escolher o papel do container.
set -e

PROCESSO="${FHUB_PROCESS:-web}"
echo "[FHUB] Iniciando processo: ${PROCESSO}"

case "${PROCESSO}" in
  web)
    exec /app/scripts/start_web.sh
    ;;
  worker)
    exec celery -A core_config worker \
      --concurrency="${CELERY_CONCURRENCY:-1}" \
      --max-tasks-per-child="${CELERY_MAX_TASKS_PER_CHILD:-15}" \
      --loglevel=info
    ;;
  beat)
    exec celery -A core_config beat --loglevel=info
    ;;
  scheduler)
    exec python manage.py run_scheduler
    ;;
  pap)
    exec python manage.py run_pap_worker
    ;;
  webhook)
    exec /app/scripts/start_webhook.sh
    ;;
  *)
    echo "[FHUB] FHUB_PROCESS invalido: '${PROCESSO}' (use web, worker, beat, scheduler, pap ou webhook)" >&2
    exit 64
    ;;
esac
