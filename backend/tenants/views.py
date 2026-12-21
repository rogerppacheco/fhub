from django.db import IntegrityError
from rest_framework import status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from billing.models import Plano

from .models import Empresa
from .permissions import SomenteDiretoria
from .plataforma import (
    SemGestorPendente,
    alterar_empresa,
    criar_empresa,
    listar_empresas,
    renovar_acesso_inicial,
)
from .plataforma_serializers import (
    AlteracaoDaEmpresaSerializer,
    EmpresaDaPlataformaSerializer,
    NovaEmpresaSerializer,
    PlanoDaPlataformaSerializer,
)
from .sessao import montar_sessao
from .signals import AcessoInicial


class SessaoView(APIView):
    """
    ``GET /api/auth/sessao/``: o usuário autenticado e as empresas em que ele opera.

    Fica sob ``/api/auth/``, rota pública para o ``TenantMiddleware`` e isenta do
    paywall: precisa responder antes de haver empresa escolhida e também a quem
    está com a assinatura bloqueada. O login continua obrigatório.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(montar_sessao(request.user, request=request))


def _empresa_da_plataforma(slug: str) -> Empresa:
    """Empresa do slug, ativa ou não, com os dados da tela da Diretoria."""
    empresa = listar_empresas().filter(slug=slug).first()
    if empresa is None:
        raise NotFound('Empresa não encontrada.')
    return empresa


def _acesso(acesso: AcessoInicial) -> dict[str, str]:
    return {'username': acesso.username, 'senha': acesso.senha}


class _DaDiretoria(APIView):
    """Base das rotas de ``/api/plataforma/``: só a Diretoria Fhub, em qualquer método."""

    permission_classes = [IsAuthenticated, SomenteDiretoria]


class EmpresasDaPlataformaView(_DaDiretoria):
    """
    ``GET /api/plataforma/empresas/``: todas as empresas, inclusive as inativas.

    ``POST``: cria a empresa. A resposta traz, uma única vez, o usuário e a senha
    temporária do gestor — a senha não fica guardada em texto em lugar nenhum.
    """

    def get(self, request: Request) -> Response:
        return Response(EmpresaDaPlataformaSerializer(listar_empresas(), many=True).data)

    def post(self, request: Request) -> Response:
        entrada = NovaEmpresaSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        try:
            empresa, acesso = criar_empresa(**entrada.validated_data, autor=request.user)
        except IntegrityError:
            # Duas criações simultâneas com o mesmo identificador: a segunda perde.
            raise ValidationError({'slug': ['Já existe uma empresa com este identificador.']}) from None
        return Response(
            {
                'empresa': EmpresaDaPlataformaSerializer(_empresa_da_plataforma(empresa.slug)).data,
                'acesso_inicial': _acesso(acesso),
            },
            status=status.HTTP_201_CREATED,
        )


class EmpresaDaPlataformaView(_DaDiretoria):
    """``GET`` e ``PATCH /api/plataforma/empresas/<slug>/``: dados e assinatura de uma empresa."""

    def get(self, request: Request, slug: str) -> Response:
        return Response(EmpresaDaPlataformaSerializer(_empresa_da_plataforma(slug)).data)

    def patch(self, request: Request, slug: str) -> Response:
        empresa = _empresa_da_plataforma(slug)
        entrada = AlteracaoDaEmpresaSerializer(empresa, data=request.data, partial=True)
        entrada.is_valid(raise_exception=True)
        alterar_empresa(empresa, entrada.validated_data, autor=request.user)
        return Response(EmpresaDaPlataformaSerializer(_empresa_da_plataforma(slug)).data)


class AcessoInicialDaEmpresaView(_DaDiretoria):
    """
    ``POST /api/plataforma/empresas/<slug>/acesso-inicial/``: nova senha temporária
    para o gestor que ainda não definiu a própria (a anterior deixa de valer).
    """

    def post(self, request: Request, slug: str) -> Response:
        empresa = _empresa_da_plataforma(slug)
        try:
            acesso = renovar_acesso_inicial(empresa, autor=request.user)
        except SemGestorPendente:
            raise ValidationError(
                {'detail': 'O gestor desta empresa já definiu a própria senha.'}
            ) from None
        return Response({'acesso_inicial': _acesso(acesso)})


class PlanosDaPlataformaView(_DaDiretoria):
    """``GET /api/plataforma/planos/``: planos de assinatura, para escolher o de uma empresa."""

    def get(self, request: Request) -> Response:
        return Response(PlanoDaPlataformaSerializer(Plano.objects.all(), many=True).data)
