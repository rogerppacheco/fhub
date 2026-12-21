"""
Serializers do Control Plane SaaS (``/api/platform/``).

Separa explicitamente os campos visíveis a ``PLATFORM_ADMIN`` e a
``PLATFORM_SUPPORT`` para impedir exposição de valores financeiros ao suporte.
"""
from decimal import Decimal
from typing import Any
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import serializers

_TZ_SAO_PAULO = ZoneInfo('America/Sao_Paulo')


class LocalDateTimeField(serializers.DateTimeField):
    """
    Aceita tanto ISO 8601 com timezone quanto ``datetime-local`` (``YYYY-MM-DDTHH:MM``)
    sem offset, interpretando strings naive explicitamente em ``America/Sao_Paulo``.
    """

    def to_internal_value(self, value):
        if isinstance(value, str):
            bruto = value.strip()
            if not bruto:
                return None
            dt = parse_datetime(bruto)
            if dt is not None:
                if timezone.is_naive(dt):
                    return dt.replace(tzinfo=_TZ_SAO_PAULO)
                return dt
        return super().to_internal_value(value)

from billing.models import Assinatura, Plano
from billing.usage_service import validar_faixas_pedido_pap

from .matriz import MATRIZ_SLUG
from .models import Empresa, PlatformAuditLog
from .plataforma_serializers import SLUG_MAX, SLUG_MIN, _SLUG_RE, _validar_cnpj, _validar_nome
from .platform_permissions import PLATFORM_ROLES, obter_papel_plataforma

Usuario = get_user_model()


class PlatformPlanAdminSerializer(serializers.ModelSerializer):
    valor_setup = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal('0.00'),
        required=False,
    )
    valor_venda_instalada = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal('0.00'),
        required=False,
    )

    class Meta:
        model = Plano
        fields = (
            'id',
            'nome',
            'preco_mensal',
            'max_usuarios',
            'ativo',
            'stripe_product_id',
            'stripe_price_id',
            'features',
            'dias_carencia_padrao',
            'cobra_por_uso',
            'valor_setup',
            'modo_faixa_pedido',
            'faixas_pedido_pap',
            'valor_venda_instalada',
        )

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        cobra_por_uso = attrs.get(
            'cobra_por_uso',
            getattr(self.instance, 'cobra_por_uso', False),
        )
        faixas_presente = 'faixas_pedido_pap' in attrs
        faixas = attrs.get(
            'faixas_pedido_pap',
            getattr(self.instance, 'faixas_pedido_pap', []),
        )
        if cobra_por_uso:
            try:
                attrs['faixas_pedido_pap'] = validar_faixas_pedido_pap(faixas)
            except ValueError as exc:
                raise serializers.ValidationError({'faixas_pedido_pap': [str(exc)]}) from None
        elif faixas_presente and faixas:
            try:
                attrs['faixas_pedido_pap'] = validar_faixas_pedido_pap(faixas)
            except ValueError as exc:
                raise serializers.ValidationError({'faixas_pedido_pap': [str(exc)]}) from None
        return attrs


class PlatformPlanSupportSerializer(serializers.ModelSerializer):
    """Visão do plano sem valores financeiros para ``PLATFORM_SUPPORT``."""

    class Meta:
        model = Plano
        fields = ('id', 'nome', 'max_usuarios', 'ativo', 'features', 'dias_carencia_padrao')


class PlatformTenantAdminSerializer(serializers.ModelSerializer):
    matriz = serializers.SerializerMethodField()
    assinatura = serializers.SerializerMethodField()
    usuarios_ativos = serializers.IntegerField(read_only=True)
    gestor_pendente = serializers.CharField(read_only=True, allow_null=True)

    class Meta:
        model = Empresa
        fields = (
            'id',
            'slug',
            'nome',
            'cnpj',
            'email_financeiro',
            'ativo',
            'status',
            'stripe_customer_id',
            'matriz',
            'criado_em',
            'usuarios_ativos',
            'gestor_pendente',
            'assinatura',
        )

    def get_matriz(self, empresa: Empresa) -> bool:
        return empresa.slug == MATRIZ_SLUG

    def get_assinatura(self, empresa: Empresa) -> dict[str, Any] | None:
        assinatura = getattr(empresa, 'assinatura', None)
        if assinatura is None:
            return None
        return {
            'id': assinatura.pk,
            'status': assinatura.status,
            'plano': assinatura.plano_id,
            'plano_nome': assinatura.plano.nome,
            'preco_mensal': str(assinatura.plano.preco_mensal),
            'max_usuarios': assinatura.plano.max_usuarios,
            'data_vencimento': assinatura.data_vencimento.isoformat(),
            'current_period_end': (
                assinatura.current_period_end.isoformat() if assinatura.current_period_end else None
            ),
            'dias_carencia': assinatura.dias_carencia,
            'inicio_cobranca_variavel': (
                assinatura.inicio_cobranca_variavel.isoformat()
                if assinatura.inicio_cobranca_variavel
                else None
            ),
            'cobra_por_uso': bool(assinatura.plano.cobra_por_uso),
            'stripe_customer_id': assinatura.stripe_customer_id,
            'stripe_subscription_id': assinatura.stripe_subscription_id,
            'bloqueada': assinatura.bloqueada,
        }


