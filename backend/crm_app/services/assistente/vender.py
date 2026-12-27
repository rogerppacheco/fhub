"""Rascunho da venda assistida: cifra, máscara e sincronização de estado."""

from __future__ import annotations

import json
import logging
import secrets
from datetime import timedelta
from typing import Any

from django.core.exceptions import ImproperlyConfigured
from django.utils import timezone

from crm_app.assistente_models import ConfirmacaoClienteLink, VendaAssistenteRascunho
from crm_app.models import FormaPagamento, Plano
from crm_app.pap_job_fila import PapJobFila
from crm_app.services.assistente.confirmacao import status_efetivo
from crm_app.services.assistente.mascaras import mascarar_cpf, mascarar_telefone, somente_digitos
from crm_app.services.telefonia.crypto import decrypt_secret, encrypt_secret

logger = logging.getLogger(__name__)

_CAMPOS_ENDERECO = ('cep', 'numero', 'complemento', 'referencia', 'viabilidade', 'dfv')
_CAMPOS_CLIENTE = ('nome', 'cpf', 'telefone', 'email')
_CAMPOS_BANCARIOS = ('banco', 'agencia', 'conta', 'digito', 'dados_bancarios')


class VenderErro(Exception):
    def __init__(self, mensagem: str, status: int = 400) -> None:
        super().__init__(mensagem)
        self.mensagem = mensagem
        self.status = status


def prazo_rascunho():
    return timezone.now() + timedelta(hours=24)


def nova_chave() -> str:
    return secrets.token_hex(16)


def novo_protocolo_rascunho() -> str:
    agora = timezone.localtime()
    return f'VA-{agora:%Y%m%d}-{secrets.token_hex(3).upper()}'


def sanitizar_endereco(bruto: Any) -> dict[str, str]:
    if bruto in (None, ''):
        return {}
    if not isinstance(bruto, dict):
        raise VenderErro('Informe o endereço em formato válido.')
    limpo: dict[str, str] = {}
    for campo in _CAMPOS_ENDERECO:
        valor = str(bruto.get(campo) or '').strip()
        if not valor:
            continue
        if campo == 'cep':
            digitos = somente_digitos(valor)
            if len(digitos) != 8:
                raise VenderErro('Informe um CEP válido.')
            valor = digitos
        limpo[campo] = valor[:180]
    return limpo


def _cifrar_cliente(bruto: Any) -> str:
    if bruto in (None, '', {}):
        return ''
    if not isinstance(bruto, dict):
        raise VenderErro('Informe os dados do cliente em formato válido.')
    if any(bruto.get(campo) for campo in _CAMPOS_BANCARIOS):
        raise VenderErro('Dados bancários não são aceitos neste rascunho.')
    limpo = {
        campo: str(bruto.get(campo) or '').strip()[:120]
        for campo in _CAMPOS_CLIENTE
        if str(bruto.get(campo) or '').strip()
    }
    if not limpo:
        return ''
    try:
        return encrypt_secret(json.dumps(limpo, ensure_ascii=False))
    except ImproperlyConfigured as exc:
        logger.warning('[assistente] cifra do rascunho indisponível')
        raise VenderErro('Não foi possível proteger os dados do cliente.', 503) from exc


def _ler_cliente(rascunho: VendaAssistenteRascunho) -> dict[str, str]:
    if not rascunho.dados_cliente_temp:
        return {}
    texto = decrypt_secret(rascunho.dados_cliente_temp)
    if not texto:
        return {}
    try:
        dados = json.loads(texto)
    except json.JSONDecodeError:
        return {}
    return dados if isinstance(dados, dict) else {}


def mascarar_email(valor: str) -> str:
    texto = (valor or '').strip()
    if '@' not in texto:
        return '***' if texto else ''
    local, _, dominio = texto.partition('@')
    inicio = local[:1] if local else '*'
    return f'{inicio}***@***'


def cliente_mascarado(rascunho: VendaAssistenteRascunho) -> dict[str, str]:
    dados = _ler_cliente(rascunho)
    saida: dict[str, str] = {}
    if dados.get('nome'):
        nome = str(dados['nome']).strip()
        saida['nome'] = (nome[:1] + '***') if nome else ''
    if dados.get('cpf'):
        saida['cpf'] = mascarar_cpf(str(dados['cpf']))
    if dados.get('telefone'):
        saida['telefone'] = mascarar_telefone(str(dados['telefone']))
    if dados.get('email'):
        saida['email'] = mascarar_email(str(dados['email']))
    return saida


def resolver_plano(empresa, plano_id: Any) -> Plano | None:
    if plano_id in (None, ''):
        return None
    try:
        pk = int(plano_id)
    except (TypeError, ValueError) as exc:
        raise VenderErro('Plano inválido.') from exc
    plano = Plano.objects.filter(pk=pk, empresa=empresa, ativo=True).first()
    if plano is None:
        raise VenderErro('Plano não encontrado.', 404)
    return plano


def resolver_forma(empresa, forma_id: Any) -> FormaPagamento | None:
    if forma_id in (None, ''):
        return None
    try:
        pk = int(forma_id)
    except (TypeError, ValueError) as exc:
        raise VenderErro('Forma de pagamento inválida.') from exc
    forma = FormaPagamento.objects.filter(pk=pk, empresa=empresa, ativo=True).first()
    if forma is None:
        raise VenderErro('Forma de pagamento não encontrada.', 404)
    return forma


