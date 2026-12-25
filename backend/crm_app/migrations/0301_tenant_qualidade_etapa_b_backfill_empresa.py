"""
Qualidade / WhatsApp — etapa B (dados): backfill seguro de empresa_id.

- HistoricoEnvioQualidade: deriva empresa_id de contrato.empresa_id e, como
  segundo nível, de fatura.contrato.empresa_id. Falha explicitamente se sobrar
  qualquer registro órfão sem empresa_id (ZERO fallback silencioso para Matriz).
- WhatsAppIntegracaoConfig: preserva a configuração atual vinculando à empresa
  Matriz (quando existir 1 única empresa ou Matriz identificável). Falha se
  houver ambiguidade (>1 config sem empresa ou >1 empresa sem Matriz).
"""

from django.db import migrations

from tenants.matriz import MATRIZ_SLUG


def backfill_empresas(apps, schema_editor):
    banco = schema_editor.connection.alias
    HistoricoEnvioQualidade = apps.get_model("crm_app", "HistoricoEnvioQualidade")
    WhatsAppIntegracaoConfig = apps.get_model("crm_app", "WhatsAppIntegracaoConfig")
    ContratoM10 = apps.get_model("crm_app", "ContratoM10")
    FaturaM10 = apps.get_model("crm_app", "FaturaM10")
    Empresa = apps.get_model("tenants", "Empresa")

    # 1) HistoricoEnvioQualidade -> deriva do contrato e/ou fatura.contrato
    pendentes_hist = HistoricoEnvioQualidade.objects.using(banco).filter(
        empresa_id__isnull=True
    )
    if pendentes_hist.exists():
        contrato_ids = list(
            pendentes_hist.exclude(contrato_id__isnull=True)
            .values_list("contrato_id", flat=True)
            .distinct()
        )
        if contrato_ids:
            mapa_contrato_emp = dict(
                ContratoM10.objects.using(banco)
                .filter(id__in=contrato_ids)
                .values_list("id", "empresa_id")
            )
            emp_para_contratos: dict[int, list[int]] = {}
            for cid, emp_id in mapa_contrato_emp.items():
                if emp_id is not None:
                    emp_para_contratos.setdefault(emp_id, []).append(cid)
            for emp_id, cids in emp_para_contratos.items():
                HistoricoEnvioQualidade.objects.using(banco).filter(
                    empresa_id__isnull=True,
                    contrato_id__in=cids,
                ).update(empresa_id=emp_id)

        # Segundo nível: se ainda houver registro com fatura_id preenchida
        fatura_ids = list(
            HistoricoEnvioQualidade.objects.using(banco)
            .filter(empresa_id__isnull=True, fatura_id__isnull=False)
            .values_list("fatura_id", flat=True)
            .distinct()
        )
        if fatura_ids:
            mapa_fatura_emp = dict(
                FaturaM10.objects.using(banco)
                .filter(id__in=fatura_ids)
                .values_list("id", "contrato__empresa_id")
            )
            emp_para_faturas: dict[int, list[int]] = {}
            for fid, emp_id in mapa_fatura_emp.items():
                if emp_id is not None:
                    emp_para_faturas.setdefault(emp_id, []).append(fid)
            for emp_id, fids in emp_para_faturas.items():
                HistoricoEnvioQualidade.objects.using(banco).filter(
                    empresa_id__isnull=True,
                    fatura_id__in=fids,
                ).update(empresa_id=emp_id)

        orfaos = (
            HistoricoEnvioQualidade.objects.using(banco)
            .filter(empresa_id__isnull=True)
            .count()
        )
        if orfaos > 0:
            raise RuntimeError(
                f"Backfill abortado: {orfaos} registro(s) órfão(s) em "
                "HistoricoEnvioQualidade sem empresa_id derivável de contrato/fatura."
            )

    # 2) WhatsAppIntegracaoConfig -> preserva config atual vinculando à Matriz
    pendentes_cfg = list(
        WhatsAppIntegracaoConfig.objects.using(banco)
        .filter(empresa_id__isnull=True)
        .order_by("pk")
    )
    if pendentes_cfg:
        if len(pendentes_cfg) > 1:
            raise RuntimeError(
                f"Backfill abortado: encontrados {len(pendentes_cfg)} registros "
                "de WhatsAppIntegracaoConfig sem empresa_id (esperado no máximo 1)."
            )
        empresas = list(Empresa.objects.using(banco).order_by("id"))
        if len(empresas) == 1:
            alvo = empresas[0]
        else:
            alvo = Empresa.objects.using(banco).filter(slug=MATRIZ_SLUG).first()
            if alvo is None:
                raise RuntimeError(
                    "Backfill abortado: WhatsAppIntegracaoConfig sem empresa_id e "
                    "não foi possível identificar univocamente a Empresa Matriz."
                )
        cfg = pendentes_cfg[0]
        if (
            WhatsAppIntegracaoConfig.objects.using(banco)
            .filter(empresa_id=alvo.id)
            .exclude(pk=cfg.pk)
            .exists()
        ):
            raise RuntimeError(
                f"Backfill abortado: já existe WhatsAppIntegracaoConfig para empresa_id={alvo.id}."
            )
        WhatsAppIntegracaoConfig.objects.using(banco).filter(pk=cfg.pk).update(
            empresa_id=alvo.id
        )


class Migration(migrations.Migration):

    dependencies = [
        ("crm_app", "0300_tenant_qualidade_etapa_a_empresa_opcional"),
    ]

    operations = [
        migrations.RunPython(backfill_empresas, migrations.RunPython.noop),
    ]
