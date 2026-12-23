from rest_framework.pagination import PageNumberPagination


class PaginacaoOptIn(PageNumberPagination):
    """
    Mantém o retorno completo por padrão para consumidores que alimentam
    dropdowns/selects e ativa paginação DRF somente quando `?page=` ou
    `?page_size=` é informado explicitamente na query string.
    """

    page_size = 50
    page_size_query_param = 'page_size'
    max_page_size = 200

    def paginate_queryset(self, queryset, request, view=None):
        params = request.query_params
        if 'page' not in params and self.page_size_query_param not in params:
            return None
        return super().paginate_queryset(queryset, request, view=view)