class PlatformTenantSupportSerializer(serializers.ModelSerializer):
    """Visão operacional do tenant para ``PLATFORM_SUPPORT`` (sem valores financeiros)."""

    matriz = serializers.SerializerMethodField()
    assinatura = serializers.SerializerMethodField()
    usuarios_ativos = serializers.IntegerField(read_only=True)

    class Meta:
        model = Empresa
        fields = (
            'id',
            'slug',
            'nome',
            'cnpj',
            'ativo',
            'status',
            'matriz',
            'criado_em',
            'usuarios_ativos',
            'assinatura',
        )

    def get_matriz(self, empresa: Empresa) -> bool:
        return empresa.slug == MATRIZ_SLUG

    def get_assinatura(self, empresa: Empresa) -> dict[str, Any] | None:
        assinatura = getattr(empresa, 'assinatura', None)
        if assinatura is None:
            return None
        return {
            'status': assinatura.status,
            'plano': assinatura.plano_id,
            'plano_nome': assinatura.plano.nome,
            'max_usuarios': assinatura.plano.max_usuarios,
            'data_vencimento': assinatura.data_vencimento.isoformat(),
            'dias_carencia': assinatura.dias_carencia,
            'bloqueada': assinatura.bloqueada,
        }


class PlatformTenantCreateSerializer(serializers.Serializer):
    nome = serializers.CharField(max_length=150)
    slug = serializers.CharField(min_length=SLUG_MIN, max_length=SLUG_MAX)
    cnpj = serializers.CharField(required=False, allow_blank=True, max_length=30)
    email_financeiro = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    assinatura_status = serializers.ChoiceField(choices=Assinatura.Status.choices, required=False)
    assinatura_plano = serializers.PrimaryKeyRelatedField(queryset=Plano.objects, required=False)
    dias_carencia = serializers.IntegerField(min_value=0, max_value=90, required=False)

    def validate_nome(self, nome: str) -> str:
        return _validar_nome(nome)

    def validate_slug(self, slug: str) -> str:
        if not _SLUG_RE.match(slug):
            raise serializers.ValidationError(
                'Use só letras minúsculas, números e hifens, sem espaços nem acentos.'
            )
        if Empresa.objects.filter(slug=slug).exists():
            raise serializers.ValidationError('Já existe uma empresa com este identificador.')
        return slug

    def validate_cnpj(self, cnpj: str) -> str:
        return _validar_cnpj(cnpj)

    def validate_email_financeiro(self, value: str | None) -> str | None:
        val = (value or '').strip().lower()
        return val or None


class PlatformTenantUpdateSerializer(serializers.Serializer):
    nome = serializers.CharField(max_length=150, required=False)
    cnpj = serializers.CharField(required=False, allow_blank=True, max_length=30)
    email_financeiro = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    ativo = serializers.BooleanField(required=False)
    assinatura_status = serializers.ChoiceField(choices=Assinatura.Status.choices, required=False)
    assinatura_plano = serializers.PrimaryKeyRelatedField(queryset=Plano.objects, required=False)
    assinatura_vencimento = serializers.DateField(required=False)
    dias_carencia = serializers.IntegerField(min_value=0, max_value=90, required=False)
    inicio_cobranca_variavel = LocalDateTimeField(required=False, allow_null=True)

    def validate_nome(self, nome: str) -> str:
        return _validar_nome(nome, self.instance)

    def validate_cnpj(self, cnpj: str) -> str:
        return _validar_cnpj(cnpj, self.instance)

    def validate_email_financeiro(self, value: str | None) -> str | None:
        val = (value or '').strip().lower()
        return val or None

    def validate_ativo(self, ativo: bool) -> bool:
        if not ativo and self.instance.slug == MATRIZ_SLUG:
            raise serializers.ValidationError('A Empresa Matriz não pode ser inativada.')
        return ativo

    def validate_assinatura_status(self, status_val: str) -> str:
        if self.instance.slug == MATRIZ_SLUG and Assinatura.status_bloqueia(status_val):
            raise serializers.ValidationError(
                'A assinatura da Empresa Matriz não pode ficar em um status que bloqueia o acesso.'
            )
        return status_val

    def validate_assinatura_plano(self, plano: Plano) -> Plano:
        atual = getattr(self.instance, 'assinatura', None)
        if not plano.ativo and (atual is None or atual.plano_id != plano.pk):
            raise serializers.ValidationError('Este plano está inativo.')
        return plano


