# crm_app/pool_bo_pap.py
"""
Pool de logins BackOffice para automação PAP.

Vendedores (perfil Vendedor) não conseguem fazer vendas pelo site pap.niointernet.com.br.
Usuários com autorizar_venda_sem_auditoria usam logins de perfil BackOffice,
com afinidade determinística por tenant (priorizando sessão PAP quente/saudável)
e bloqueio para evitar conflitos.

Inclui fila de espera: quando todos os logins estão em uso, o usuário entra na fila
e é avisado por WhatsApp quando um login for liberado.
"""
import logging
import re
from datetime import timedelta
from typing import Optional, Tuple

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

logger = logging.getLogger(__name__)

# Timeout em minutos - locks mais antigos são considerados órfãos (sessão travou)
LOCK_TIMEOUT_MINUTOS = 30

# Mensagem retornada quando todos os BOs estão ocupados (webhook usa para detectar e enfileirar)
MSG_TODOS_ACESSOS_EM_USO = (
    "⚠️ *TODOS OS ACESSOS BACKOFFICE ESTÃO EM USO*\n\n"
    "No momento todos os logins de backoffice estão ocupados com outras vendas.\n\n"
    "Aguarde alguns minutos e tente novamente.\n\n"
    "Digite *VENDER* para tentar novamente."
)


def _limpar_locks_expirados(empresa_id: Optional[int] = None):
    """Remove registros de BO em uso há mais de LOCK_TIMEOUT_MINUTOS respeitando empresa_id."""
    from crm_app.pap_worker_warm_session import executar_orm_em_thread_limpa

    def _op() -> int:
        from tenants.utils import get_current_tenant
        from usuarios.models import CredencialRoboPAP

        emp_id = empresa_id
        if emp_id is None:
            tenant_atual = get_current_tenant()
            if tenant_atual is not None and getattr(tenant_atual, "pk", None):
                emp_id = int(tenant_atual.pk)

        limite = timezone.now() - timedelta(minutes=LOCK_TIMEOUT_MINUTOS)
        qs = CredencialRoboPAP.objects.filter(em_uso=True, ultimo_uso__lt=limite)
        if emp_id is not None:
            qs = qs.filter(empresa_id=int(emp_id))
        deletados = qs.update(em_uso=False)
        if deletados > 0:
            logger.info(
                "[POOL BO] Liberados %s lock(s) expirado(s) (empresa_id=%s)",
                deletados,
                emp_id,
            )
        return deletados

    return executar_orm_em_thread_limpa(_op)


def _normalizar_telefone(telefone: str) -> str:
    return re.sub(r"\D", "", str(telefone or ""))


def _identificar_usuario_por_telefone(telefone: str):
    """
    Tenta identificar o usuário que chamou a automação a partir do telefone
    da sessão WhatsApp, considerando os campos de WhatsApp cadastrados.
    """
    from django.db.models import Q
    from usuarios.models import Usuario

    telefone_limpo = _normalizar_telefone(telefone)
    if not telefone_limpo:
        return None

    sufixo = telefone_limpo[-8:] if len(telefone_limpo) >= 8 else telefone_limpo
    filtro_base = Q()
    if sufixo:
        filtro_base = (
            Q(tel_whatsapp__endswith=sufixo)
            | Q(tel_whatsapp_2__endswith=sufixo)
            | Q(tel_whatsapp_3__endswith=sufixo)
        )

    candidatos = Usuario.objects.filter(is_active=True).filter(filtro_base).only(
        "id", "tel_whatsapp", "tel_whatsapp_2", "tel_whatsapp_3"
    )
    for usuario in candidatos:
        telefones_usuario = [
            _normalizar_telefone(usuario.tel_whatsapp),
            _normalizar_telefone(usuario.tel_whatsapp_2),
            _normalizar_telefone(usuario.tel_whatsapp_3),
        ]
        if telefone_limpo in telefones_usuario:
            return usuario
    return None


