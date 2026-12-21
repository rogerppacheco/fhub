"""
Processamento atômico e idempotente dos webhooks da Stripe.

Cada evento é registrado em ``WebhookEventLog`` (chave única ``event_id``) e
processado dentro de ``transaction.atomic()`` com ``select_for_update()`` na
``Assinatura``, eliminando race conditions quando múltiplos webhooks chegam
simultaneamente.
"""
import logging
from datetime import datetime, timezone as dt_timezone
from decimal import Decimal
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from tenants.models import Empresa

from .gateways import get_payment_gateway
from .models import Assinatura, FaturaSaaS, Plano, WebhookEventLog
from .services import criar_assinatura_inicial
from .usage_service import consolidar_consumo_na_fatura

logger = logging.getLogger(__name__)

_MAPA_STATUS_FATURA = {
    'draft': FaturaSaaS.Status.DRAFT,
    'open': FaturaSaaS.Status.OPEN,
    'paid': FaturaSaaS.Status.PAID,
    'void': FaturaSaaS.Status.VOID,
    'uncollectible': FaturaSaaS.Status.UNCOLLECTIBLE,
}


def _para_dict(obj: Any) -> dict[str, Any]:
    if isinstance(obj, dict):
        return obj
    if hasattr(obj, 'to_dict_recursive'):
        return obj.to_dict_recursive()
    return dict(obj or {})


def _ts_para_datetime(ts: Any) -> datetime | None:
    if isinstance(ts, (int, float)) and ts > 0:
        return datetime.fromtimestamp(ts, tz=dt_timezone.utc)
    return None


def _centavos_para_decimal(valor: Any) -> Decimal:
    if valor is None:
        return Decimal('0.00')
    try:
        return (Decimal(str(valor)) / Decimal('100')).quantize(Decimal('0.01'))
    except Exception:
        return Decimal('0.00')


def _extrair_subscription_id_invoice(data_obj: dict[str, Any]) -> str | None:
    """
    Extrai o ``subscription_id`` de uma invoice Stripe suportando tanto o campo
    clássico ``invoice.subscription`` quanto o formato das versões mais novas da
    API (``invoice.parent.subscription_details.subscription``).
    """
    direto = data_obj.get('subscription')
    if isinstance(direto, dict):
        direto = direto.get('id')
    if direto:
        return str(direto)

    parent = data_obj.get('parent') or {}
    sub_details = parent.get('subscription_details') or {}
    fallback = sub_details.get('subscription')
    if isinstance(fallback, dict):
        fallback = fallback.get('id')
    if fallback:
        return str(fallback)
    return None


def _eh_fatura_avulsa(
    metadata: dict[str, Any],
    subscription_id: str | None,
) -> bool:
    if (metadata.get('charge_type') or '').lower() == 'one_time':
        return True
    return not bool(subscription_id)


def _localizar_empresa_para_fatura(
    *,
    empresa_id: Any = None,
    stripe_customer_id: str | None = None,
) -> Empresa | None:
    if empresa_id:
        try:
            emp_pk = int(empresa_id)
        except (TypeError, ValueError):
            emp_pk = None
        if emp_pk is not None:
            empresa = Empresa.objects.filter(pk=emp_pk).first()
            if empresa is not None:
                return empresa

    if stripe_customer_id:
        empresa = Empresa.objects.filter(stripe_customer_id=stripe_customer_id).first()
        if empresa is not None:
            return empresa
        assinatura = (
            Assinatura.objects.select_related('empresa')
            .filter(stripe_customer_id=stripe_customer_id)
            .first()
            or Assinatura.objects.select_related('empresa')
            .filter(gateway_customer_id=stripe_customer_id)
            .first()
        )
        if assinatura is not None:
            return assinatura.empresa
    return None


