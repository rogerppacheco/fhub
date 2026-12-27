"""Models do assistente web/app, isolados por empresa."""

from __future__ import annotations

from django.conf import settings
from django.db import models

from tenants.models import TenantAwareModel


class AssistenteJob(TenantAwareModel):
    """
    Trabalho assíncrono do assistente.

    Não depende de telefone nem de SessaoWhatsapp. Os parâmetros persistidos
    já chegam mascarados (CPF e telefone).
    """

    STATUS_PENDENTE = 'PENDENTE'
    STATUS_EM_EXECUCAO = 'EM_EXECUCAO'
    STATUS_CONCLUIDO = 'CONCLUIDO'
    STATUS_ERRO = 'ERRO'
    STATUS_CHOICES = [
        (STATUS_PENDENTE, 'Pendente'),
        (STATUS_EM_EXECUCAO, 'Em execução'),
        (STATUS_CONCLUIDO, 'Concluído'),
        (STATUS_ERRO, 'Erro'),
    ]

    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='assistente_jobs',
    )
    comando = models.CharField(max_length=32, db_index=True)
    status = models.CharField(
        max_length=16,
        choices=STATUS_CHOICES,
        default=STATUS_PENDENTE,
        db_index=True,
    )
    parametros_mascarados = models.JSONField(default=dict, blank=True)
    # Parâmetros de execução ficam só enquanto o job roda e são apagados ao concluir.
    # A retenção acompanha a mensagem: o usuário pode limpar o próprio histórico.
    parametros_execucao = models.JSONField(default=dict, blank=True)
    resultado = models.JSONField(default=dict, blank=True)
    erro_msg = models.CharField(max_length=500, blank=True, default='')
    task_id = models.CharField(max_length=64, blank=True, default='')
    criado_em = models.DateTimeField(auto_now_add=True, db_index=True)
    atualizado_em = models.DateTimeField(auto_now=True)
    concluido_em = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'crm_assistente_job'
        indexes = [
            models.Index(fields=['empresa', 'usuario', '-criado_em'], name='crm_assiste_empresa_d3b73b_idx'),
        ]

    def __str__(self) -> str:
        return f'AssistenteJob {self.pk} {self.comando} {self.status}'


class AssistenteMensagem(TenantAwareModel):
    """
    Mensagem do histórico do assistente no tenant.

    Política de retenção: ``texto_usuario`` guarda a entrada já mascarada
    (CPF ``***.***.***-XX``, telefone parcial). O texto bruto não é persistido.
    O usuário pode apagar o próprio histórico; a limpeza operacional recomendada
    é eliminar mensagens e jobs com mais de 90 dias.
    """

    PAPEL_USER = 'USER'
    PAPEL_ASSISTANT = 'ASSISTANT'
    PAPEL_CHOICES = [
        (PAPEL_USER, 'Usuário'),
        (PAPEL_ASSISTANT, 'Assistente'),
    ]

    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='assistente_mensagens',
    )
    papel = models.CharField(max_length=16, choices=PAPEL_CHOICES)
    comando = models.CharField(max_length=32, blank=True, default='')
    texto_usuario = models.TextField(blank=True, default='')
    resposta_estruturada = models.JSONField(default=dict, blank=True)
    job = models.ForeignKey(
        AssistenteJob,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='mensagens',
    )
    criado_em = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'crm_assistente_mensagem'
        indexes = [
            models.Index(fields=['empresa', 'usuario', '-criado_em'], name='crm_assiste_empresa_48437f_idx'),
        ]
        ordering = ['criado_em']

    def __str__(self) -> str:
        return f'AssistenteMensagem {self.pk} {self.papel}'