class PlatformTeamUserSerializer(serializers.ModelSerializer):
    nome = serializers.SerializerMethodField()
    platform_role = serializers.SerializerMethodField()

    class Meta:
        model = Usuario
        fields = (
            'id',
            'username',
            'first_name',
            'last_name',
            'nome',
            'email',
            'platform_role',
            'is_superuser',
            'is_active',
            'last_login',
            'date_joined',
        )

    def get_nome(self, obj) -> str:
        return obj.get_full_name() or obj.username

    def get_platform_role(self, obj) -> str | None:
        return obter_papel_plataforma(obj)


class PlatformTeamPromoteSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    email = serializers.EmailField(required=False, allow_blank=True, default='')
    platform_role = serializers.ChoiceField(choices=[(r, r) for r in PLATFORM_ROLES])
    desvincular_empresa = serializers.BooleanField(default=False)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        username = (attrs.get('username') or '').strip()
        email = (attrs.get('email') or '').strip()
        if not username and not email:
            raise serializers.ValidationError(
                {'detail': 'Informe o login (username) ou o e-mail do usuário a ser promovido.'}
            )
        attrs['username'] = username
        attrs['email'] = email
        return attrs


class PlatformTeamCreateSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    email = serializers.EmailField(required=False, allow_blank=True, default='')
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    platform_role = serializers.ChoiceField(choices=[(r, r) for r in PLATFORM_ROLES])
    password = serializers.CharField(min_length=8, write_only=True, required=False, allow_blank=True)

    def validate_username(self, value: str) -> str:
        username = value.strip()
        if Usuario.objects.filter(username__iexact=username).exists():
            raise serializers.ValidationError('Já existe um usuário com este login.')
        return username


class PlatformTeamUpdateSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False, allow_blank=True)
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    platform_role = serializers.ChoiceField(choices=[(r, r) for r in PLATFORM_ROLES], required=False)
    is_active = serializers.BooleanField(required=False)
    password = serializers.CharField(min_length=8, write_only=True, required=False, allow_blank=True)


class PlatformClientUserSerializer(serializers.ModelSerializer):
    nome = serializers.SerializerMethodField()
    perfil_nome = serializers.CharField(source='perfil.nome', read_only=True, default=None)

    class Meta:
        model = Usuario
        fields = (
            'id',
            'username',
            'nome',
            'email',
            'perfil_nome',
            'is_active',
            'obriga_troca_senha',
            'last_login',
        )

    def get_nome(self, obj) -> str:
        return obj.get_full_name() or obj.username


class PlatformAuditLogSerializer(serializers.ModelSerializer):
    usuario_username = serializers.CharField(source='usuario.username', read_only=True, default=None)
    tenant_slug = serializers.CharField(source='tenant_alvo.slug', read_only=True, default=None)
    tenant_nome = serializers.CharField(source='tenant_alvo.nome', read_only=True, default=None)

    class Meta:
        model = PlatformAuditLog
        fields = (
            'id',
            'usuario',
            'usuario_username',
            'acao',
            'tenant_alvo',
            'tenant_slug',
            'tenant_nome',
            'metadados',
            'ip',
            'timestamp',
        )


class ImpersonationStartSerializer(serializers.Serializer):
    tenant_slug = serializers.SlugField(max_length=SLUG_MAX)
    motivo = serializers.CharField(max_length=255, required=False, allow_blank=True, default='')


class PlatformCheckoutLinkSerializer(serializers.Serializer):
    plano_id = serializers.IntegerField(min_value=1, required=False)


class PlatformInvoiceSubscriptionSerializer(serializers.Serializer):
    plano_id = serializers.IntegerField(min_value=1, required=False)
    dias_vencimento = serializers.IntegerField(min_value=1, max_value=60, required=False, default=5)


class PlatformOneTimeChargeSerializer(serializers.Serializer):
    descricao = serializers.CharField(max_length=255)
    valor = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal('0.50'))
    dias_vencimento = serializers.IntegerField(min_value=1, max_value=60, required=False, default=5)

    def validate_descricao(self, value: str) -> str:
        limpo = value.strip()
        if not limpo:
            raise serializers.ValidationError('Informe a descrição da cobrança.')
        return limpo