def _registrar_historico_consulta_pap(
    *,
    vendedor_telefone: str,
    bo_usuario,
    tipo_automacao: Optional[str],
) -> None:
    from crm_app.models import HistoricoConsultaAutomacaoPAP

    try:
        solicitante = _identificar_usuario_por_telefone(vendedor_telefone)
        HistoricoConsultaAutomacaoPAP.objects.create(
            solicitado_por=solicitante,
            telefone_solicitante=vendedor_telefone or "",
            tipo_automacao=tipo_automacao or "",
            login_pap_utilizado=None,
            matricula_pap_utilizada=(getattr(bo_usuario, "matricula", "")),
            status_execucao=HistoricoConsultaAutomacaoPAP.STATUS_PENDENTE,
        )
    except Exception as exc:
        logger.warning("[POOL BO] Falha ao registrar histórico de consulta PAP: %s", exc)


def atualizar_historico_consulta_pap_resultado(
    *,
    vendedor_telefone: str,
    bo_usuario,
    tipo_automacao: Optional[str],
    sucesso: bool,
    mensagem_resultado: Optional[str] = None,
) -> None:
    """
    Atualiza o resultado final da consulta no histórico de automações PAP.
    Busca o registro mais recente em estado pendente para a combinação telefone/BO/tipo.
    """
    from crm_app.pap_worker_warm_session import executar_orm_em_thread_limpa

    def _op() -> None:
        from crm_app.models import HistoricoConsultaAutomacaoPAP

        try:
            status = (
                HistoricoConsultaAutomacaoPAP.STATUS_SUCESSO
                if sucesso
                else HistoricoConsultaAutomacaoPAP.STATUS_ERRO
            )
            qs = (
                HistoricoConsultaAutomacaoPAP.objects.filter(
                    telefone_solicitante=vendedor_telefone or "",
                    matricula_pap_utilizada=getattr(bo_usuario, "matricula", ""),
                    tipo_automacao=tipo_automacao or "",
                    status_execucao=HistoricoConsultaAutomacaoPAP.STATUS_PENDENTE,
                )
                .order_by("-criado_em")
            )
            item = qs.first()
            if not item:
                return
            item.status_execucao = status
            item.mensagem_resultado = (mensagem_resultado or "")[:1000]
            item.save(update_fields=["status_execucao", "mensagem_resultado", "atualizado_em"])
        except Exception as exc:
            logger.warning("[POOL BO] Falha ao atualizar histórico de consulta PAP: %s", exc)

    executar_orm_em_thread_limpa(_op)


def limpar_sessoes_expiradas(empresa_id: Optional[int] = None):
    """
    Limpa locks de CredencialRoboPAP com mais de LOCK_TIMEOUT_MINUTOS no escopo da empresa.
    Retorna o número de registros liberados.
    """
    return _limpar_locks_expirados(empresa_id=empresa_id)


# Tipos de automação PAP (usados em obter_login_bo e PapBoEmUso)
TIPO_AUTOMACAO_VENDER = 'vender'
TIPO_AUTOMACAO_CREDITO = 'credito'
TIPO_AUTOMACAO_PEDIDO = 'pedido'
TIPO_AUTOMACAO_STATUS = 'status'

# Mensagem quando não há nenhum login BO liberado para aquela automação
def _msg_nenhum_bo_para_automacao(tipo_automacao: str) -> str:
    nomes = {
        TIPO_AUTOMACAO_VENDER: 'VENDER',
        TIPO_AUTOMACAO_CREDITO: 'CRÉDITO',
        TIPO_AUTOMACAO_PEDIDO: 'PEDIDO',
        TIPO_AUTOMACAO_STATUS: 'STATUS',
    }
    nome = nomes.get(tipo_automacao, tipo_automacao)
    return (
        f"⚠️ *Nenhum login BackOffice está liberado para esta ação ({nome})*\n\n"
        "Entre em contato com o administrador para liberar logins para esta automação na Governança (Logins PAP)."
    )


