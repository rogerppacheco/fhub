"""Sincroniza status da esteira (AGENDADO/PENDENCIADA) via PAP — job noturno ou manual."""
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = 'Sincroniza pedidos AGENDADO/PENDENCIADA da esteira consultando o PAP (fluxo STATUS)'

    def add_arguments(self, parser):
        parser.add_argument(
            '--modo',
            choices=['automatico', 'manual'],
            default='automatico',
            help='automatico: só inicia se estiver na janela 22h–07h e sem job em andamento',
        )
        parser.add_argument(
            '--empresa',
            type=str,
            default='',
            help='Slug da empresa (opcional). Sem isto, processa cada empresa ativa.',
        )

    def handle(self, *args, **options):
        from crm_app.esteira_sync_status_pap_service import (
            criar_e_iniciar_execucao_manual,
            tentar_iniciar_automatico,
        )
        from tenants.utils import empresas_ativas_para_job, tenant_context

        modo = options['modo']
        empresa_slug = (options.get('empresa') or '').strip() or None
        empresas = empresas_ativas_para_job(empresa_slug=empresa_slug)
        if not empresas:
            self.stdout.write(self.style.ERROR('Nenhuma empresa ativa para processar.'))
            return

        for empresa in empresas:
            with tenant_context(empresa):
                if modo == 'automatico':
                    if tentar_iniciar_automatico():
                        self.stdout.write(
                            self.style.SUCCESS(
                                f'[{empresa.slug}] Sync esteira automático concluído/iniciado.'
                            )
                        )
                    else:
                        self.stdout.write(
                            f'[{empresa.slug}] Sync esteira automático não iniciado '
                            '(janela, conflito ou em andamento).'
                        )
                    continue

                exec_id, err = criar_e_iniciar_execucao_manual()
                if err:
                    self.stdout.write(self.style.ERROR(f'[{empresa.slug}] {err}'))
                    continue
                self.stdout.write(
                    self.style.SUCCESS(
                        f'[{empresa.slug}] Sync esteira manual iniciado (execução #{exec_id}).'
                    )
                )
