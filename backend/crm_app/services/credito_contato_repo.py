"""Persistência dos contatos recusados pelo PAP na análise de crédito.

Mantido fora de `credito_pap_service` para que as regras de seleção de contato
continuem testáveis sem banco: o seletor recebe este repositório por injeção.
"""

from __future__ import annotations

import asyncio
import logging
import threading
from typing import Any, Callable, Iterable, Optional

from django.db import transaction
from django.db.models import F

logger = logging.getLogger(__name__)

Executor = Callable[[Callable[[], Any]], Any]

TIMEOUT_ORM_SEGUNDOS = 30


def executar_orm(funcao: Callable[[], Any], timeout: int = TIMEOUT_ORM_SEGUNDOS) -> Any:
    """
    Executa uma operação ORM fora do event loop asyncio do Playwright,
    preservando o tenant_context ativo e fechando conexões no finally.
    """
    from crm_app.pap_worker_warm_session import executar_orm_em_thread_limpa

    return executar_orm_em_thread_limpa(funcao, timeout_seconds=float(timeout))


class RepositorioEmailsRecusadosPap:
    """Consulta e grava as recusas de e-mail da etapa 4 do PAP.

    Falhas de banco nunca interrompem a análise de crédito: o pior caso é o
    portal exibir o modal novamente e o fallback assumir na sequência.
    """

    def __init__(self, executor: Optional[Executor] = None) -> None:
        self._executor: Executor = executor or executar_orm

    def emails_recusados(self, emails: Iterable[str]) -> set[str]:
        candidatos = {
            str(email).strip().lower() for email in emails if str(email).strip()
        }
        if not candidatos:
            return set()
        try:
            return self._executor(lambda: self._buscar(candidatos))
        except Exception as erro:
            logger.warning("[CRÉDITO] Falha ao ler e-mails recusados: %s", erro)
            return set()

    def registrar_email(self, email: str, motivo: str) -> None:
        valor = str(email or "").strip().lower()
        if not valor:
            return
        try:
            self._executor(lambda: self._gravar(valor, motivo))
        except Exception as erro:
            logger.warning(
                "[CRÉDITO] Falha ao registrar e-mail recusado (%s): %s", valor, erro
            )

    @staticmethod
    def _buscar(candidatos: set[str]) -> set[str]:
        from crm_app.models import EmailRecusadoPapCredito

        return set(
            EmailRecusadoPapCredito.objects.filter(
                email__in=candidatos
            ).values_list("email", flat=True)
        )

    @staticmethod
    def _gravar(email: str, motivo: str) -> None:
        from crm_app.models import EmailRecusadoPapCredito

        with transaction.atomic():
            _, criado = EmailRecusadoPapCredito.objects.get_or_create(
                email=email,
                defaults={"motivo": motivo},
            )
            if not criado:
                EmailRecusadoPapCredito.objects.filter(email=email).update(
                    motivo=motivo,
                    ocorrencias=F("ocorrencias") + 1,
                )