def _localizar_assinatura_locked(
    *,
    empresa_id: Any = None,
    stripe_subscription_id: str | None = None,
    stripe_customer_id: str | None = None,
) -> Assinatura | None:
    """
    Localiza a ``Assinatura`` e aplica ``select_for_update()`` dentro da transação ativa.
    Se a empresa existe mas ficou sem assinatura, cria a inicial e aplica lock.
    """
    if empresa_id:
        try:
            emp_pk = int(empresa_id)
        except (TypeError, ValueError):
            emp_pk = None
        if emp_pk is not None:
            assinatura = (
                Assinatura.objects.select_for_update()
                .select_related('empresa', 'plano')
                .filter(empresa_id=emp_pk)
                .first()
            )
            if assinatura is not None:
                return assinatura
            empresa = Empresa.objects.filter(pk=emp_pk).first()
            if empresa is not None:
                criar_assinatura_inicial(empresa)
                return (
                    Assinatura.objects.select_for_update()
                    .select_related('empresa', 'plano')
                    .filter(empresa_id=emp_pk)
                    .first()
                )

    if stripe_subscription_id:
        assinatura = (
            Assinatura.objects.select_for_update()
            .select_related('empresa', 'plano')
            .filter(stripe_subscription_id=stripe_subscription_id)
            .first()
        )
        if assinatura is not None:
            return assinatura

    if stripe_customer_id:
        assinatura = (
            Assinatura.objects.select_for_update()
            .select_related('empresa', 'plano')
            .filter(stripe_customer_id=stripe_customer_id)
            .first()
        )
        if assinatura is not None:
            return assinatura
        assinatura = (
            Assinatura.objects.select_for_update()
            .select_related('empresa', 'plano')
            .filter(gateway_customer_id=stripe_customer_id)
            .first()
        )
        if assinatura is not None:
            return assinatura
        empresa = Empresa.objects.filter(stripe_customer_id=stripe_customer_id).first()
        if empresa is not None:
            return (
                Assinatura.objects.select_for_update()
                .select_related('empresa', 'plano')
                .filter(empresa_id=empresa.pk)
                .first()
            )
    return None


def _extrair_periodo_fim_invoice(data_obj: dict[str, Any]) -> datetime | None:
    lines = (data_obj.get('lines') or {}).get('data') or []
    period_ends = []
    for line in lines:
        end_ts = (line.get('period') or {}).get('end')
        dt = _ts_para_datetime(end_ts)
        if dt is not None:
            period_ends.append(dt)
    if period_ends:
        return max(period_ends)
    return _ts_para_datetime(data_obj.get('period_end'))


def _handle_checkout_session_completed(data_obj: dict[str, Any]) -> bool:
    metadata = data_obj.get('metadata') or {}
    empresa_id = metadata.get('empresa_id')
    plano_id = metadata.get('plano_id')
    customer_id = data_obj.get('customer')
    subscription_id = data_obj.get('subscription')

    assinatura = _localizar_assinatura_locked(
        empresa_id=empresa_id,
        stripe_subscription_id=subscription_id,
        stripe_customer_id=customer_id,
    )
    if assinatura is None:
        return False

    if customer_id:
        assinatura.stripe_customer_id = customer_id
        assinatura.gateway_customer_id = customer_id
    if subscription_id:
        assinatura.stripe_subscription_id = subscription_id
    if plano_id:
        plano = Plano.objects.filter(pk=plano_id).first()
        if plano is not None:
            assinatura.plano = plano
            if assinatura.dias_carencia == 0 and plano.dias_carencia_padrao:
                assinatura.dias_carencia = plano.dias_carencia_padrao

    assinatura.status = Assinatura.Status.ACTIVE
    assinatura.past_due_since = None
    assinatura.save()
    return True


def _upsert_fatura(
    empresa: Empresa,
    data_obj: dict[str, Any],
    *,
    assinatura: Assinatura | None = None,
    status_forcado: str | None = None,
    marcar_pago: bool = False,
    descricao: str | None = None,
) -> FaturaSaaS | None:
    invoice_id = data_obj.get('id')
    if not invoice_id:
        return None

    status_raw = (data_obj.get('status') or '').lower()
    status_fatura = status_forcado or _MAPA_STATUS_FATURA.get(status_raw, FaturaSaaS.Status.OPEN)
    valor_centavos = (
        data_obj.get('amount_paid')
        if status_fatura == FaturaSaaS.Status.PAID and data_obj.get('amount_paid') is not None
        else data_obj.get('amount_due', data_obj.get('total', 0))
    )
    vencimento = (
        _ts_para_datetime(data_obj.get('due_date'))
        or _ts_para_datetime(data_obj.get('period_end'))
        or _ts_para_datetime(data_obj.get('created'))
    )
    pago_em = None
    if marcar_pago or status_fatura == FaturaSaaS.Status.PAID:
        status_transitions = data_obj.get('status_transitions') or {}
        pago_em = _ts_para_datetime(status_transitions.get('paid_at')) or timezone.now()

    desc_final = (descricao if descricao is not None else (data_obj.get('description') or '')).strip()[:255]
    defaults: dict[str, Any] = {
        'empresa': empresa,
        'assinatura': assinatura,
        'valor': _centavos_para_decimal(valor_centavos),
        'moeda': (data_obj.get('currency') or 'brl').lower(),
        'vencimento': vencimento,
        'pago_em': pago_em,
        'status': status_fatura,
        'hosted_invoice_url': data_obj.get('hosted_invoice_url') or '',
        'invoice_pdf': data_obj.get('invoice_pdf') or '',
    }
    if desc_final:
        defaults['descricao'] = desc_final

    fatura, _ = FaturaSaaS.objects.update_or_create(
        stripe_invoice_id=invoice_id,
        defaults=defaults,
    )
    return fatura