def _chave_afinidade_bo(bo_usuario) -> Tuple[int, float, float, int]:
    """Ordenação determinística para maximizar reuso de sessão quente por tenant.

    Prioridade:
    1) has_pap_auth=True primeiro (0 antes de 1)
    2) maior frescor max(renewed_at, updated_at) primeiro (-freshness)
    3) maior ultimo_uso primeiro (-ultimo_uso_ts)
    4) menor id (desempate determinístico)
    """
    from crm_app import pap_session_store

    emp_id = getattr(bo_usuario, "empresa_id", None)
    matricula = (getattr(bo_usuario, "matricula", "") or "").strip()
    has_pap_auth = False
    freshness = 0.0

    if emp_id and matricula:
        try:
            meta = pap_session_store.obter_metadados_sessao_cache(emp_id, matricula)
            if meta:
                has_pap_auth = bool(meta.get("has_pap_auth"))
                freshness = float(meta.get("updated_at") or 0.0)
            ren_ts = pap_session_store.obter_ultima_renovacao_ts(emp_id, matricula)
            if ren_ts > freshness:
                freshness = ren_ts
            if not has_pap_auth:
                caminho = pap_session_store.caminho_sessao(emp_id, matricula)
                dados_local = pap_session_store._ler_json(caminho)
                if dados_local and pap_session_store._storage_tem_auth_pap(dados_local):
                    has_pap_auth = True
                    freshness = max(freshness, pap_session_store._mtime_seguro(caminho))
        except Exception:
            pass

    ultimo_uso = getattr(bo_usuario, "ultimo_uso", None)
    ultimo_uso_ts = ultimo_uso.timestamp() if ultimo_uso else 0.0
    return (0 if has_pap_auth else 1, -freshness, -ultimo_uso_ts, int(bo_usuario.id))


def obter_login_bo(
    vendedor_telefone: str,
    sessao_whatsapp_id: Optional[int] = None,
    tipo_automacao: Optional[str] = None,
    contador_uso_por_bo: Optional[dict] = None,
    *,
    empresa_id: Optional[int] = None,
):
    """
    Obtém um login BackOffice (Robô) disponível para uso na automação PAP.
    Usa afinidade determinística por tenant para reaproveitar a sessão quente/saudável.
    """
    from crm_app.pap_worker_warm_session import executar_orm_em_thread_limpa

    def _op():
        from tenants.utils import get_current_tenant
        from usuarios.models import CredencialRoboPAP

        emp_id = empresa_id
        if emp_id is None:
            tenant_atual = get_current_tenant()
            if tenant_atual is not None and getattr(tenant_atual, "pk", None):
                emp_id = int(tenant_atual.pk)

        _limpar_locks_expirados(empresa_id=emp_id)

        # Buscar robôs com função WHATSAPP_BOT e ativos no escopo da empresa
        bo_queryset = CredencialRoboPAP.objects.filter(
            funcao='WHATSAPP_BOT',
            ativo=True,
        ).exclude(matricula='').exclude(senha='').distinct()
        if emp_id is not None:
            bo_queryset = bo_queryset.filter(empresa_id=int(emp_id))

        existem_bos_elegiveis = bo_queryset.exists()

        # Excluir os que já estão em uso
        bo_queryset = bo_queryset.filter(em_uso=False)

        bo_list = list(bo_queryset)
        if not bo_list:
            if tipo_automacao and not existem_bos_elegiveis:
                return (None, _msg_nenhum_bo_para_automacao(tipo_automacao))
            return (None, MSG_TODOS_ACESSOS_EM_USO)

        if contador_uso_por_bo:
            bo_list.sort(key=lambda b: (contador_uso_por_bo.get(b.id, 0), _chave_afinidade_bo(b)))
        else:
            bo_list.sort(key=_chave_afinidade_bo)

        for bo_usuario in bo_list:
            try:
                with transaction.atomic():
                    qs_lock = CredencialRoboPAP.objects.select_for_update()
                    if emp_id is not None:
                        qs_lock = qs_lock.filter(empresa_id=int(emp_id))
                    robo = qs_lock.get(id=bo_usuario.id)
                    if robo.em_uso:
                        continue
                    robo.em_uso = True
                    robo.ultimo_uso = timezone.now()
                    robo.save(update_fields=["em_uso", "ultimo_uso"])
                logger.info(
                    "[POOL BO] Robo PAP emp=%s %s alocado para %s (automação=%s)",
                    getattr(bo_usuario, "empresa_id", emp_id),
                    bo_usuario.matricula,
                    vendedor_telefone,
                    tipo_automacao or "qualquer",
                )
                _registrar_historico_consulta_pap(
                    vendedor_telefone=vendedor_telefone,
                    bo_usuario=bo_usuario,
                    tipo_automacao=tipo_automacao,
                )
                return bo_usuario, None
            except Exception as e:
                logger.debug(f"[POOL BO] Robo {bo_usuario.id} indisponível: {e}")
                continue

        return (None, MSG_TODOS_ACESSOS_EM_USO)

    return executar_orm_em_thread_limpa(_op)


