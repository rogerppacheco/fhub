"""
Exporta OSAB do BI (Dinâmica - OSAB) no portal PAP e importa na Central.

Uso:
  python manage.py importar_osab_bi_pap
  python manage.py importar_osab_bi_pap --empresa acme
  python manage.py importar_osab_bi_pap --matricula TT713110
  python manage.py importar_osab_bi_pap --headed --pular-importacao
"""
from django.core.management.base import BaseCommand, CommandError

from crm_app.services.import_osab_bi_pap_service import exportar_e_importar_osab_bi


class Command(BaseCommand):
    help = (
        "Baixa a base Exportação-OSAB do Power BI (PAP) e importa no CRM. "
        "Usa Conta de Serviço PAP com função Importação OSAB (BI Dinâmica). "
        "Percorre cada empresa ativa com tenant_context (ou --empresa)."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--matricula",
            default="",
            help="Matrícula da conta robô (senão usa a primeira IMPORT_OSAB_BI ativa da empresa).",
        )
        parser.add_argument(
            "--headed",
            action="store_true",
            help="Abre o navegador visível (debug).",
        )
        parser.add_argument(
            "--enviar-whatsapp",
            action="store_true",
            help="Permite WhatsApp na importação OSAB (padrão: silencioso).",
        )
        parser.add_argument(
            "--pular-importacao",
            action="store_true",
            help="Só exporta o arquivo, sem chamar o import OSAB.",
        )
        parser.add_argument(
            "--empresa",
            type=str,
            default="",
            help="Slug da empresa (opcional). Sem isto, processa cada empresa ativa.",
        )

    def handle(self, *args, **options):
        from tenants.utils import empresas_ativas_para_job, tenant_context

        empresa_slug = (options.get("empresa") or "").strip() or None
        empresas = empresas_ativas_para_job(empresa_slug=empresa_slug)
        if not empresas:
            raise CommandError("Nenhuma empresa ativa para processar.")

        falhas = []
        ok_count = 0
        for empresa in empresas:
            with tenant_context(empresa):
                self.stdout.write(f"[OSAB BI] empresa={empresa.slug}")
                try:
                    res = exportar_e_importar_osab_bi(
                        matricula=options.get("matricula") or "",
                        headless=not options.get("headed"),
                        enviar_whatsapp=bool(options.get("enviar_whatsapp")),
                        pular_importacao=bool(options.get("pular_importacao")),
                    )
                except ValueError as exc:
                    # Sem conta robô IMPORT_OSAB_BI nesta empresa — segue as demais.
                    self.stdout.write(self.style.WARNING(f"[{empresa.slug}] pulado: {exc}"))
                    continue

                msg = (
                    f"[{empresa.slug}] matricula={res.matricula} arquivo={res.arquivo} "
                    f"bytes={res.bytes_arquivo} log_id={res.log_id} "
                    f"status={res.log_status} detail={res.detail}"
                )
                if res.ok:
                    ok_count += 1
                    self.stdout.write(self.style.SUCCESS(msg))
                else:
                    falhas.append(empresa.slug)
                    self.stderr.write(self.style.ERROR(msg))

        if falhas and ok_count == 0:
            raise CommandError(
                f"Importação OSAB BI falhou em todas as empresas tentadas: {', '.join(falhas)}"
            )
        if falhas:
            self.stderr.write(
                self.style.WARNING(f"Falhas parciais: {', '.join(falhas)} (ok={ok_count})")
            )
