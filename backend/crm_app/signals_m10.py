# crm_app/signals_m10.py
"""
Signal único e determinístico de post_save(Venda) para ContratoM10 / Qualidade.

Consolida o antigo fluxo duplicado entre signals_m10 e signals_m10_automacao:
- Exige venda ativa, data_instalacao preenchida e status_esteira == 'INSTALADA'
  (nunca cria ContratoM10 quando status_esteira estiver NULL).
- Em transição posterior para cancelamento (status_esteira em CANCELADA/CANCELADO
  ou ativo=False), atualiza o ContratoM10 existente para status_contrato='CANCELADO'
  de forma idempotente, usando all_objects + empresa_id explícito.
- Propaga empresa_id=instance.empresa_id explicitamente (seguro mesmo fora de tenant_context).
- Evita duplicidade por (empresa_id, venda_id) / (empresa_id, ordem_servico).
"""
from __future__ import annotations

import logging

from django.db import transaction
from django.db.models.signals import post_save
from django.dispatch import receiver
from django.utils import timezone

from .models import ContratoM10, SafraM10, Venda

logger = logging.getLogger(__name__)

STATUS_ESTEIRA_CANCELAMENTO = frozenset({'CANCELADA', 'CANCELADO'})


def _cancelar_contratos_m10_existentes(instance: Venda, emp_id: int) -> None:
    """Marca ContratoM10 existente da venda como CANCELADO no mesmo tenant, sem duplicar nem afetar outros."""
    from tenants.utils import tenant_context

    hoje = timezone.localdate()
    with tenant_context(instance.empresa):
        qs = ContratoM10.all_objects.filter(
            empresa_id=emp_id,
            venda_id=instance.id,
        ).exclude(status_contrato='CANCELADO')
        for contrato in qs:
            update_fields = ['status_contrato']
            contrato.status_contrato = 'CANCELADO'
            if not contrato.data_cancelamento:
                contrato.data_cancelamento = hoje
                update_fields.append('data_cancelamento')
            contrato.save(update_fields=update_fields)


@receiver(post_save, sender=Venda, dispatch_uid='crm_app_m10_venda_post_save')
def criar_ou_atualizar_contrato_m10(sender, instance: Venda, created: bool, **kwargs) -> None:
    """Quando a venda fica INSTALADA com data_instalacao, garante 1 ContratoM10 isolado por empresa;
    se transitar para CANCELADA/CANCELADO ou inativa, marca o contrato existente como CANCELADO."""
    emp_id = instance.empresa_id
    if not emp_id:
        logger.warning('Venda id=%s sem empresa_id — ignorando processamento de ContratoM10.', instance.id)
        return

    status_nome = ''
    if instance.status_esteira_id:
        status_nome = (getattr(instance.status_esteira, 'nome', '') or '').strip().upper()

    if not instance.ativo or status_nome in STATUS_ESTEIRA_CANCELAMENTO:
        try:
            _cancelar_contratos_m10_existentes(instance, emp_id)
        except Exception:
            logger.exception('Erro ao cancelar ContratoM10 da Venda %s', instance.id)
        return

    if not instance.data_instalacao or status_nome != 'INSTALADA':
        return

    os_val = (instance.ordem_servico or '').strip() or None
    numero = os_val or f'VENDA_{instance.id}'

    try:
        from tenants.utils import tenant_context

        with tenant_context(instance.empresa):
            with transaction.atomic():
                mes_ref = instance.data_instalacao.replace(day=1)
                safra_str = instance.data_instalacao.strftime('%Y-%m')
                SafraM10.all_objects.get_or_create(
                    empresa_id=emp_id,
                    mes_referencia=mes_ref,
                    defaults={
                        'total_instalados': 0,
                        'total_ativos': 0,
                        'total_elegivel_bonus': 0,
                        'valor_bonus_total': 0,
                    },
                )

                # Busca idempotente dentro do mesmo tenant: venda_id -> ordem_servico -> numero_contrato
                contrato = (
                    ContratoM10.all_objects.filter(empresa_id=emp_id, venda_id=instance.id)
                    .order_by('id')
                    .first()
                )
                if contrato is None and os_val:
                    contrato = (
                        ContratoM10.all_objects.filter(empresa_id=emp_id, ordem_servico=os_val)
                        .order_by('id')
                        .first()
                    )
                if contrato is None:
                    contrato = (
                        ContratoM10.all_objects.filter(empresa_id=emp_id, numero_contrato=numero)
                        .order_by('id')
                        .first()
                    )

                cliente = instance.cliente
                plano_nome = instance.plano.nome if instance.plano else 'N/D'
                plano_valor = instance.plano.valor if instance.plano else 0
                cliente_nome = cliente.nome_razao_social if cliente else 'N/D'
                cpf = cliente.cpf_cnpj if cliente else ''

                if contrato is None:
                    contrato = ContratoM10(
                        empresa_id=emp_id,
                        safra=safra_str,
                        numero_contrato=numero,
                        ordem_servico=os_val,
                    )
                else:
                    contrato.empresa_id = emp_id
                    if not contrato.safra:
                        contrato.safra = safra_str
                    if os_val and not contrato.ordem_servico:
                        contrato.ordem_servico = os_val

                contrato.venda = instance
                contrato.cliente_nome = cliente_nome
                if cpf:
                    contrato.cpf_cliente = cpf
                contrato.vendedor = instance.vendedor
                contrato.data_instalacao = instance.data_instalacao
                contrato.plano_original = contrato.plano_original or plano_nome
                contrato.plano_atual = plano_nome
                contrato.valor_plano = plano_valor or contrato.valor_plano or 0
                if getattr(contrato, 'orfao', False) and cpf:
                    contrato.orfao = False
                    obs = contrato.observacao or ''
                    if 'Órfão' in obs or 'órfão' in obs.lower():
                        contrato.observacao = (obs + ' | Vinculado à venda automaticamente').strip(' |')
                contrato.save()

            try:
                contrato.criar_ou_atualizar_faturas()
            except Exception:
                logger.exception('Falha ao criar faturas Qualidade OS=%s', os_val)
    except Exception:
        logger.exception('Erro ao processar Venda %s no Qualidade/M10', instance.id)