def aguardar_login_bo(
    vendedor_telefone: str,
    tipo_automacao: str = TIPO_AUTOMACAO_STATUS,
    *,
    timeout_seg: int = 600,
    intervalo_seg: int = 45,
    contador_uso_por_bo: Optional[dict] = None,
    empresa_id: Optional[int] = None,
) -> Tuple[Optional["Usuario"], Optional[str]]:
    """Espera até um login BO ficar livre ou estourar o timeout."""
    import time

    deadline = time.time() + max(30, timeout_seg)
    while time.time() < deadline:
        bo, err = obter_login_bo(
            vendedor_telefone,
            None,
            tipo_automacao=tipo_automacao,
            contador_uso_por_bo=contador_uso_por_bo,
            empresa_id=empresa_id,
        )
        if bo:
            return bo, None
        if err and "Nenhum login BackOffice" in (err or ""):
            return None, err
        time.sleep(max(15, intervalo_seg))
    return None, MSG_TODOS_ACESSOS_EM_USO


def adicionar_a_fila_pap(
    telefone: str,
    tipo_acao: str = "vender",
    sessao_whatsapp_id: Optional[int] = None,
) -> "FilaEsperaPAP":
    """
    Coloca o usuário na fila de espera (ou atualiza posição se já estiver).
    Remove entradas anteriores do mesmo telefone para evitar duplicidade.

    Args:
        telefone: Telefone do usuário
        tipo_acao: 'vender', 'pedido', 'status' ou 'credito'
        sessao_whatsapp_id: ID da SessaoWhatsapp (opcional)

    Returns:
        Instância de FilaEsperaPAP criada
    """
    from crm_app.models import FilaEsperaPAP

    FilaEsperaPAP.objects.filter(telefone=telefone).delete()
    entrada = FilaEsperaPAP.objects.create(
        telefone=telefone,
        tipo_acao=tipo_acao,
        sessao_whatsapp_id=sessao_whatsapp_id,
    )
    logger.info(f"[POOL BO] Entrada na fila: {telefone} (tipo={tipo_acao})")
    return entrada


def _notificar_proximo_da_fila() -> None:
    """
    Após liberar um login: pega o primeiro da fila, remove e envia WhatsApp
    avisando que um login foi liberado.
    """
    from crm_app.models import FilaEsperaPAP
    from crm_app.whatsapp_service import WhatsAppService

    entrada = FilaEsperaPAP.objects.order_by("created_at").first()
    if not entrada:
        return
    telefone = entrada.telefone
    tipo = entrada.tipo_acao or "vender"
    entrada.delete()
    logger.info(f"[POOL BO] Notificando próximo da fila: {telefone} (tipo={tipo})")

    comando = {"vender": "VENDER", "pedido": "PEDIDO", "status": "STATUS", "credito": "CRÉDITO", "link": "LINK"}.get(
        tipo, "VENDER"
    )
    msg = (
        "✅ *Um login PAP foi liberado!*\n\n"
        f"Digite *{comando}* agora para usar.\n\n"
        "Se demorar, outro usuário pode pegar o login e você será avisado de novo quando liberar."
    )
    try:
        WhatsAppService().enviar_mensagem_texto(telefone, msg)
        from django.core.cache import cache
        cache.set(f"pap_fila_notificado:{telefone}", "1", timeout=120)  # 2 min para mensagem "recolocado"
    except Exception as e:
        logger.exception(f"[POOL BO] Erro ao notificar fila para {telefone}: {e}")


