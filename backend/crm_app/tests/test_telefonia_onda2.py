"""
Testes unitários da Onda 2 — Commit 1 (Telefonia, Fallback Sonax, Escopo Operadora, Sem Slot):
- BUG-02: flag AUDITORIA_FALLBACK_SYNC_ENABLED (default False, sem WARNING),
          exclusão de provider_call_id 'sem_id_%', TTL (AUDITORIA_FALLBACK_MAX_AGE_HOURS),
          404 definitivo como estado terminal, command limpar_ligacoes_auditoria_travadas --dry-run.
- BUG-17: filtrar_vendas_por_operadora em histórico/listagem/sync/Sem Slot, busca por CPF com pontuação,
          ordenação -criado_em no histórico, fuso BRT no Excel Sem Slot.
- BUG-18: não reverter status='ARQUIVADA' nem sobrescrever finalizado_em; excluir r2.dev/cloudflarestorage/fhub/emp_
          em queryset_ligacoes_pendentes_r2; preservar link anterior quando upload R2 falha.
"""
from datetime import date, datetime, timedelta, timezone as dt_timezone
from io import BytesIO
from unittest.mock import MagicMock, patch

import openpyxl
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIRequestFactory, force_authenticate

from crm_app.auditoria_ligacoes_api import (
    AuditoriaLigacaoHistoricoView,
    AuditoriaLigacaoListView,
    AuditoriaLigacaoSincronizarView,
)
from crm_app.auditoria_sem_slot_api import AuditoriaSemSlotRelatorioView
from crm_app.models import (
    AuditoriaLigacao,
    AuditoriaSemSlotGC,
    Cliente,
    FormaPagamento,
    Operadora,
    Plano,
    Venda,
)
from crm_app.services.auditoria_gravacao_sync_service import (
    link_gravacao_ja_no_r2,
    queryset_ligacoes_pendentes_r2,
    sincronizar_gravacao_ligacao_r2,
)
from crm_app.tasks import processar_fallback_auditoria_ligacoes_sonax
from tenants.models import Empresa
from tenants.utils import tenant_context

User = get_user_model()


