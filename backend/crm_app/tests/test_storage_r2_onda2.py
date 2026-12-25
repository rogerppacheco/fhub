"""
Testes unitários da Onda 2 — Commit 2 (Storage R2 isolado fhub/emp_id, PDFs no R2 e leitura assinada):
- BUG-08 / BUG-20: chave opaca fhub/emp_<id>/auditoria_ligacoes/venda_<id>/<uuid>.<ext> (zero CPF/nome),
                   leitura assinada / proxy Range validando empresa_id, isolamento entre 2 empresas,
                   compatibilidade com URLs r2.dev legadas.
- BUG-10: QualidadeFaturaUploadPdfView valida .pdf, Content-Type, magic bytes %PDF-, teto 15 MB,
          salva em fhub/emp_<id>/faturas/fat_<id>/<uuid>.pdf no R2; QualidadeFaturaPdfView serve
          via presigned URL / stream e retorna 404 limpo para arquivo_pdf antigo ausente em disco.
"""
from datetime import date
from io import BytesIO
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework.test import APIRequestFactory, force_authenticate

from crm_app.auditoria_ligacoes_api import (
    AuditoriaLigacaoGravacaoView,
    _upload_bytes_to_r2,
)
from crm_app.cloudflare_r2_service import (
    build_fhub_auditoria_recording_key,
    build_fhub_fatura_pdf_key,
)
from crm_app.models import (
    AuditoriaLigacao,
    Cliente,
    ContratoM10,
    FaturaM10,
    FormaPagamento,
    Operadora,
    Plano,
    SafraM10,
    Venda,
)
from crm_app.qualidade_api import QualidadeFaturaPdfView, QualidadeFaturaUploadPdfView
from tenants.models import Empresa
from tenants.utils import tenant_context

User = get_user_model()