def obter_mensagem_fila_ocupado(telefone: str, tipo_acao: str = "vender") -> str:
    """
    Adiciona o usuário à fila e retorna a mensagem a enviar (ocupado / recolocado).
    Usado pelo webhook quando obter_login_bo retorna MSG_TODOS_ACESSOS_EM_USO.
    """
    from crm_app.pap_worker_warm_session import executar_orm_em_thread_limpa

    def _op() -> str:
        from django.core.cache import cache

        adicionar_a_fila_pap(telefone, tipo_acao=tipo_acao)
        comando = {"vender": "VENDER", "pedido": "PEDIDO", "status": "STATUS", "credito": "CRÉDITO", "link": "LINK"}.get(
            tipo_acao, "VENDER"
        )
        chave = f"pap_fila_notificado:{telefone}"
        if cache.get(chave):
            cache.delete(chave)
            return (
                "⚠️ *Login já ocupado novamente.*\n\n"
                "Você foi recolocado na fila. Avisaremos na próxima liberação.\n\n"
                f"Digite *{comando}* quando receber o aviso."
            )
        return (
            "📋 *Você está na fila.*\n\n"
            "Quando um login for liberado, avisaremos aqui.\n\n"
            f"Digite *{comando}* quando receber o aviso."
        )

    return executar_orm_em_thread_limpa(_op)


def liberar_todos_bos() -> Tuple[int, str]:
    """
    Libera todos os logins PAP.
    Útil quando os logins ficaram travados sem uso (ex.: sessão caiu e o lock não foi liberado).
    Retorna (quantidade_liberada, mensagem).
    """
    from usuarios.models import CredencialRoboPAP

    try:
        total = CredencialRoboPAP.objects.filter(em_uso=True).update(em_uso=False)
        if total == 0:
            return 0, "Nenhum robô estava em uso."
        logger.info(f"[POOL BO] Liberados todos os {total} Robôs (logoff manual).")
        return total, f"Liberados {total} robôs PAP. Eles voltam ao pool para o bot."
    except Exception as e:
        logger.exception(f"[POOL BO] Erro ao liberar todos: {e}")
        return 0, f"Erro ao liberar: {e}"


def liberar_bo(
    bo_usuario_id: int,
    vendedor_telefone: str,
    *,
    empresa_id: Optional[int] = None,
) -> bool:
    """
    Libera o robô PAP após conclusão da venda (sucesso, erro ou cancelamento).
    Se houver fila de espera, notifica o primeiro da fila por WhatsApp.
    """
    from crm_app.pap_worker_warm_session import executar_orm_em_thread_limpa

    def _op() -> bool:
        from tenants.utils import get_current_tenant
        from usuarios.models import CredencialRoboPAP

        emp_id = empresa_id
        if emp_id is None:
            tenant_atual = get_current_tenant()
            if tenant_atual is not None and getattr(tenant_atual, "pk", None):
                emp_id = int(tenant_atual.pk)

        try:
            qs = CredencialRoboPAP.objects.filter(id=bo_usuario_id, em_uso=True)
            if emp_id is not None:
                qs = qs.filter(empresa_id=int(emp_id))
            deletados = qs.update(em_uso=False)
            if deletados > 0:
                logger.info(
                    "[POOL BO] Liberado Robo id=%s (emp=%s) usado por %s",
                    bo_usuario_id,
                    emp_id,
                    vendedor_telefone,
                )
                _notificar_proximo_da_fila()
            return deletados > 0
        except Exception as e:
            logger.exception(f"[POOL BO] Erro ao liberar Robo: {e}")
            return False

    return bool(executar_orm_em_thread_limpa(_op))
