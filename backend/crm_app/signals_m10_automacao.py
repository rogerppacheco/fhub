"""
AUTOMAÇÃO BÔNUS M-10 - SISTEMA INTELIGENTE

Este arquivo contém os signals que automatizam toda a criação e linking do M-10:
1. Quando uma Venda é criada/atualizada com data_instalacao -> unificado em crm_app/signals_m10.py
2. Quando ContratoM10 é criado -> busca automaticamente no FPD (mesmo tenant)
3. Quando encontra FPD -> preenche numero_contrato_definitivo
4. Em pre_save(Venda) -> usa all_objects + empresa_id explícito (seguro fora de tenant_context)
"""

import logging

from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
from django.utils import timezone

from .models import ContratoM10, ImportacaoFPD, Venda

logger = logging.getLogger(__name__)


# ============================================================================
# SINAL 1: UNIFICADO EM crm_app/signals_m10.py (criar_ou_atualizar_contrato_m10)
# ============================================================================


# ============================================================================
# SINAL 2: QUANDO CONTRATO M-10 É CRIADO -> BUSCA NO FPD (MESMO TENANT)
# ============================================================================

@receiver(post_save, sender=ContratoM10, dispatch_uid='crm_app_m10_contrato_fpd_sync')
def sincronizar_contrato_m10_com_fpd(sender, instance, created, **kwargs):
    """
    Quando um ContratoM10 é criado, tenta automaticamente sincronizar
    com a base de ImportacaoFPD buscando pela ordem_servico no mesmo tenant.
    """
    if created and instance.ordem_servico and instance.empresa_id:
        sincronizar_com_fpd(instance, instance.ordem_servico)


def sincronizar_com_fpd(contrato_m10, ordem_servico):
    """
    Busca um registro em ImportacaoFPD com a mesma ordem_servico no mesmo tenant
    e preenche automaticamente o numero_contrato_definitivo.
    """
    emp_id = getattr(contrato_m10, 'empresa_id', None)
    if not ordem_servico or not emp_id:
        return False

    try:
        fpd = ImportacaoFPD.all_objects.filter(
            empresa_id=emp_id,
            nr_ordem=ordem_servico,
        ).first()

        if not fpd:
            fpd = ImportacaoFPD.all_objects.filter(
                empresa_id=emp_id,
                numero_os=ordem_servico,
            ).first()

        if fpd and fpd.id_contrato:
            contrato_m10.numero_contrato_definitivo = fpd.id_contrato
            contrato_m10.data_vencimento_fpd = fpd.dt_venc_orig
            contrato_m10.data_pagamento_fpd = fpd.dt_pagamento
            contrato_m10.status_fatura_fpd = fpd.ds_status_fatura
            contrato_m10.valor_fatura_fpd = fpd.vl_fatura
            contrato_m10.nr_dias_atraso_fpd = fpd.nr_dias_atraso
            contrato_m10.data_ultima_sincronizacao_fpd = timezone.now()
            contrato_m10.save(update_fields=[
                'numero_contrato_definitivo',
                'data_vencimento_fpd',
                'data_pagamento_fpd',
                'status_fatura_fpd',
                'valor_fatura_fpd',
                'nr_dias_atraso_fpd',
                'data_ultima_sincronizacao_fpd',
            ])

            if not fpd.contrato_m10_id:
                fpd.contrato_m10 = contrato_m10
                fpd.save(update_fields=['contrato_m10'])

            return True
    except Exception:
        logger.exception('Erro ao sincronizar ContratoM10 %s com FPD', getattr(contrato_m10, 'id', None))
        return False

    return False


# ============================================================================
# SINAL 3: QUANDO IMPORTACAOFPD É CRIADA -> TENTA VINCULAR A M-10 (MESMO TENANT)
# ============================================================================

@receiver(post_save, sender=ImportacaoFPD, dispatch_uid='crm_app_m10_fpd_link')
def vincular_fpd_a_m10(sender, instance, created, **kwargs):
    """
    Quando um registro ImportacaoFPD é criado, tenta automaticamente
    encontrar um ContratoM10 com a mesma ordem_servico no mesmo tenant e fazer o linking.
    """
    emp_id = getattr(instance, 'empresa_id', None)
    if created and instance.nr_ordem and not instance.contrato_m10_id and emp_id:
        try:
            contrato_m10 = ContratoM10.all_objects.filter(
                empresa_id=emp_id,
                ordem_servico=instance.nr_ordem,
            ).first()

            if contrato_m10:
                instance.contrato_m10 = contrato_m10
                instance.save(update_fields=['contrato_m10'])

                if instance.id_contrato and not contrato_m10.numero_contrato_definitivo:
                    contrato_m10.numero_contrato_definitivo = instance.id_contrato
                    contrato_m10.data_vencimento_fpd = instance.dt_venc_orig
                    contrato_m10.data_pagamento_fpd = instance.dt_pagamento
                    contrato_m10.status_fatura_fpd = instance.ds_status_fatura
                    contrato_m10.valor_fatura_fpd = instance.vl_fatura
                    contrato_m10.nr_dias_atraso_fpd = instance.nr_dias_atraso
                    contrato_m10.data_ultima_sincronizacao_fpd = timezone.now()
                    contrato_m10.save(update_fields=[
                        'numero_contrato_definitivo',
                        'data_vencimento_fpd',
                        'data_pagamento_fpd',
                        'status_fatura_fpd',
                        'valor_fatura_fpd',
                        'nr_dias_atraso_fpd',
                        'data_ultima_sincronizacao_fpd',
                    ])
        except Exception:
            logger.exception('Erro ao vincular ImportacaoFPD %s ao ContratoM10', getattr(instance, 'id', None))


# ============================================================================
# SINAL 4: PRE-SAVE NO VENDA -> VALIDAR STATUS (MULTI-TENANT SEGURO)
# ============================================================================

@receiver(pre_save, sender=Venda, dispatch_uid='crm_app_m10_venda_pre_save')
def validar_venda_antes_de_salvar(sender, instance, **kwargs):
    """
    Antes de salvar, garante cancelamento de ContratoM10 no mesmo tenant quando
    a venda passa de ativo=True para ativo=False, usando all_objects + empresa_id.
    """
    emp_id = getattr(instance, 'empresa_id', None)
    if instance.pk and emp_id:
        venda_antiga = (
            Venda.all_objects.filter(pk=instance.pk, empresa_id=emp_id)
            .only('ativo')
            .first()
        )
        if venda_antiga and venda_antiga.ativo and not instance.ativo:
            ContratoM10.all_objects.filter(
                empresa_id=emp_id,
                venda_id=instance.pk,
                status_contrato='ATIVO',
            ).update(
                status_contrato='CANCELADO',
                data_cancelamento=timezone.localdate(),
            )
