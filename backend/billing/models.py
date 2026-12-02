"""
Base de cobrança SaaS do Fhub: planos comerciais e a assinatura de cada empresa.
"""
from django.db import models


class Plano(models.Model):
    nome = models.CharField('Nome', max_length=100, unique=True)
    preco_mensal = models.DecimalField('Preço mensal (R$)', max_digits=10, decimal_places=2)
    max_usuarios = models.PositiveIntegerField('Máximo de usuários')
    ativo = models.BooleanField('Ativo', default=True)

    class Meta:
        verbose_name = 'Plano'
        verbose_name_plural = 'Planos'
        ordering = ['preco_mensal', 'nome']

    def __str__(self):
        return self.nome


class Assinatura(models.Model):
    class Status(models.TextChoices):
        TRIAL = 'trial', 'Período de teste'
        ACTIVE = 'active', 'Ativa'
        PENDING_PAYMENT = 'pending_payment', 'Aguardando pagamento'
        CANCELED = 'canceled', 'Cancelada'
        PAST_DUE = 'past_due', 'Em atraso'

    # Só estes status dão acesso à plataforma. Qualquer outro — inclusive um status
    # que venha a ser criado — e a falta de assinatura bloqueiam (paywall).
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
    data_vencimento = models.DateField('Data de vencimento')

    class Meta:
        verbose_name = 'Assinatura'
        verbose_name_plural = 'Assinaturas'

    def __str__(self):
        return f'{self.empresa} — {self.plano} ({self.get_status_display()})'

    @classmethod
    def status_bloqueia(cls, status):
        """Indica se ``status`` (``None`` = empresa sem assinatura) aciona o paywall."""
        return status not in cls.STATUS_LIBERADOS

    @property
    def bloqueada(self):
        return self.status_bloqueia(self.status)
