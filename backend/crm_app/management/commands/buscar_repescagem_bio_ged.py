"""Rotina: busca no GED360 (Br Pronto) o relatório de biometrias dos últimos N meses.

Uso:
  python manage.py buscar_repescagem_bio_ged
  python manage.py buscar_repescagem_bio_ged --dias 183
  python manage.py buscar_repescagem_bio_ged --empresa acme
"""
from __future__ import annotations

from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from crm_app.services import repescagem_bio_service as svc


class Command(BaseCommand):
    help = (
        'Busca no GED360 o relatório detalhado de digitalizações (Repescagem Bio). '
        'Percorre cada empresa ativa com tenant_context (ou --empresa).'
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--dias',
            type=int,
            default=svc.DIAS_ROTINA_BIO,
            help=f'Quantidade de dias para trás (padrão {svc.DIAS_ROTINA_BIO} ≈ 6 meses).',
        )
        parser.add_argument(
            '--aguardar',
            action='store_true',
            help='Espera a importação terminar (útil em testes; o scheduler não usa).',
        )
        parser.add_argument(
            '--empresa',
            type=str,
            default='',
            help='Slug da empresa (opcional). Sem isto, processa cada empresa ativa.',
        )

    def handle(self, *args, **options):
        from tenants.utils import empresas_ativas_para_job, tenant_context

        dias = max(1, min(int(options['dias'] or svc.DIAS_ROTINA_BIO), svc.MAX_DIAS_PERIODO))
        fim = timezone.localdate()
        inicio = fim - timedelta(days=dias - 1)

        empresa_slug = (options.get('empresa') or '').strip() or None
        empresas = empresas_ativas_para_job(empresa_slug=empresa_slug)
        if not empresas:
            self.stdout.write(self.style.ERROR('Nenhuma empresa ativa para processar.'))
            return

        for empresa in empresas:
            with tenant_context(empresa):
                self.stdout.write(
                    f'[{empresa.slug}] Buscando GED de {inicio:%d/%m/%Y} a '
                    f'{fim:%d/%m/%Y} ({dias} dias)…'
                )
                try:
                    importacao, criada = svc.iniciar_importacao(None, inicio, fim)
                except Exception as exc:
                    self.stdout.write(self.style.WARNING(f'[{empresa.slug}] pulado: {exc}'))
                    continue
                if not criada:
                    self.stdout.write(self.style.WARNING(
                        f'[{empresa.slug}] Já havia importação #{importacao.pk} em andamento '
                        f'({importacao.etapa or importacao.status}).'
                    ))
                    continue
                self.stdout.write(
                    self.style.SUCCESS(f'[{empresa.slug}] Importação #{importacao.pk} iniciada.')
                )
                if not options['aguardar']:
                    continue
                import time
                from crm_app.models import RepescagemBioImportacao as I
                while True:
                    time.sleep(5)
                    importacao.refresh_from_db()
                    if importacao.status != I.STATUS_EM_ANDAMENTO:
                        break
                    self.stdout.write(f'  [{empresa.slug}] … {importacao.etapa or "processando"}')
                if importacao.status == I.STATUS_CONCLUIDO:
                    self.stdout.write(
                        self.style.SUCCESS(
                            f'[{empresa.slug}] {importacao.mensagem or "Concluída."}'
                        )
                    )
                else:
                    self.stdout.write(
                        self.style.ERROR(
                            f'[{empresa.slug}] {importacao.mensagem or importacao.status}'
                        )
                    )
