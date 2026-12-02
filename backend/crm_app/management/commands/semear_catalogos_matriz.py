from django.core.management.base import BaseCommand, CommandError, CommandParser

from crm_app.services.catalogos_padrao import MatrizInexistente, semear_catalogos_da_matriz


class Command(BaseCommand):
    help = (
        'Cria na Empresa Matriz os catálogos padrão que faltam (status, formas de '
        'pagamento e motivos de pendência). Sem --aplicar, só mostra o que faria.'
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument('--aplicar', action='store_true', help='Grava no banco.')

    def handle(self, *args, **opcoes) -> None:
        aplicar: bool = opcoes['aplicar']
        try:
            itens = semear_catalogos_da_matriz(aplicar=aplicar)
        except MatrizInexistente as erro:
            raise CommandError(str(erro)) from erro

        verbo = 'CRIADO' if aplicar else 'CRIARIA'
        for item in itens:
            marca = 'JA_EXISTE' if item.ja_existia else verbo
            self.stdout.write(f'{marca}|{item.catalogo}|{item.descricao}')

        novos = sum(1 for item in itens if not item.ja_existia)
        self.stdout.write(f'RESUMO|{verbo}={novos}|JA_EXISTE={len(itens) - novos}')
        if not aplicar and novos:
            self.stdout.write('Nada foi gravado. Repita com --aplicar para gravar.')