def aplicar_dados(rascunho: VendaAssistenteRascunho, dados: dict[str, Any], *, criar: bool) -> None:
    if 'endereco_resumo' in dados or criar:
        rascunho.endereco_resumo = sanitizar_endereco(dados.get('endereco_resumo'))
    if 'plano_id' in dados or 'plano' in dados:
        rascunho.plano = resolver_plano(rascunho.empresa, dados.get('plano_id', dados.get('plano')))
    if 'forma_pagamento_id' in dados or 'forma_pagamento' in dados:
        rascunho.forma_pagamento = resolver_forma(
            rascunho.empresa,
            dados.get('forma_pagamento_id', dados.get('forma_pagamento')),
        )
    if 'dados_cliente' in dados:
        rascunho.dados_cliente_temp = _cifrar_cliente(dados.get('dados_cliente'))
    if criar and not rascunho.chave_idempotencia:
        rascunho.chave_idempotencia = nova_chave()
    if criar and not rascunho.protocolo_exibicao:
        rascunho.protocolo_exibicao = novo_protocolo_rascunho()
    if criar and not rascunho.expira_em:
        rascunho.expira_em = prazo_rascunho()


def sincronizar_rascunhos_do_link(link: ConfirmacaoClienteLink) -> None:
    """Espelha recusa, expiração ou confirmação no rascunho e apaga PII quando couber."""
    for rascunho in VendaAssistenteRascunho.all_objects.filter(confirmacao_link=link):
        sincronizar_rascunho(rascunho)


def sincronizar_rascunho(rascunho: VendaAssistenteRascunho) -> VendaAssistenteRascunho:
    """Atualiza o rascunho a partir do link público e do job PAP, sem inventar O.S."""
    link = rascunho.confirmacao_link
    if link is not None:
        efetivo = status_efetivo(link)
        if efetivo == ConfirmacaoClienteLink.STATUS_CONFIRMADO and rascunho.status in (
            VendaAssistenteRascunho.STATUS_AGUARDANDO_CONFIRMACAO,
            VendaAssistenteRascunho.STATUS_RASCUNHO,
        ):
            rascunho.status = VendaAssistenteRascunho.STATUS_CONFIRMADO
            rascunho.save(update_fields=['status', 'atualizado_em'])
        elif efetivo in (
            ConfirmacaoClienteLink.STATUS_RECUSADO,
            ConfirmacaoClienteLink.STATUS_EXPIRADO,
        ) and rascunho.status not in VendaAssistenteRascunho.STATUS_TERMINAIS:
            rascunho.status = VendaAssistenteRascunho.STATUS_CANCELADO
            rascunho.erro_msg = 'A confirmação do cliente não foi concluída.'
            rascunho.save(update_fields=['status', 'erro_msg', 'atualizado_em'])
            rascunho.limpar_dados_sensiveis()

    job = rascunho.pap_job
    if job is None:
        return rascunho
    if job.etapa_atual == 'AGUARDANDO_MFA':
        rascunho.status = VendaAssistenteRascunho.STATUS_AGUARDANDO_MFA
    elif job.etapa_atual == 'REVISAO_MANUAL' or job.status == PapJobFila.STATUS_ERRO:
        rascunho.status = VendaAssistenteRascunho.STATUS_ERRO
        rascunho.erro_msg = 'Não foi possível concluir a abertura no PAP.'
        rascunho.limpar_dados_sensiveis()
    elif job.status == PapJobFila.STATUS_PROCESSANDO:
        rascunho.status = VendaAssistenteRascunho.STATUS_EM_EXECUCAO
    elif job.status == PapJobFila.STATUS_PENDENTE:
        rascunho.status = VendaAssistenteRascunho.STATUS_ENFILEIRADO
    elif job.status == PapJobFila.STATUS_CONCLUIDO:
        rascunho.status = VendaAssistenteRascunho.STATUS_CONCLUIDO
        rascunho.limpar_dados_sensiveis()
    rascunho.save(update_fields=['status', 'erro_msg', 'atualizado_em'])
    return rascunho


def serializar_rascunho(rascunho: VendaAssistenteRascunho) -> dict[str, Any]:
    link = rascunho.confirmacao_link
    job = rascunho.pap_job
    corpo: dict[str, Any] = {
        'id': rascunho.id,
        'status': rascunho.status,
        'protocolo_exibicao': rascunho.protocolo_exibicao,
        'chave_idempotencia': rascunho.chave_idempotencia,
        'plano_id': rascunho.plano_id,
        'plano_nome': rascunho.plano.nome if rascunho.plano_id and rascunho.plano else '',
        'plano_valor': str(rascunho.plano.valor) if rascunho.plano_id and rascunho.plano else '',
        'forma_pagamento_id': rascunho.forma_pagamento_id,
        'forma_pagamento_nome': (
            rascunho.forma_pagamento.nome if rascunho.forma_pagamento_id and rascunho.forma_pagamento else ''
        ),
        'endereco_resumo': rascunho.endereco_resumo or {},
        'cliente': cliente_mascarado(rascunho),
        'ordem_servico': rascunho.ordem_servico,
        'erro_msg': rascunho.erro_msg,
        'expira_em': rascunho.expira_em.isoformat() if rascunho.expira_em else None,
        'criado_em': rascunho.criado_em.isoformat(),
        'confirmacao': None,
        'pap': None,
    }
    if link is not None:
        corpo['confirmacao'] = {
            'id': link.id,
            'protocolo': link.protocolo,
            'status': status_efetivo(link),
            'resumo_exibicao': link.resumo_exibicao,
            'expira_em': link.expira_em.isoformat(),
        }
    if job is not None:
        corpo['pap'] = {
            'id': job.id,
            'status': job.status,
            'etapa_atual': job.etapa_atual or '',
            'mfa_expira_em': job.mfa_expira_em.isoformat() if job.mfa_expira_em else None,
        }
    return corpo
