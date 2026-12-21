"""
Núcleo multi-tenant do Fhub (banco compartilhado, schema compartilhado).

Cada linha de dados de negócio pertence a uma ``Empresa`` por meio da coluna
``empresa_id``. Os modelos de negócio herdam de ``TenantAwareModel``.
"""
from django.conf import settings
from django.db import models

from .matriz import MATRIZ_SLUG, buscar_matriz
from .utils import TenantNaoDefinido, em_escopo_global, get_current_tenant


class Empresa(models.Model):
    """Tenant da plataforma. O ``slug`` identifica a empresa na URL e no header ``X-Tenant-Slug``."""

    class Status(models.TextChoices):
        TRIAL = 'TRIAL', 'Período de teste'
        ACTIVE = 'ACTIVE', 'Ativa'
        PAST_DUE = 'PAST_DUE', 'Em atraso'
        SUSPENDED = 'SUSPENDED', 'Suspensa'
        CANCELED = 'CANCELED', 'Cancelada'

    nome = models.CharField('Nome', max_length=150)
    slug = models.SlugField(
        'Slug',
        unique=True,
        db_index=True,
        help_text='Identificador da empresa na URL e no cabeçalho X-Tenant-Slug.',
    )
    cnpj = models.CharField('CNPJ', max_length=18, blank=True)
    email_financeiro = models.EmailField('E-mail financeiro', null=True, blank=True)
    ativo = models.BooleanField('Ativa', default=True)
    status = models.CharField(
        'Status do tenant',
        max_length=20,
        choices=Status.choices,
        default=Status.ACTIVE,
        db_index=True,
    )
    stripe_customer_id = models.CharField(
        'ID do cliente na Stripe',
        max_length=120,
        null=True,
        blank=True,
        db_index=True,
    )
    criado_em = models.DateTimeField('Criado em', auto_now_add=True)
    atualizado_em = models.DateTimeField('Atualizado em', auto_now=True)

    class Meta:
        verbose_name = 'Empresa'
        verbose_name_plural = 'Empresas'
        ordering = ['nome']

    def __str__(self):
        return self.nome


