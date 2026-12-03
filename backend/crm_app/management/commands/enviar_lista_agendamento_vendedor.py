from django.core.management.base import BaseCommand

from crm_app.esteira_lista_agendamento_vendedor_service import (
    SLOT_MANHA,
    SLOT_TARDE,
    processar_disparo_lista_agendamento,
)


class Command(BaseCommand):
    help = (
        'Dispara a lista diária de agendamentos aos vendedores (imagem + botões). '
        'Uso: manage.py enviar_lista_agendamento_vendedor --periodo MANHA|TARDE [--empresa slug]'
    )

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            '--periodo',
            choices=[SLOT_MANHA, SLOT_TARDE, 'manha', 'tarde'],
            required=True,
            help='Turno a enviar (MANHA ou TARDE).',
        )
        parser.add_argument(
            '--empresa',
            type=str,
            default='',
            help='Slug da empresa (opcional). Sem isto, processa cada empresa ativa.',
        )

    def handle(self, *args, **options) -> None:
        from tenants.utils import empresas_ativas_para_job, tenant_context

        periodo = str(options['periodo']).upper()
        if periodo == 'MANHA':
            periodo = SLOT_MANHA
        elif periodo == 'TARDE':
            periodo = SLOT_TARDE

        empresa_slug = (options.get('empresa') or '').strip() or None
        if empresa_slug:
            empresas = empresas_ativas_para_job(empresa_slug=empresa_slug)
            if not empresas:
                self.stdout.write(self.style.ERROR('Nenhuma empresa ativa para processar.'))
                return
            for empresa in empresas:
                with tenant_context(empresa):
                    resultado = processar_disparo_lista_agendamento(periodo)
                    self.stdout.write(
                        self.style.SUCCESS(f'[{empresa.slug}] {resultado}')
                    )
            return

        resultado = processar_disparo_lista_agendamento(periodo)
        self.stdout.write(self.style.SUCCESS(str(resultado)))