class TestStorageR2Onda2(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.emp_a = Empresa.objects.create(nome="Tenant R2 A", slug="tenant-r2-a", ativo=True)
        self.emp_b = Empresa.objects.create(nome="Tenant R2 B", slug="tenant-r2-b", ativo=True)
        self.grp_aud = Group.objects.get_or_create(name="Auditoria")[0]
        self.grp_qual = Group.objects.get_or_create(name="Qualidade")[0]

        self.user_a = User.objects.create_user(
            username="r2_user_a", email="r2a@test.local", password="x", empresa=self.emp_a
        )
        self.user_a.groups.add(self.grp_aud, self.grp_qual)

        self.user_b = User.objects.create_user(
            username="r2_user_b", email="r2b@test.local", password="x", empresa=self.emp_b
        )
        self.user_b.groups.add(self.grp_aud, self.grp_qual)

        with tenant_context(self.emp_a):
            op = Operadora.objects.create(empresa=self.emp_a, nome="NIO")
            plano = Plano.objects.create(empresa=self.emp_a, operadora=op, nome="500M", valor=99)
            fp = FormaPagamento.objects.create(empresa=self.emp_a, nome="BOLETO")
            cli = Cliente.objects.create(
                empresa=self.emp_a, nome_razao_social="MARIA SIGILOSA", cpf_cnpj="98765432100"
            )
            self.venda_a = Venda.objects.create(
                empresa=self.emp_a, cliente=cli, plano=plano, forma_pagamento=fp, ordem_servico="11223344"
            )
            safra = SafraM10.objects.create(
                empresa=self.emp_a, mes_referencia=date(2026, 12, 1), total_instalados=1
            )
            self.contrato_a = ContratoM10.objects.create(
                empresa=self.emp_a,
                safra=safra,
                venda=self.venda_a,
                numero_contrato="CTR-R2-A",
                cliente_nome="MARIA SIGILOSA",
                cpf_cliente="98765432100",
                data_instalacao=date(2026, 12, 1),
                plano_original="500M",
                valor_plano=99,
            )
            self.fatura_a = FaturaM10.objects.filter(contrato=self.contrato_a).first() or FaturaM10.objects.create(
                empresa=self.emp_a,
                contrato=self.contrato_a,
                numero_fatura=1,
                valor=99,
                data_vencimento=date(2026, 12, 20),
            )

    def test_bug08_chave_opaca_sem_cpf_ou_nome_e_upload_isolado(self):
        key_rec = build_fhub_auditoria_recording_key(self.emp_a.id, self.venda_a.id, ".mp3")
        self.assertTrue(key_rec.startswith(f"fhub/emp_{self.emp_a.id}/auditoria_ligacoes/venda_{self.venda_a.id}/"))
        self.assertNotIn("MARIA", key_rec.upper())
        self.assertNotIn("98765432100", key_rec)

        key_pdf = build_fhub_fatura_pdf_key(self.emp_a.id, self.fatura_a.id)
        self.assertTrue(key_pdf.startswith(f"fhub/emp_{self.emp_a.id}/faturas/fat_{self.fatura_a.id}/"))
        self.assertTrue(key_pdf.endswith(".pdf"))

        with tenant_context(self.emp_a):
            lig = AuditoriaLigacao.objects.create(
                empresa=self.emp_a, venda=self.venda_a, provedor="SONAX", provider_call_id="9001"
            )
            mock_r2 = MagicMock()
            mock_r2.upload_private_key.side_effect = lambda file_obj, object_key, **kw: object_key
            with patch("crm_app.auditoria_ligacoes_api.CloudflareR2Storage", return_value=mock_r2):
                _upload_bytes_to_r2(lig, b"ID3-audio-bytes", ".mp3")

        lig.refresh_from_db()
        self.assertEqual(lig.status, "ARQUIVADA")
        self.assertTrue(lig.link_gravacao_onedrive.startswith(f"fhub/emp_{self.emp_a.id}/auditoria_ligacoes/"))
        self.assertNotIn("MARIA", lig.link_gravacao_onedrive.upper())
        self.assertNotIn("98765432100", lig.link_gravacao_onedrive)

    def test_bug08_leitura_assinada_isolada_por_tenant_e_legado_r2_dev_preservado(self):
        with tenant_context(self.emp_a):
            lig_nova = AuditoriaLigacao.objects.create(
                empresa=self.emp_a,
                venda=self.venda_a,
                provedor="SONAX",
                status="ARQUIVADA",
                provider_call_id="9002",
                link_gravacao_onedrive=f"fhub/emp_{self.emp_a.id}/auditoria_ligacoes/venda_{self.venda_a.id}/abc.mp3",
            )
            lig_legada = AuditoriaLigacao.objects.create(
                empresa=self.emp_a,
                venda=self.venda_a,
                provedor="SONAX",
                status="ARQUIVADA",
                provider_call_id="9003",
                link_gravacao_onedrive="https://pub-legacy.r2.dev/Auditoria_Ligacoes/old.mp3",
            )

        # Tenant A obtém URL assinada (302) para gravação nova
        mock_r2 = MagicMock()
        mock_r2.generate_presigned_url.return_value = "https://signed.r2.cloudflarestorage.com/obj?X-Amz-Signature=ok"
        with tenant_context(self.emp_a):
            req_a = self.factory.get(f"/api/crm/auditoria/ligacoes/{lig_nova.id}/gravacao/")
            req_a.empresa = self.emp_a
            force_authenticate(req_a, user=self.user_a)
            with patch("crm_app.cloudflare_r2_service.CloudflareR2Storage", return_value=mock_r2):
                resp_a = AuditoriaLigacaoGravacaoView.as_view()(req_a, ligacao_id=lig_nova.id)
        self.assertEqual(resp_a.status_code, 302)
        self.assertIn("X-Amz-Signature=ok", resp_a["Location"])

        # Tenant B NÃO enxerga gravação do Tenant A (404 por isolamento de tenant)
        with tenant_context(self.emp_b):
            req_b = self.factory.get(f"/api/crm/auditoria/ligacoes/{lig_nova.id}/gravacao/")
            req_b.empresa = self.emp_b
            force_authenticate(req_b, user=self.user_b)
            resp_b = AuditoriaLigacaoGravacaoView.as_view()(req_b, ligacao_id=lig_nova.id)
        self.assertEqual(resp_b.status_code, 404)

        # Leitura compatível de URL r2.dev legada preservada
        with tenant_context(self.emp_a):
            req_leg = self.factory.get(f"/api/crm/auditoria/ligacoes/{lig_legada.id}/gravacao/")
            req_leg.empresa = self.emp_a
            force_authenticate(req_leg, user=self.user_a)
            resp_leg = AuditoriaLigacaoGravacaoView.as_view()(req_leg, ligacao_id=lig_legada.id)
        self.assertEqual(resp_leg.status_code, 302)
        self.assertEqual(resp_leg["Location"], "https://pub-legacy.r2.dev/Auditoria_Ligacoes/old.mp3")

    def test_bug10_upload_pdf_valida_extensao_magic_tamanho_e_grava_r2(self):
        view_up = QualidadeFaturaUploadPdfView.as_view()

        with tenant_context(self.emp_a):
            # 1) Extensão não-PDF rejeitada
            arq_txt = SimpleUploadedFile("virus.exe", b"%PDF-1.4 fake", content_type="application/octet-stream")
            req1 = self.factory.post(f"/api/qualidade/faturas/{self.fatura_a.id}/upload-pdf/", {"file": arq_txt}, format="multipart")
            req1.empresa = self.emp_a
            force_authenticate(req1, user=self.user_a)
            self.assertEqual(view_up(req1, pk=self.fatura_a.id).status_code, 400)

            # 2) Extensão .pdf mas sem magic bytes %PDF- rejeitada
            arq_fake = SimpleUploadedFile("fatura.pdf", b"<html>not a pdf</html>", content_type="application/pdf")
            req2 = self.factory.post(f"/api/qualidade/faturas/{self.fatura_a.id}/upload-pdf/", {"file": arq_fake}, format="multipart")
            req2.empresa = self.emp_a
            force_authenticate(req2, user=self.user_a)
            self.assertEqual(view_up(req2, pk=self.fatura_a.id).status_code, 400)

            # 3) PDF acima do limite rejeitado
            with override_settings(QUALIDADE_PDF_MAX_BYTES=2048):
                arq_big = SimpleUploadedFile("big.pdf", b"%PDF-1.4" + b"0" * 3000, content_type="application/pdf")
                req3 = self.factory.post(f"/api/qualidade/faturas/{self.fatura_a.id}/upload-pdf/", {"file": arq_big}, format="multipart")
                req3.empresa = self.emp_a
                force_authenticate(req3, user=self.user_a)
                self.assertEqual(view_up(req3, pk=self.fatura_a.id).status_code, 400)

            # 4) PDF válido salvo no R2 sob chave opaca
            arq_ok = SimpleUploadedFile("fatura.pdf", b"%PDF-1.4\n%conteudo valido\n", content_type="application/pdf")
            req4 = self.factory.post(f"/api/qualidade/faturas/{self.fatura_a.id}/upload-pdf/", {"file": arq_ok}, format="multipart")
            req4.empresa = self.emp_a
            force_authenticate(req4, user=self.user_a)
            mock_r2 = MagicMock()
            mock_r2.upload_private_key.side_effect = lambda file_obj, object_key, **kw: object_key
            with patch("crm_app.cloudflare_r2_service.CloudflareR2Storage", return_value=mock_r2):
                resp4 = view_up(req4, pk=self.fatura_a.id)

        self.assertEqual(resp4.status_code, 200)
        self.fatura_a.refresh_from_db()
        self.assertTrue(self.fatura_a.pdf_r2_key.startswith(f"fhub/emp_{self.emp_a.id}/faturas/fat_{self.fatura_a.id}/"))

    def test_bug10_arquivo_pdf_legado_perdido_retorna_404_limpo(self):
        with tenant_context(self.emp_a):
            self.fatura_a.pdf_r2_key = None
            self.fatura_a.arquivo_pdf.name = "faturas_m10/2025/01/inexistente_efemero.pdf"
            self.fatura_a.save(update_fields=["pdf_r2_key", "arquivo_pdf"])

            req = self.factory.get(f"/api/qualidade/faturas/{self.fatura_a.id}/pdf/")
            req.empresa = self.emp_a
            force_authenticate(req, user=self.user_a)
            resp = QualidadeFaturaPdfView.as_view()(req, pk=self.fatura_a.id)

        self.assertEqual(resp.status_code, 404)
        self.assertIn("indisponível", resp.data.get("error", "").lower())

    def test_listagem_geral_sync_individual_e_range_206_nao_vazam_chave_crua(self):
        from crm_app.auditoria_ligacoes_api import (
            AuditoriaLigacaoHistoricoView,
            AuditoriaLigacaoSincronizarView,
        )

        chave_opaca = f"fhub/emp_{self.emp_a.id}/auditoria_ligacoes/venda_{self.venda_a.id}/teste.mp3"
        with tenant_context(self.emp_a):
            lig = AuditoriaLigacao.objects.create(
                empresa=self.emp_a,
                venda=self.venda_a,
                provedor="SONAX",
                provider_call_id="123456",
                status="FINALIZADA",
                link_gravacao_onedrive=chave_opaca,
            )

            # 1) Listagem geral (L761) não pode retornar a chave opaca crua
            req_list = self.factory.get("/api/crm/auditoria/ligacoes/historico/")
            req_list.empresa = self.emp_a
            force_authenticate(req_list, user=self.user_a)
            resp_list = AuditoriaLigacaoHistoricoView.as_view()(req_list)
            self.assertEqual(resp_list.status_code, 200)
            itens = resp_list.data.get("results") or []
            self.assertEqual(len(itens), 1)
            self.assertEqual(itens[0]["link_gravacao_onedrive"], f"/api/crm/auditoria/ligacoes/{lig.id}/gravacao/")

            # 2) Sync individual (L607) não pode retornar a chave opaca crua
            req_sync = self.factory.post(f"/api/crm/auditoria/ligacoes/{lig.id}/sincronizar/", {}, format="json")
            req_sync.empresa = self.emp_a
            force_authenticate(req_sync, user=self.user_a)
            mock_sonax = MagicMock()
            mock_sonax.is_recording_download_configured = True
            mock_sonax.fetch_call_status.return_value = {"status_chamada": "ATENDIDA", "status_atendimento": "S"}
            with patch("crm_app.auditoria_ligacoes_api.SonaxVoiceService", return_value=mock_sonax):
                resp_sync = AuditoriaLigacaoSincronizarView.as_view()(req_sync, ligacao_id=lig.id)
            self.assertEqual(resp_sync.status_code, 200)
            self.assertEqual(resp_sync.data["link_gravacao_onedrive"], f"/api/crm/auditoria/ligacoes/{lig.id}/gravacao/")

            # 3) Endpoint /gravacao/ suporta Range -> 206 + Content-Range + Accept-Ranges
            req_range = self.factory.get(
                f"/api/crm/auditoria/ligacoes/{lig.id}/gravacao/",
                HTTP_RANGE="bytes=0-3",
            )
            req_range.empresa = self.emp_a
            force_authenticate(req_range, user=self.user_a)
            mock_body = MagicMock()
            mock_body.iter_chunks.return_value = iter([b"ID3\x03"])
            mock_r2 = MagicMock()
            mock_r2.get_object_stream.return_value = {
                "Body": mock_body,
                "ContentType": "audio/mpeg",
                "ContentLength": 4,
                "ContentRange": "bytes 0-3/100",
            }
            with patch("crm_app.cloudflare_r2_service.CloudflareR2Storage", return_value=mock_r2):
                resp_range = AuditoriaLigacaoGravacaoView.as_view()(req_range, ligacao_id=lig.id)
            self.assertEqual(resp_range.status_code, 206)
            self.assertEqual(resp_range["Content-Range"], "bytes 0-3/100")
            self.assertEqual(resp_range["Accept-Ranges"], "bytes")
