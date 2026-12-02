"""
Entrada e saída da API de gestão da plataforma (``/api/plataforma/``).
"""
import re
from typing import Any

from rest_framework import serializers

from billing.models import Assinatura, Plano

from .matriz import MATRIZ_SLUG
from .models import Empresa
from .plataforma import CAMPOS_DA_ASSINATURA, CAMPOS_DA_EMPRESA, CnpjInvalido, normalizar_cnpj

# Minúsculas, dígitos e hifens entre eles: o identificador vai para a URL (/t/<slug>/)
# e para o usuário do gestor (gestor.<slug>).
_SLUG_RE = re.compile(r'^[a-z0-9]+(?:-[a-z0-9]+)*$')
SLUG_MIN = 2
SLUG_MAX = Empresa._meta.get_field('slug').max_length


def _validar_nome(nome: str, atual: Empresa | None = None) -> str:
    nome = ' '.join(nome.split())
    repetidas = Empresa.objects.filter(nome__iexact=nome)
    if atual is not None:
        repetidas = repetidas.exclude(pk=atual.pk)
    if repetidas.exists():
        raise serializers.ValidationError('Já existe uma empresa com este nome.')
    return nome


def _validar_cnpj(cnpj: str, atual: Empresa | None = None) -> str:
    try:
        cnpj = normalizar_cnpj(cnpj)
    except CnpjInvalido:
        raise serializers.ValidationError('Informe um CNPJ válido, com os 14 caracteres.') from None
    if cnpj:
        repetidas = Empresa.objects.filter(cnpj=cnpj)
        if atual is not None:
            repetidas = repetidas.exclude(pk=atual.pk)
        if repetidas.exists():
            raise serializers.ValidationError('Já existe uma empresa com este CNPJ.')
    return cnpj


class PlanoDaPlataformaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Plano
        fields = ('id', 'nome', 'preco_mensal', 'max_usuarios', 'ativo')


class EmpresaDaPlataformaSerializer(serializers.ModelSerializer):
    """Empresa como a Diretoria a vê. Espera o queryset de ``plataforma.listar_empresas``."""

    matriz = serializers.SerializerMethodField()
    assinatura = serializers.SerializerMethodField()
    usuarios_ativos = serializers.IntegerField(read_only=True)
    # Usuário do gestor que ainda entra com senha temporária; ``None`` se não há.
    gestor_pendente = serializers.CharField(read_only=True, allow_null=True)

    class Meta:
        model = Empresa
        fields = (
            'id', 'slug', 'nome', 'cnpj', 'ativo', 'matriz', 'criado_em',
            'usuarios_ativos', 'gestor_pendente', 'assinatura',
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
        }


class NovaEmpresaSerializer(serializers.Serializer):
    nome = serializers.CharField(max_length=150)
    slug = serializers.CharField(min_length=SLUG_MIN, max_length=SLUG_MAX)
    cnpj = serializers.CharField(required=False, allow_blank=True, max_length=30)
    assinatura_status = serializers.ChoiceField(choices=Assinatura.Status.choices, required=False)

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


class AlteracaoDaEmpresaSerializer(serializers.Serializer):
    """
    Alteração parcial de uma empresa e da assinatura dela. O identificador (slug)
    não muda: está nos endereços que os usuários guardam e no usuário do gestor.

    ``instance`` é a empresa alterada; só os campos enviados são validados e devolvidos.
    """

    nome = serializers.CharField(max_length=150, required=False)
    cnpj = serializers.CharField(required=False, allow_blank=True, max_length=30)
    ativo = serializers.BooleanField(required=False)
    assinatura_status = serializers.ChoiceField(choices=Assinatura.Status.choices, required=False)
    # Manager (sem .all()): o AST das guardas de isolamento trata ``Plano`` como o
    # model do CRM, e ``.all()`` no corpo da classe seria sinalizado em falso.
    assinatura_plano = serializers.PrimaryKeyRelatedField(queryset=Plano.objects, required=False)
    assinatura_vencimento = serializers.DateField(required=False)

    def validate_nome(self, nome: str) -> str:
        return _validar_nome(nome, self.instance)

    def validate_cnpj(self, cnpj: str) -> str:
        return _validar_cnpj(cnpj, self.instance)

    def validate_ativo(self, ativo: bool) -> bool:
        if not ativo and self.instance.slug == MATRIZ_SLUG:
            raise serializers.ValidationError('A Empresa Matriz não pode ser inativada.')
        return ativo

    def validate_assinatura_status(self, status: str) -> str:
        if self.instance.slug == MATRIZ_SLUG and Assinatura.status_bloqueia(status):
            raise serializers.ValidationError(
                'A assinatura da Empresa Matriz não pode ficar em um status que bloqueia o acesso.'
            )
        return status

    def validate_assinatura_plano(self, plano: Plano) -> Plano:
        atual = getattr(self.instance, 'assinatura', None)
        if not plano.ativo and (atual is None or atual.plano_id != plano.pk):
            raise serializers.ValidationError('Este plano está inativo.')
        return plano

    def validate(self, dados: dict[str, Any]) -> dict[str, Any]:
        if 'slug' in self.initial_data:
            raise serializers.ValidationError({'slug': 'O identificador da empresa não pode ser alterado.'})
        if not any(campo in dados for campo in (*CAMPOS_DA_EMPRESA, *CAMPOS_DA_ASSINATURA)):
            raise serializers.ValidationError('Informe ao menos um campo para alterar.')
        return dados
