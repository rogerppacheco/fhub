"""
Base de cobrança SaaS do Fhub: planos comerciais, assinaturas, faturas Stripe
e registro idempotente de eventos de webhook.
"""
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.db import models
from django.utils import timezone


class Plano(models.Model):
    nome = models.CharField('Nome', max_length=100, unique=True)
    preco_mensal = models.DecimalField('Preço mensal (R$)', max_digits=10, decimal_places=2)
    max_usuarios = models.PositiveIntegerField('Máximo de usuários')
    ativo = models.BooleanField('Ativo', default=True)
    stripe_product_id = models.CharField(
        'Stripe Product ID',
        max_length=120,
        blank=True,
        default='',
    )
    stripe_price_id = models.CharField(
        'Stripe Price ID',
        max_length=120,
        blank=True,
        default='',
    )
    features = models.JSONField(
        'Módulos / Features liberados',
        default=dict,
        blank=True,
        help_text='Mapa JSON com módulos e limites habilitados para este plano.',
    )
    dias_carencia_padrao = models.PositiveIntegerField(
        'Dias de carência padrão (PAST_DUE)',
        default=0,
        help_text='Quantidade de dias de tolerância em PAST_DUE antes do bloqueio operacional.',
    )

    class Meta:
        verbose_name = 'Plano'
        verbose_name_plural = 'Planos'
        ordering = ['preco_mensal', 'nome']

    def __str__(self):
        return self.nome


# Alias semântico para o módulo SaaS mantendo 100% compatibilidade com a tabela billing_plano.
PlanoSaaS = Plano


class Assinatura(models.Model):
    class Status(models.TextChoices):
        TRIAL = 'trial', 'Período de teste'
        ACTIVE = 'active', 'Ativa'
        PENDING_PAYMENT = 'pending_payment', 'Aguardando pagamento'
        PAST_DUE = 'past_due', 'Em atraso'
        SUSPENDED = 'suspended', 'Suspensa'
        CANCELED = 'canceled', 'Cancelada'

    # Só estes status dão acesso incondicional à plataforma. PAST_DUE pode liberar
    # temporariamente se houver dias_carencia configurados e ainda não expirados.
    STATUS_LIBERADOS = (Status.TRIAL, Status.ACTIVE)

    empresa = models.OneToOneField(
        'tenants.Empresa',
        on_delete=models.CASCADE,
        related_name='assinatura',
        verbose_name='Empresa',
    )
    plano = models.ForeignKey(
        Plano,
        on_delete=models.PROTECT,
        related_name='assinaturas',
        verbose_name='Plano',
    )
    status = models.CharField(
        'Status',
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING_PAYMENT,
    )
    gateway_customer_id = models.CharField(
        'ID do cliente no gateway',
        max_length=100,
        null=True,
        blank=True,
        help_text='Identificador do cliente no gateway de pagamento (Asaas, Stripe).',
    )
    stripe_customer_id = models.CharField(
        'Stripe Customer ID',
        max_length=120,
        null=True,
        blank=True,
        db_index=True,
    )
    stripe_subscription_id = models.CharField(
        'Stripe Subscription ID',
        max_length=120,
        null=True,
        blank=True,
        db_index=True,
    )
    current_period_end = models.DateTimeField(
        'Fim do período atual',
        null=True,
        blank=True,
    )
    dias_carencia = models.PositiveIntegerField(
        'Dias de carência (PAST_DUE)',
        default=0,
        help_text='Dias de tolerância em atraso antes do paywall HTTP 402.',
    )
    past_due_since = models.DateTimeField(
        'Em atraso desde',
        null=True,
        blank=True,
    )
    data_vencimento = models.DateField('Data de vencimento')

    class Meta:
        verbose_name = 'Assinatura'
        verbose_name_plural = 'Assinaturas'

    def __str__(self):
        return f'{self.empresa} — {self.plano} ({self.get_status_display()})'

    @classmethod
    def status_para_tenant(cls, status: str | None) -> str:
        mapa = {
            cls.Status.TRIAL: 'TRIAL',
            cls.Status.ACTIVE: 'ACTIVE',
            cls.Status.PAST_DUE: 'PAST_DUE',
            cls.Status.SUSPENDED: 'SUSPENDED',
            cls.Status.CANCELED: 'CANCELED',
            cls.Status.PENDING_PAYMENT: 'SUSPENDED',
        }
        return mapa.get(status or '', 'SUSPENDED')

    @classmethod
    def status_bloqueia(cls, status):
        """Indica se ``status`` (``None`` = empresa sem assinatura) aciona o paywall."""
        return status not in cls.STATUS_LIBERADOS

    def dentro_da_carencia(self, agora=None) -> bool:
        """Indica se uma assinatura PAST_DUE ainda está dentro da janela de carência."""
        if self.status != self.Status.PAST_DUE or not self.dias_carencia:
            return False
        referencia = self.past_due_since
        if referencia is None and self.data_vencimento is not None:
            referencia = timezone.make_aware(
                datetime.combine(self.data_vencimento, time.min),
                timezone.get_current_timezone(),
            )
        if referencia is None:
            return False
        agora = agora or timezone.now()
        return agora < (referencia + timedelta(days=self.dias_carencia))

    def bloqueia_acesso(self, agora=None) -> bool:
        if self.status in self.STATUS_LIBERADOS:
            return False
        if self.status == self.Status.PAST_DUE and self.dentro_da_carencia(agora=agora):
            return False
        return True

    @property
    def bloqueada(self):
        return self.bloqueia_acesso()

    def save(self, *args, **kwargs):
        # Mantém gateway_customer_id e stripe_customer_id coerentes.
        if self.stripe_customer_id and not self.gateway_customer_id:
            self.gateway_customer_id = self.stripe_customer_id
        elif self.gateway_customer_id and not self.stripe_customer_id and self.gateway_customer_id.startswith('cus_'):
            self.stripe_customer_id = self.gateway_customer_id

        if self.status == self.Status.PAST_DUE and self.past_due_since is None:
            self.past_due_since = timezone.now()
        elif self.status in (self.Status.ACTIVE, self.Status.TRIAL) and self.past_due_since is not None:
            self.past_due_since = None

        super().save(*args, **kwargs)

        # Espelha status e stripe_customer_id na Empresa sem disparar recursão.
        if self.empresa_id:
            from tenants.models import Empresa

            atualizacoes = {'status': self.status_para_tenant(self.status)}
            if self.stripe_customer_id:
                atualizacoes['stripe_customer_id'] = self.stripe_customer_id
            Empresa.objects.filter(pk=self.empresa_id).update(**atualizacoes)