def _extrair_metadata_invoice(data_obj: dict[str, Any]) -> dict[str, Any]:
    metadata = dict(data_obj.get('metadata') or {})
    sub_details = (data_obj.get('subscription_details') or {}).get('metadata') or {}
    for k, v in sub_details.items():
        metadata.setdefault(k, v)
    parent = data_obj.get('parent') or {}
    parent_sub = (parent.get('subscription_details') or {}).get('metadata') or {}
    for k, v in parent_sub.items():
        metadata.setdefault(k, v)
    return metadata


def _handle_invoice_paid(data_obj: dict[str, Any]) -> bool:
    metadata = _extrair_metadata_invoice(data_obj)
    customer_id = data_obj.get('customer')
    subscription_id = _extrair_subscription_id_invoice(data_obj)

    # Cobrança avulsa (setup/implantação): registra pagamento na FaturaSaaS sem
    # sobrescrever status ou ciclo mensal da Assinatura recorrente.
    if _eh_fatura_avulsa(metadata, subscription_id):
        empresa = _localizar_empresa_para_fatura(
            empresa_id=metadata.get('empresa_id'),
            stripe_customer_id=customer_id,
        )
        if empresa is None:
            return False
        _upsert_fatura(
            empresa,
            data_obj,
            assinatura=None,
            status_forcado=FaturaSaaS.Status.PAID,
            marcar_pago=True,
        )
        return True

    assinatura = _localizar_assinatura_locked(
        empresa_id=metadata.get('empresa_id'),
        stripe_subscription_id=subscription_id,
        stripe_customer_id=customer_id,
    )
    if assinatura is None:
        return False

    if customer_id and not assinatura.stripe_customer_id:
        assinatura.stripe_customer_id = customer_id
        assinatura.gateway_customer_id = customer_id
    if subscription_id and not assinatura.stripe_subscription_id:
        assinatura.stripe_subscription_id = subscription_id

    period_end = _extrair_periodo_fim_invoice(data_obj)
    if period_end is not None:
        assinatura.current_period_end = period_end
        assinatura.data_vencimento = timezone.localtime(period_end).date()

    assinatura.status = Assinatura.Status.ACTIVE
    assinatura.past_due_since = None
    assinatura.save()

    _upsert_fatura(
        assinatura.empresa,
        data_obj,
        assinatura=assinatura,
        status_forcado=FaturaSaaS.Status.PAID,
        marcar_pago=True,
    )
    return True


def _handle_invoice_payment_failed(data_obj: dict[str, Any]) -> bool:
    metadata = _extrair_metadata_invoice(data_obj)
    customer_id = data_obj.get('customer')
    subscription_id = _extrair_subscription_id_invoice(data_obj)

    # Cobrança avulsa não derruba a assinatura mensal para PAST_DUE.
    if _eh_fatura_avulsa(metadata, subscription_id):
        empresa = _localizar_empresa_para_fatura(
            empresa_id=metadata.get('empresa_id'),
            stripe_customer_id=customer_id,
        )
        if empresa is None:
            return False
        _upsert_fatura(
            empresa,
            data_obj,
            assinatura=None,
            status_forcado=FaturaSaaS.Status.OPEN,
            marcar_pago=False,
        )
        return True

    assinatura = _localizar_assinatura_locked(
        empresa_id=metadata.get('empresa_id'),
        stripe_subscription_id=subscription_id,
        stripe_customer_id=customer_id,
    )
    if assinatura is None:
        return False

    if customer_id and not assinatura.stripe_customer_id:
        assinatura.stripe_customer_id = customer_id
        assinatura.gateway_customer_id = customer_id
    if subscription_id and not assinatura.stripe_subscription_id:
        assinatura.stripe_subscription_id = subscription_id

    if assinatura.past_due_since is None:
        assinatura.past_due_since = timezone.now()
    assinatura.status = Assinatura.Status.PAST_DUE
    assinatura.save()

    _upsert_fatura(
        assinatura.empresa,
        data_obj,
        assinatura=assinatura,
        status_forcado=FaturaSaaS.Status.OPEN,
        marcar_pago=False,
    )
    return True


def _handle_subscription_deleted(data_obj: dict[str, Any]) -> bool:
    metadata = data_obj.get('metadata') or {}
    subscription_id = data_obj.get('id')
    customer_id = data_obj.get('customer')

    assinatura = _localizar_assinatura_locked(
        empresa_id=metadata.get('empresa_id'),
        stripe_subscription_id=subscription_id,
        stripe_customer_id=customer_id,
    )
    if assinatura is None:
        return False

    assinatura.status = Assinatura.Status.CANCELED
    period_end = _ts_para_datetime(data_obj.get('current_period_end'))
    if period_end is not None:
        assinatura.current_period_end = period_end
    assinatura.save()
    return True