class TestTelefoniaOnda2(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.empresa = Empresa.objects.create(nome="Tenant Tel", slug="tenant-tel", ativo=True)
        self.grp_aud = Group.objects.get_or_create(name="Auditoria")[0]

        with tenant_context(self.empresa):
            self.op_nio = Operadora.objects.create(empresa=self.empresa, nome="NIO")
            self.op_outra = Operadora.objects.create(empresa=self.empresa, nome="OUTRA_OP")
            self.plano_nio = Plano.objects.create(
                empresa=self.empresa, operadora=self.op_nio, nome="NIO 500", valor=100
            )
            self.plano_outra = Plano.objects.create(
                empresa=self.empresa, operadora=self.op_outra, nome="OUTRA 300", valor=80
            )
            self.fp = FormaPagamento.objects.create(empresa=self.empresa, nome="BOLETO")
            self.cli = Cliente.objects.create(
                empresa=self.empresa,
                nome_razao_social="CLIENTE TELEFONIA",
                cpf_cnpj="12345678901",
            )
            self.auditor_nio = User.objects.create_user(
                username="aud_nio", email="aud_nio@test.local", password="x", empresa=self.empresa
            )
            self.auditor_nio.groups.add(self.grp_aud)
            self.auditor_nio.operadoras_permitidas.add(self.op_nio)

            self.venda_nio = Venda.objects.create(
                empresa=self.empresa,
                cliente=self.cli,
                plano=self.plano_nio,
                forma_pagamento=self.fp,
                ordem_servico="12345678",
            )
            self.venda_outra = Venda.objects.create(
                empresa=self.empresa,
                cliente=self.cli,
                plano=self.plano_outra,
                forma_pagamento=self.fp,
                ordem_servico="87654321",
            )

    @override_settings(AUDITORIA_FALLBACK_SYNC_ENABLED=False)
    def test_bug02_fallback_pausado_por_flag_nao_emite_warning(self):
        with self.assertNoLogs("crm_app.tasks", level="WARNING"):
            res = processar_fallback_auditoria_ligacoes_sonax(limite=5, grace_seconds=0)
        self.assertTrue(res.get("desabilitado"))
        self.assertEqual(res.get("verificadas"), 0)

    @override_settings(AUDITORIA_FALLBACK_SYNC_ENABLED=True, AUDITORIA_FALLBACK_MAX_AGE_HOURS=24)
    def test_bug02_fallback_exclui_sem_id_aplica_ttl_e_marca_404_terminal(self):
        now = timezone.now()
        with tenant_context(self.empresa):
            lig_sem_id = AuditoriaLigacao.objects.create(
                empresa=self.empresa,
                venda=self.venda_nio,
                provedor="SONAX",
                status="INICIADA",
                provider_call_id="sem_id_999",
            )
            lig_expirada = AuditoriaLigacao.objects.create(
                empresa=self.empresa,
                venda=self.venda_nio,
                provedor="SONAX",
                status="INICIADA",
                provider_call_id="100001",
            )
            AuditoriaLigacao.objects.filter(pk=lig_expirada.pk).update(
                criado_em=now - timedelta(hours=30)
            )
            lig_404 = AuditoriaLigacao.objects.create(
                empresa=self.empresa,
                venda=self.venda_nio,
                provedor="SONAX",
                status="INICIADA",
                provider_call_id="100002",
            )
            AuditoriaLigacao.objects.filter(pk=lig_404.pk).update(
                criado_em=now - timedelta(minutes=10)
            )

            mock_svc = MagicMock()
            mock_svc.is_recording_download_configured = True
            mock_svc.fetch_call_status.side_effect = RuntimeError("HTTP 404 Not Found")

            with patch("crm_app.sonax_voice_service.SonaxVoiceService", return_value=mock_svc):
                res = processar_fallback_auditoria_ligacoes_sonax(limite=15, grace_seconds=0)

        self.assertEqual(res["expiradas"], 1)
        lig_sem_id.refresh_from_db()
        lig_expirada.refresh_from_db()
        lig_404.refresh_from_db()
        self.assertEqual(lig_sem_id.status, "INICIADA")  # ignorada pelo fallback
        self.assertEqual(lig_expirada.status, "ERRO")
        self.assertEqual(lig_expirada.status_chamada_provedor, "EXPIRADA_FALLBACK")
        self.assertEqual(lig_404.status, "ERRO")
        self.assertEqual(lig_404.status_chamada_provedor, "NAO_ENCONTRADA_404")

    def test_bug02_command_limpar_ligacoes_dry_run_nao_altera_banco(self):
        with tenant_context(self.empresa):
            lig = AuditoriaLigacao.objects.create(
                empresa=self.empresa,
                venda=self.venda_nio,
                provedor="SONAX",
                status="INICIADA",
                provider_call_id="sem_id_dry",
            )
        call_command("limpar_ligacoes_auditoria_travadas", "--dry-run", "--empresa-id", str(self.empresa.id))
        lig.refresh_from_db()
        self.assertEqual(lig.status, "INICIADA")

    def test_bug17_historico_filtra_operadora_normaliza_cpf_e_ordena_desc(self):
        now = timezone.now()
        with tenant_context(self.empresa):
            l1 = AuditoriaLigacao.objects.create(
                empresa=self.empresa, venda=self.venda_nio, provedor="SONAX", provider_call_id="111"
            )
            l2 = AuditoriaLigacao.objects.create(
                empresa=self.empresa, venda=self.venda_nio, provedor="SONAX", provider_call_id="222"
            )
            l_outra = AuditoriaLigacao.objects.create(
                empresa=self.empresa, venda=self.venda_outra, provedor="SONAX", provider_call_id="333"
            )
            AuditoriaLigacao.objects.filter(pk=l1.pk).update(criado_em=now - timedelta(hours=2))
            AuditoriaLigacao.objects.filter(pk=l2.pk).update(criado_em=now - timedelta(hours=1))

            req = self.factory.get("/api/crm/auditoria/ligacoes/historico/?q=123.456.789-01")
            req.empresa = self.empresa
            force_authenticate(req, user=self.auditor_nio)
            resp = AuditoriaLigacaoHistoricoView.as_view()(req)

        self.assertEqual(resp.status_code, 200)
        ids = [item["id"] for item in resp.data["results"]]
        self.assertEqual(ids, [l2.id, l1.id])  # mais recente primeiro, sem l_outra
        self.assertNotIn(l_outra.id, ids)

    def test_bug17_list_view_filtra_por_operadora(self):
        with tenant_context(self.empresa):
            AuditoriaLigacao.objects.create(
                empresa=self.empresa, venda=self.venda_outra, provedor="SONAX", provider_call_id="444"
            )
            req = self.factory.get(f"/api/crm/auditoria/ligacoes/venda/{self.venda_outra.id}/")
            req.empresa = self.empresa
            force_authenticate(req, user=self.auditor_nio)
            resp = AuditoriaLigacaoListView.as_view()(req, venda_id=self.venda_outra.id)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["results"], [])

    @override_settings(TIME_ZONE="America/Sao_Paulo", USE_TZ=True)
    def test_bug17_sem_slot_excel_filtra_operadora_e_converte_brt(self):
        # 2026-12-25 15:30 UTC == 12:30 BRT
        dt_utc = datetime(2026, 12, 25, 15, 30, 0, tzinfo=dt_timezone.utc)
        with tenant_context(self.empresa):
            r_nio = AuditoriaSemSlotGC.objects.create(
                empresa=self.empresa,
                venda=self.venda_nio,
                usuario=self.auditor_nio,
                ordem_servico="12345678",
                uf="SP",
                data_desejada_cliente=date(2026, 12, 26),
            )
            r_outra = AuditoriaSemSlotGC.objects.create(
                empresa=self.empresa,
                venda=self.venda_outra,
                usuario=self.auditor_nio,
                ordem_servico="87654321",
                uf="SP",
                data_desejada_cliente=date(2026, 12, 26),
            )
            AuditoriaSemSlotGC.objects.filter(pk__in=[r_nio.pk, r_outra.pk]).update(criado_em=dt_utc)

            req = self.factory.get("/api/crm/auditoria/sem-slot/exportar/?data=2026-12-25")
            req.empresa = self.empresa
            force_authenticate(req, user=self.auditor_nio)
            resp = AuditoriaSemSlotRelatorioView.as_view()(req)

        self.assertEqual(resp.status_code, 200)
        wb = openpyxl.load_workbook(BytesIO(resp.content))
        ws = wb.active
        linhas = list(ws.iter_rows(min_row=2, values_only=True))
        self.assertEqual(len(linhas), 1)
        self.assertEqual(linhas[0][0], "25/12/2026 12:30")  # BRT, não 15:30 UTC
        self.assertEqual(linhas[0][1], "12345678")

    def test_bug18_sync_nao_reverte_arquivada_nem_sobrescreve_finalizado_em(self):
        dt_orig = timezone.now() - timedelta(hours=3)
        with tenant_context(self.empresa):
            lig = AuditoriaLigacao.objects.create(
                empresa=self.empresa,
                venda=self.venda_nio,
                provedor="SONAX",
                status="ARQUIVADA",
                provider_call_id="555000",
                finalizado_em=dt_orig,
                link_gravacao_onedrive="https://pub-abc.r2.dev/grav.mp3",
            )
            mock_svc = MagicMock()
            mock_svc.is_recording_download_configured = True
            mock_svc.fetch_call_status.return_value = {
                "status_chamada": "ATENDIDA",
                "status_atendimento": "S",
                "duracao_segundos": 45,
            }
            req = self.factory.post(f"/api/crm/auditoria/ligacoes/{lig.id}/sincronizar/", {})
            req.empresa = self.empresa
            force_authenticate(req, user=self.auditor_nio)
            with patch("crm_app.auditoria_ligacoes_api.SonaxVoiceService", return_value=mock_svc):
                resp = AuditoriaLigacaoSincronizarView.as_view()(req, ligacao_id=lig.id)

        self.assertEqual(resp.status_code, 200)
        lig.refresh_from_db()
        self.assertEqual(lig.status, "ARQUIVADA")
        self.assertEqual(lig.finalizado_em, dt_orig)

    def test_bug18_pendentes_r2_exclui_cloudflare_e_preserva_link_quando_upload_falha(self):
        self.assertTrue(link_gravacao_ja_no_r2("https://x.r2.dev/a.mp3"))
        self.assertTrue(link_gravacao_ja_no_r2("https://acc.r2.cloudflarestorage.com/b/a.mp3"))
        self.assertTrue(link_gravacao_ja_no_r2("fhub/emp_1/auditoria_ligacoes/venda_1/abc.mp3"))

        with tenant_context(self.empresa):
            l_cf = AuditoriaLigacao.objects.create(
                empresa=self.empresa,
                venda=self.venda_nio,
                provedor="SONAX",
                provider_call_id="701",
                link_gravacao_onedrive="https://acc.r2.cloudflarestorage.com/bucket/a.mp3",
            )
            l_od = AuditoriaLigacao.objects.create(
                empresa=self.empresa,
                venda=self.venda_nio,
                provedor="SONAX",
                provider_call_id="702",
                link_gravacao_onedrive="https://empresa.sharepoint.com/gravacao.mp3",
            )
            pendentes_ids = list(queryset_ligacoes_pendentes_r2().values_list("id", flat=True))
            self.assertNotIn(l_cf.id, pendentes_ids)
            self.assertIn(l_od.id, pendentes_ids)

            with patch(
                "crm_app.auditoria_ligacoes_api._try_sonax_download_and_archive",
                side_effect=RuntimeError("Falha R2"),
            ):
                st, _ = sincronizar_gravacao_ligacao_r2(l_od)
            l_od.refresh_from_db()
            self.assertEqual(st, "erro")
            self.assertEqual(l_od.link_gravacao_onedrive, "https://empresa.sharepoint.com/gravacao.mp3")