class ConfirmacaoClienteLink(TenantAwareModel):
    """
    Link público de confirmação do cliente.

    O token bruto só existe na resposta de criação. O banco guarda SHA-256.
    ``resumo_exibicao`` aceita apenas campos sanitizados, sem CPF, telefone ou e-mail.
    """

    STATUS_PENDENTE = 'PENDENTE'
    STATUS_CONFIRMADO = 'CONFIRMADO'
    STATUS_RECUSADO = 'RECUSADO'
    STATUS_EXPIRADO = 'EXPIRADO'
    STATUS_CHOICES = [
        (STATUS_PENDENTE, 'Pendente'),
        (STATUS_CONFIRMADO, 'Confirmado'),
        (STATUS_RECUSADO, 'Recusado'),
        (STATUS_EXPIRADO, 'Expirado'),
    ]

    criado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='confirmacoes_cliente',
    )
    venda = models.ForeignKey(
        'crm_app.Venda',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='confirmacoes_publicas',
    )
    protocolo = models.CharField(max_length=32, db_index=True)
    token_hash = models.CharField(max_length=64, unique=True)
    resumo_exibicao = models.JSONField(default=dict, blank=True)
    status = models.CharField(
        max_length=16,
        choices=STATUS_CHOICES,
        default=STATUS_PENDENTE,
        db_index=True,
    )
    expira_em = models.DateTimeField(db_index=True)
    respondido_em = models.DateTimeField(null=True, blank=True)
    motivo_recusa = models.CharField(max_length=280, blank=True, default='')
    criado_em = models.DateTimeField(auto_now_add=True, db_index=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'crm_confirmacao_cliente_link'
        indexes = [
            models.Index(fields=['empresa', 'criado_por', '-criado_em']),
        ]

    def __str__(self) -> str:
        return f'ConfirmacaoClienteLink {self.protocolo} {self.status}'


class VendaAssistenteRascunho(TenantAwareModel):
    """
    Rascunho da venda assistida no navegador.

    Dados do cliente ficam cifrados e são apagados ao concluir, errar em definitivo
    ou cancelar. A API devolve só máscaras.
    """

    STATUS_RASCUNHO = 'RASCUNHO'
    STATUS_AGUARDANDO_CONFIRMACAO = 'AGUARDANDO_CONFIRMACAO'
    STATUS_CONFIRMADO = 'CONFIRMADO'
    STATUS_PRONTO_ENVIO = 'PRONTO_ENVIO'
    STATUS_ENFILEIRADO = 'ENFILEIRADO'
    STATUS_EM_EXECUCAO = 'EM_EXECUCAO'
    STATUS_AGUARDANDO_MFA = 'AGUARDANDO_MFA'
    STATUS_CONCLUIDO = 'CONCLUIDO'
    STATUS_ERRO = 'ERRO'
    STATUS_CANCELADO = 'CANCELADO'
    STATUS_CHOICES = [
        (STATUS_RASCUNHO, 'Rascunho'),
        (STATUS_AGUARDANDO_CONFIRMACAO, 'Aguardando confirmação'),
        (STATUS_CONFIRMADO, 'Confirmado'),
        (STATUS_PRONTO_ENVIO, 'Pronto para envio'),
        (STATUS_ENFILEIRADO, 'Enfileirado'),
        (STATUS_EM_EXECUCAO, 'Em execução'),
        (STATUS_AGUARDANDO_MFA, 'Aguardando MFA'),
        (STATUS_CONCLUIDO, 'Concluído'),
        (STATUS_ERRO, 'Erro'),
        (STATUS_CANCELADO, 'Cancelado'),
    ]
    STATUS_TERMINAIS = (
        STATUS_CONCLUIDO,
        STATUS_ERRO,
        STATUS_CANCELADO,
    )

    criado_por = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='rascunhos_venda_assistente',
    )
    status = models.CharField(
        max_length=32,
        choices=STATUS_CHOICES,
        default=STATUS_RASCUNHO,
        db_index=True,
    )
    plano = models.ForeignKey(
        'crm_app.Plano',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='rascunhos_assistente',
    )
    forma_pagamento = models.ForeignKey(
        'crm_app.FormaPagamento',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='rascunhos_assistente',
    )
    endereco_resumo = models.JSONField(default=dict, blank=True)
    # Ciphertext Fernet. Nunca persistir CPF, telefone ou dado bancário em claro.
    dados_cliente_temp = models.TextField(blank=True, default='')
    confirmacao_link = models.ForeignKey(
        ConfirmacaoClienteLink,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='rascunhos_venda',
    )
    pap_job = models.ForeignKey(
        'crm_app.PapJobFila',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='rascunhos_venda',
    )
    venda = models.ForeignKey(
        'crm_app.Venda',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='rascunhos_assistente',
    )
    chave_idempotencia = models.CharField(max_length=80, blank=True, default='')
    protocolo_exibicao = models.CharField(max_length=32, blank=True, default='', db_index=True)
    ordem_servico = models.CharField(max_length=40, blank=True, default='')
    erro_msg = models.CharField(max_length=280, blank=True, default='')
    expira_em = models.DateTimeField(db_index=True)
    criado_em = models.DateTimeField(auto_now_add=True, db_index=True)
    atualizado_em = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'crm_venda_assistente_rascunho'
        indexes = [
            models.Index(fields=['empresa', 'criado_por', '-criado_em']),
        ]

    def __str__(self) -> str:
        return f'VendaAssistenteRascunho {self.pk} {self.status}'

    def limpar_dados_sensiveis(self) -> None:
        if self.dados_cliente_temp:
            self.dados_cliente_temp = ''
            self.save(update_fields=['dados_cliente_temp', 'atualizado_em'])