def _handle_invoice_created(data_obj: dict[str, Any]) -> bool:
    """
    Processa ``invoice.created`` para anexar consumo variável (Pedidos PAP + Taxa GROSS)
    antes que a Stripe finalize a fatura recorrente.

    Atua exclusivamente quando:
    - ``status == 'draft'``
    - ``billing_reason == 'subscription_cycle'``
    - não se trata de fatura avulsa (``charge_type != 'one_time'``)
    - o plano da assinatura possui ``cobra_por_uso=True``.
    """
    if (data_obj.get('status') or '').lower() != 'draft':
        return False
    if (data_obj.get('billing_reason') or '').lower() != 'subscription_cycle':
        return False

    invoice_id = (data_obj.get('id') or '').strip()
    if not invoice_id:
        return False

    metadata = _extrair_metadata_invoice(data_obj)
    customer_id = data_obj.get('customer')
    subscription_id = _extrair_subscription_id_invoice(data_obj)

    if _eh_fatura_avulsa(metadata, subscription_id):
        return False

    assinatura = _localizar_assinatura_locked(
        empresa_id=metadata.get('empresa_id'),
        stripe_subscription_id=subscription_id,
        stripe_customer_id=customer_id,
    )
    if assinatura is None or not assinatura.plano.cobra_por_uso:
        return False

    competencia_fim = _ts_para_datetime(data_obj.get('created')) or timezone.now()
    competencia_inicio = (
        _ts_para_datetime(data_obj.get('period_start'))
        or assinatura.inicio_cobranca_variavel
        or competencia_fim
    )

    resultado = consolidar_consumo_na_fatura(
        assinatura,
        invoice_id,
        competencia_inicio,
        competencia_fim,
        get_payment_gateway(),
        invoice_data=data_obj,
    )
    return bool(resultado.get('consolidated') or resultado.get('already_consolidated'))


_HANDLERS = {
    'checkout.session.completed': _handle_checkout_session_completed,
    'invoice.created': _handle_invoice_created,
    'invoice.paid': _handle_invoice_paid,
    'invoice.payment_failed': _handle_invoice_payment_failed,
    'customer.subscription.deleted': _handle_subscription_deleted,
}


def processar_evento_stripe(event: Any) -> dict[str, Any]:
    """
    Processa um evento validado da Stripe de forma atômica e idempotente.

    Retorna ``{'event_id', 'event_type', 'status', 'already_processed'}``.
    """
    event_dict = _para_dict(event)
    event_id = str(event_dict.get('id') or '').strip()
    event_type = str(event_dict.get('type') or '').strip()
    data_obj = _para_dict((event_dict.get('data') or {}).get('object'))

    if not event_id:
        raise ValueError('Evento Stripe sem event_id.')

    try:
        with transaction.atomic():
            log, created = WebhookEventLog.objects.select_for_update().get_or_create(
                event_id=event_id,
                defaults={
                    'provider': 'stripe',
                    'event_type': event_type,
                    'payload': event_dict,
                    'status': WebhookEventLog.Status.RECEIVED,
                },
            )
            if not created and log.status in (
                WebhookEventLog.Status.PROCESSED,
                WebhookEventLog.Status.IGNORED,
            ):
                return {
                    'event_id': event_id,
                    'event_type': event_type,
                    'status': log.status,
                    'already_processed': True,
                }

            handler = _HANDLERS.get(event_type)
            if handler is None:
                log.status = WebhookEventLog.Status.IGNORED
                log.save(update_fields=['status'])
                return {
                    'event_id': event_id,
                    'event_type': event_type,
                    'status': log.status,
                    'already_processed': False,
                }

            tratado = handler(data_obj)
            log.status = (
                WebhookEventLog.Status.PROCESSED
                if tratado
                else WebhookEventLog.Status.IGNORED
            )
            log.error_message = ''
            log.save(update_fields=['status', 'error_message'])
            return {
                'event_id': event_id,
                'event_type': event_type,
                'status': log.status,
                'already_processed': False,
            }
    except IntegrityError:
        # Outro worker inseriu o mesmo event_id simultaneamente: idempotente.
        existente = WebhookEventLog.objects.filter(event_id=event_id).first()
        return {
            'event_id': event_id,
            'event_type': event_type,
            'status': existente.status if existente else WebhookEventLog.Status.PROCESSED,
            'already_processed': True,
        }
    except Exception as exc:
        logger.exception('Erro ao processar webhook Stripe %s (%s)', event_id, event_type)
        WebhookEventLog.objects.update_or_create(
            event_id=event_id,
            defaults={
                'provider': 'stripe',
                'event_type': event_type,
                'payload': event_dict,
                'status': WebhookEventLog.Status.FAILED,
                'error_message': str(exc),
            },
        )
        raise