class FaturaSaaS(models.Model):
    class Status(models.TextChoices):
        DRAFT = 'DRAFT', 'Rascunho'
        OPEN = 'OPEN', 'Em aberto'
        PAID = 'PAID', 'Paga'
        VOID = 'VOID', 'Anulada'
        UNCOLLECTIBLE = 'UNCOLLECTIBLE', 'Incobrável'

    empresa = models.ForeignKey(
        'tenants.Empresa',
        on_delete=models.CASCADE,
        related_name='faturas_saas',
        verbose_name='Empresa',
    )
    assinatura = models.ForeignKey(
        Assinatura,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='faturas',
        verbose_name='Assinatura',
    )
    stripe_invoice_id = models.CharField(
        'Stripe Invoice ID',
        max_length=120,
        unique=True,
    )
    valor = models.DecimalField(
        'Valor',
        max_digits=10,
        decimal_places=2,
        default=Decimal('0.00'),
    )
    moeda = models.CharField('Moeda', max_length=10, default='brl')
    vencimento = models.DateTimeField('Vencimento', null=True, blank=True)
    pago_em = models.DateTimeField('Pago em', null=True, blank=True)
    status = models.CharField(
        'Status',
        max_length=20,
        choices=Status.choices,
        default=Status.OPEN,
        db_index=True,
    )
    hosted_invoice_url = models.URLField('URL da Fatura', max_length=500, blank=True, default='')
    invoice_pdf = models.URLField('PDF da Fatura', max_length=500, blank=True, default='')
    descricao = models.CharField('Descrição', max_length=255, blank=True, default='')
    criado_em = models.DateTimeField('Criado em', auto_now_add=True)
    atualizado_em = models.DateTimeField('Atualizado em', auto_now=True)

    class Meta:
        verbose_name = 'Fatura SaaS'
        verbose_name_plural = 'Faturas SaaS'
        ordering = ['-vencimento', '-criado_em', '-id']

    def __str__(self):
        return f'{self.stripe_invoice_id} ({self.empresa} — {self.status})'


class WebhookEventLog(models.Model):
    class Status(models.TextChoices):
        RECEIVED = 'RECEIVED', 'Recebido'
        PROCESSED = 'PROCESSED', 'Processado'
        IGNORED = 'IGNORED', 'Ignorado'
        FAILED = 'FAILED', 'Falhou'

    provider = models.CharField('Provedor', max_length=40, default='stripe', db_index=True)
    event_id = models.CharField('Event ID', max_length=150, unique=True)
    event_type = models.CharField('Tipo do Evento', max_length=120, db_index=True)
    payload = models.JSONField('Payload', default=dict, blank=True)
    processed_at = models.DateTimeField('Processado em', auto_now_add=True, db_index=True)
    status = models.CharField(
        'Status',
        max_length=20,
        choices=Status.choices,
        default=Status.RECEIVED,
        db_index=True,
    )
    error_message = models.TextField('Erro', blank=True, default='')

    class Meta:
        verbose_name = 'Log de Webhook'
        verbose_name_plural = 'Logs de Webhook'
        ordering = ['-processed_at', '-id']

    def __str__(self):
        return f'{self.provider}:{self.event_type} ({self.event_id})'