class PlatformAuditLog(models.Model):
    """Trilha de auditoria das operações do Control Plane SaaS (incluindo Impersonation)."""

    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='platform_audit_logs',
        verbose_name='Usuário da plataforma',
    )
    acao = models.CharField('Ação', max_length=100, db_index=True)
    tenant_alvo = models.ForeignKey(
        Empresa,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='platform_audit_logs',
        verbose_name='Tenant alvo',
    )
    metadados = models.JSONField('Metadados', default=dict, blank=True)
    ip = models.GenericIPAddressField('IP', null=True, blank=True)
    timestamp = models.DateTimeField('Data/Hora', auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = 'Log de Auditoria da Plataforma'
        verbose_name_plural = 'Logs de Auditoria da Plataforma'
        ordering = ['-timestamp', '-id']

    def __str__(self):
        alvo = self.tenant_alvo.slug if self.tenant_alvo_id else 'global'
        return f'{self.acao} ({alvo}) @ {self.timestamp:%Y-%m-%d %H:%M:%S}'


def empresa_para_gravacao(modelo):
    """
    Empresa de um registro novo de ``modelo`` que não informou a sua.

    É a empresa do contexto. Sem empresa no contexto, com
    ``TENANT_SEM_CONTEXTO_USA_MATRIZ`` ligado, é a Empresa Matriz: ponte de
    transição para os caminhos herdados que ainda gravam fora de uma requisição
    com tenant (webhooks, Celery, comandos) e para a Diretoria sem slug.
    Com a opção desligada — ou sem Matriz cadastrada —, levanta ``TenantNaoDefinido``.
    """
    tenant = get_current_tenant()
    if tenant is None and getattr(settings, 'TENANT_SEM_CONTEXTO_USA_MATRIZ', False):
        tenant = buscar_matriz()
    if tenant is None:
        raise TenantNaoDefinido(f'{modelo.__name__} gravado sem empresa e sem tenant no contexto.')
    return tenant


class TenantManager(models.Manager):
    """
    Manager que restringe as consultas a uma única empresa.

    - Com um tenant definido (``get_current_tenant()``), só retorna as linhas dele.
    - Em escopo global (``tenants.utils.escopo_global``, dado pelo middleware à
      Diretoria Fhub), não filtra.
    - Sem nada definido (webhooks, Celery, agendador, comandos, shell, threads),
      com ``TENANT_SEM_CONTEXTO_USA_MATRIZ`` ligado, só retorna as linhas da
      Empresa Matriz — a mesma empresa em que essas rotinas gravam (ver
      ``empresa_para_gravacao``). Sem Matriz cadastrada, não retorna nada.
      Com a opção desligada, não filtra.
    """

    def get_queryset(self):
        queryset = super().get_queryset()
        tenant = get_current_tenant()
        if tenant is not None:
            return queryset.filter(empresa_id=tenant.pk)
        if em_escopo_global() or not getattr(settings, 'TENANT_SEM_CONTEXTO_USA_MATRIZ', False):
            return queryset
        # Subconsulta em vez de buscar a Matriz a cada queryset: não custa uma
        # consulta extra e mantém update()/delete() em uma única tabela.
        return queryset.filter(empresa_id__in=Empresa.objects.filter(slug=MATRIZ_SLUG).values('pk'))

    def bulk_create(self, objs, *args, **kwargs):
        # bulk_create não passa por save(): preenche aqui a empresa de quem não informou.
        objs = list(objs)
        sem_empresa = [obj for obj in objs if obj.empresa_id is None]
        if sem_empresa:
            empresa = empresa_para_gravacao(self.model)
            for obj in sem_empresa:
                obj.empresa = empresa
        return super().bulk_create(objs, *args, **kwargs)


class ReferenciaDeOutraEmpresa(ValueError):
    """Um registro de uma empresa apontou para um registro que pertence a outra."""


_SEM_VALOR = object()


class TenantAwareModel(models.Model):
    """
    Base abstrata dos modelos de negócio isolados por empresa.

    - ``objects`` filtra automaticamente pela empresa do contexto (ver ``TenantManager``).
    - ``all_objects`` é o manager original, sem filtro, para rotinas globais.
    - ``save()`` e ``objects.bulk_create()`` preenchem ``empresa`` quando ela não
      foi informada (ver ``empresa_para_gravacao``).
    - ``save()`` recusa a chave estrangeira que aponta para um registro de outra
      empresa (``ReferenciaDeOutraEmpresa``). É a última barreira: a validação que
      responde ao usuário fica nos serializers, que só enxergam a própria empresa.
      ``update()``, ``bulk_create()`` e ``bulk_update()`` não passam por ela.
    """

    empresa = models.ForeignKey(Empresa, on_delete=models.CASCADE, verbose_name='Empresa')

    objects = TenantManager()
    all_objects = models.Manager()

    class Meta:
        abstract = True

    @classmethod
    def referencias_isoladas(cls):
        """Chaves estrangeiras deste model para outros models isolados por empresa."""
        campos = cls.__dict__.get('_referencias_isoladas')
        if campos is None:
            campos = tuple(
                campo
                for campo in cls._meta.concrete_fields
                if (campo.many_to_one or campo.one_to_one)
                and campo.name != 'empresa'
                and isinstance(campo.related_model, type)
                and issubclass(campo.related_model, TenantAwareModel)
            )
            cls._referencias_isoladas = campos
        return campos

    @classmethod
    def from_db(cls, db, field_names, values):
        instancia = super().from_db(db, field_names, values)
        instancia._referencias_de_origem = instancia._referencias_atuais()
        return instancia

    def _referencias_atuais(self):
        dados = self.__dict__
        nomes = ['empresa_id', *(campo.attname for campo in self.referencias_isoladas())]
        return {nome: dados.get(nome, _SEM_VALOR) for nome in nomes}

    def _conferir_referencias(self, update_fields=None):
        """
        Confere as referências novas ou alteradas desde a leitura do banco.

        A que já veio do banco não é conferida de novo: salvar um registro sem
        mexer nas referências não custa consulta alguma.
        """
        origem = self.__dict__.get('_referencias_de_origem', {})
        mudou_de_empresa = origem.get('empresa_id', _SEM_VALOR) != self.empresa_id
        gravados = None if update_fields is None else set(update_fields)

        for campo in self.referencias_isoladas():
            valor = self.__dict__.get(campo.attname)
            if valor is None:
                continue
            if gravados is not None and not gravados & {campo.name, campo.attname}:
                continue
            if not mudou_de_empresa and origem.get(campo.attname, _SEM_VALOR) == valor:
                continue
            empresa_id = self._empresa_da_referencia(campo, valor)
            if empresa_id is not None and empresa_id != self.empresa_id:
                raise ReferenciaDeOutraEmpresa(
                    f'{type(self).__name__} da empresa {self.empresa_id} não pode apontar '
                    f'para {campo.name}={valor}, que pertence a outra empresa.'
                )

    def _empresa_da_referencia(self, campo, valor):
        if campo.is_cached(self):
            alvo = campo.get_cached_value(self)
            if alvo is not None and alvo.pk == valor and 'empresa_id' in alvo.__dict__:
                return alvo.empresa_id
        return (
            campo.related_model.all_objects.filter(pk=valor)
            .values_list('empresa_id', flat=True)
            .first()
        )

    def save(self, *args, **kwargs):
        if self.empresa_id is None:
            self.empresa = empresa_para_gravacao(type(self))
        self._conferir_referencias(kwargs.get('update_fields'))
        super().save(*args, **kwargs)
        self._referencias_de_origem = self._referencias_atuais()
