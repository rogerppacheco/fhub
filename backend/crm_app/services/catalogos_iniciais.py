"""
Catálogos iniciais de uma empresa nova.

Uma empresa nasce com cópia dos catálogos de funcionamento da esteira de vendas da
Empresa Matriz — status, status de agendamento, motivos de pendência e formas de
pagamento —, porque as telas e automações procuram esses registros pelo nome
(``AGENDADO``, ``CADASTRADA``, ``INSTALADA``...). A partir daí cada empresa edita os
seus, sem afetar as demais.

Operadoras e planos não são copiados: são o portfólio comercial de cada empresa.
"""
from django.db import transaction

from crm_app.models import FormaPagamento, MotivoPendencia, StatusAgendamento, StatusCRM
from tenants.matriz import buscar_matriz

# (model, campos que identificam o registro dentro de uma empresa)
CATALOGOS_COPIADOS = (
    (StatusCRM, ('nome', 'tipo')),
    (StatusAgendamento, ('nome',)),
    (MotivoPendencia, ('nome', 'tipo_pendencia')),
    (FormaPagamento, ('nome',)),
)


def _campos_copiados(modelo):
    return [
        campo.attname
        for campo in modelo._meta.concrete_fields
        if not campo.primary_key and campo.name != 'empresa'
    ]


def _tem_campo(modelo, nome):
    return any(campo.name == nome for campo in modelo._meta.concrete_fields)


@transaction.atomic
def copiar_catalogos_da_matriz(empresa):
    """
    Copia para ``empresa`` os registros ativos dos catálogos da Matriz que ela
    ainda não tem e retorna quantos criou. Pode ser repetida: não duplica.
    """
    matriz = buscar_matriz()
    if matriz is None or matriz.pk == empresa.pk:
        return 0

    criados = 0
    for modelo, chave in CATALOGOS_COPIADOS:
        origem = modelo.all_objects.filter(empresa=matriz)
        if _tem_campo(modelo, 'ativo'):
            origem = origem.filter(ativo=True)

        existentes = set(modelo.all_objects.filter(empresa=empresa).values_list(*chave))
        novos = []
        for linha in origem.order_by('pk').values(*_campos_copiados(modelo)):
            identificacao = tuple(linha[campo] for campo in chave)
            if identificacao in existentes:
                continue
            existentes.add(identificacao)
            novos.append(modelo(empresa=empresa, **linha))

        modelo.all_objects.bulk_create(novos)
        criados += len(novos)
    return criados
