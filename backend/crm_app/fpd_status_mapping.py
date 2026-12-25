"""
Mapeamento padronizado de status FPD para status interno do sistema.

Mapeamento de DS_STATUS_FATURA (do FPD) → STATUS NO CRM:
- Paga → Pago
- Paga_aguardando_repasse → Pago
- Aguardando_arrecadacao → Não Pago (ou Atrasado se vencido)
- Ajustada → Acordo/Ajuste
- Erro_nao_recobravel → Não Pago (ou Atrasado se vencido)
- Emitida → Não Pago
- Baixa_por_acordo → Acordo/Ajuste
- Cancelada / Zerada → Outros (neutra)
- Cancelada_por_inadimplencia → Cancelada por inadimplência

INDICADOR da planilha:
- FPD → 1ª fatura
- SPD → 2ª fatura
- TPD → 3ª fatura
"""
from __future__ import annotations

from datetime import date
from typing import Optional

from django.utils import timezone

# Mapeamento de DS_STATUS_FATURA (do FPD) para status interno do sistema
FPD_STATUS_MAP = {
    'PAGA': 'PAGO',
    'PAGA_AGUARDANDO_REPASSE': 'PAGO',
    'AGUARDANDO_ARRECADACAO': 'NAO_PAGO',
    'AJUSTADA': 'ACORDO_AJUSTE',
    'ERRO_NAO_RECOBRAVEL': 'NAO_PAGO',
    'EMITIDA': 'NAO_PAGO',
    'BAIXA_POR_ACORDO': 'ACORDO_AJUSTE',
    'CANCELADA': 'OUTROS',
    'CANCELADA_POR_INADIMPLENCIA': 'CANCELADA_INADIMPLENCIA',
    'ZERADA': 'OUTROS',
    # Variações / retrocompatibilidade
    'PAGO': 'PAGO',
    'NAO_PAGO': 'NAO_PAGO',
    'NAO_PAGA': 'NAO_PAGO',
    'PAGA': 'PAGO',
    'ABERTO': 'NAO_PAGO',
    'VENCIDO': 'ATRASADO',
    'AGUARDANDO': 'AGUARDANDO',
}

INDICADOR_PARA_NUMERO_FATURA = {
    'FPD': 1,
    'SPD': 2,
    'TPD': 3,
}

NUMERO_FATURA_PARA_INDICADOR = {v: k for k, v in INDICADOR_PARA_NUMERO_FATURA.items()}


def normalizar_indicador_fpd(indicador_raw) -> str:
    """Normaliza INDICADOR da planilha para FPD, SPD ou TPD (default FPD)."""
    if not indicador_raw:
        return 'FPD'
    valor = str(indicador_raw).strip().upper()
    if valor in ('FPD', 'SPD', 'TPD'):
        return valor
    # Fallbacks numéricos / texto
    if valor in ('1', '1A', 'PRIMEIRA', 'FIRST'):
        return 'FPD'
    if valor in ('2', '2A', 'SEGUNDA', 'SECOND'):
        return 'SPD'
    if valor in ('3', '3A', 'TERCEIRA', 'THIRD'):
        return 'TPD'
    return 'FPD'


def normalizar_ds_status_fpd(valor) -> str:
    """RN-09: chave canônica do DS_STATUS_FATURA (caixa e espaços)."""
    if valor is None:
        return ''
    texto = str(valor).strip().upper()
    if not texto or texto == 'NAN':
        return ''
    return texto.replace(' ', '_')


def normalizar_status_fpd(status_str):
    """
    Normaliza um status vindo do FPD para o sistema interno.

    Args:
        status_str: String com o status do FPD

    Returns:
        String com status interno (PAGO, ACORDO_AJUSTE, NAO_PAGO, AGUARDANDO,
        ATRASADO, CANCELADA_INADIMPLENCIA, OUTROS)
    """
    status_normalizado = normalizar_ds_status_fpd(status_str)
    if not status_normalizado:
        return 'NAO_PAGO'  # Padrão se vazio

    return FPD_STATUS_MAP.get(status_normalizado, 'OUTROS')


def resolver_status_fatura_fpd(
    status_str,
    *,
    ds_sit_fatura: Optional[str] = None,
    data_vencimento: Optional[date] = None,
    dias_atraso: int = 0,
    hoje: Optional[date] = None,
) -> str:
    """
    Resolve status interno alinhado às filas do painel Qualidade.

    - PAGO / OUTROS (canceladas etc.) preservados.
    - Em aberto (ABERTA ou status de débito): ATRASADO se vencido; senão NAO_PAGO.
    """
    chave = normalizar_ds_status_fpd(status_str)
    base = normalizar_status_fpd(status_str)
    if base in ('PAGO', 'ACORDO_AJUSTE', 'CANCELADA_INADIMPLENCIA'):
        return base
    if chave in ('CANCELADA', 'ZERADA'):
        # Canceladas comerciais / zeradas: neutras, fora da inadimplência
        return 'OUTROS'

    sit = (ds_sit_fatura or '').strip().upper()
    hoje = hoje or timezone.localdate()
    vencido = False
    if data_vencimento and data_vencimento < hoje:
        vencido = True
    if dias_atraso and int(dias_atraso) > 0:
        vencido = True

    if sit == 'ABERTA' or base in ('NAO_PAGO', 'AGUARDANDO', 'ATRASADO'):
        if vencido:
            return 'ATRASADO'
        return 'NAO_PAGO' if base != 'AGUARDANDO' else 'AGUARDANDO'

    return base
