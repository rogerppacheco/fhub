"""
Apoio aos serializers de models isolados por empresa.
"""
from rest_framework import serializers


class RelacaoDaEmpresaField(serializers.PrimaryKeyRelatedField):
    """
    ``PrimaryKeyRelatedField`` cujo queryset é montado a cada validação.

    Um ``queryset=Modelo.objects.filter(...)`` escrito no corpo do serializer é
    criado na importação do módulo, sem empresa no contexto, e ficaria preso para
    sempre ao filtro daquele momento. Aqui ``consulta`` é uma função sem
    argumentos, chamada a cada validação, já com a empresa da requisição no
    contexto::

        status = RelacaoDaEmpresaField(
            consulta=lambda: StatusCRM.objects.filter(tipo='Esteira'),
        )

    Sem filtro adicional não é preciso este campo: basta passar o manager
    (``queryset=Modelo.objects``), que o DRF consulta a cada validação.
    """

    def __init__(self, *, consulta, **kwargs):
        self.consulta = consulta
        super().__init__(**kwargs)

    def get_queryset(self):
        return self.consulta()
