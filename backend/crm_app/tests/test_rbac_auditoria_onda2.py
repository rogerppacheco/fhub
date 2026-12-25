"""
Testes unitários da Onda 2 — Commit 4 (RBAC 4B na Qualidade, resumo_auditoria paginado e trava 12A/RN-08):
- BUG-15 (4B): Auditoria recebe 403 em enviar-atrasados (lote), upload-pdf, sincronizar-faltantes,
  status-tratamento e cobrança individual (com QUALIDADE_AUDITORIA_PODE_COBRAR=False);
  mantém 200 em contato e ligação.
- RN-08 (12A): reauditoria de venda INSTALADA/PAGA/CANCELADA bloqueada (403) para operacionais;
  permitida (200) para Admin/Diretoria com motivo obrigatório, preservando data_abertura e
  concatenando observacoes (carimbo BRT + autor).
- resumo_auditoria: exige perfil autorizado (403 para Vendedor) e aplica paginação limit/offset.
"""
from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework import permissions
from rest_framework.test import APIRequestFactory, force_authenticate

from crm_app.models import (
    Cliente,
    ContratoM10,
    FaturaM10,
    FormaPagamento,
    Operadora,
    Plano,
    SafraM10,
    StatusCRM,
    Venda,
)
from crm_app.qualidade_api import (
    QualidadeAtualizarContatoView,
    QualidadeAtualizarStatusTratamentoView,
    QualidadeEnviarAtrasadosView,
    QualidadeEnviarCobrancaView,
    QualidadeFaturaUploadPdfView,
    QualidadeRegistrarLigacaoView,
    QualidadeSincronizarFaltantesView,
)
from crm_app.views import VendaViewSet
from tenants.models import Empresa
from tenants.utils import tenant_context

User = get_user_model()


class TestRbacQualidadeEAuditoriaOnda2(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.empresa = Empresa.objects.create(nome="Tenant RBAC", slug="tenant-rbac", ativo=True)

        grp_aud = Group.objects.get_or_create(name="Auditoria")[0]
        grp_admin = Group.objects.get_or_create(name="Admin")[0]
        grp_vend = Group.objects.get_or_create(name="Vendedor")[0]

        self.auditor = User.objects.create_user(
            username="aud_rbac", email="aud_rbac@test.local", password="x", empresa=self.empresa
        )
        self.auditor.groups.add(grp_aud)

        self.admin = User.objects.create_user(
            username="adm_rbac", email="adm_rbac@test.local", password="x", empresa=self.empresa
        )
        self.admin.groups.add(grp_admin)

        self.vendedor = User.objects.create_user(
            username="vend_rbac", email="vend_rbac@test.local", password="x", empresa=self.empresa
        )
        self.vendedor.groups.add(grp_vend)

        with tenant_context(self.empresa):
            op = Operadora.objects.create(empresa=self.empresa, nome="NIO")
            self.plano = Plano.objects.create(empresa=self.empresa, operadora=op, nome="500M", valor=99)
            self.fp = FormaPagamento.objects.create(empresa=self.empresa, nome="BOLETO")
            self.cli = Cliente.objects.create(
                empresa=self.empresa, nome_razao_social="CLI RBAC", cpf_cnpj="77788899900"
            )
            self.st_cadastrada = StatusCRM.objects.create(
                empresa=self.empresa, nome="CADASTRADA", tipo="Tratamento"
            )
            self.st_auditada = StatusCRM.objects.create(
                empresa=self.empresa, nome="AUDITADA", tipo="Tratamento"
            )
            self.st_instalada = StatusCRM.objects.create(
                empresa=self.empresa, nome="INSTALADA", tipo="Esteira"
            )
            self.venda = Venda.objects.create(
                empresa=self.empresa,
                cliente=self.cli,
                vendedor=self.vendedor,
                plano=self.plano,
                forma_pagamento=self.fp,
                ordem_servico="99887766",
                status_tratamento=self.st_cadastrada,
                status_esteira=self.st_instalada,
                data_abertura=timezone.now() - timedelta(days=5),
                observacoes="Observação inicial da venda",
            )
            SafraM10.objects.create(
                empresa=self.empresa, mes_referencia=date(2026, 12, 1), total_instalados=1
            )
            self.contrato = ContratoM10.objects.create(
                empresa=self.empresa,
                safra="2026-12",
                venda=self.venda,
                numero_contrato="CTR-RBAC-1",
                cliente_nome="CLI RBAC",
                cpf_cliente="77788899900",
                data_instalacao=date(2026, 12, 1),
                plano_original="500M",
                valor_plano=99,
            )
            self.fatura = FaturaM10.objects.filter(contrato=self.contrato).first() or FaturaM10.objects.create(
                empresa=self.empresa,
                contrato=self.contrato,
                numero_fatura=1,
                valor=99,
                data_vencimento=date(2026, 12, 20),
            )

    @override_settings(QUALIDADE_AUDITORIA_PODE_COBRAR=False)
    def test_bug15_rbac_4b_auditoria_bloqueada_em_lote_pdf_sync_status_e_cobranca_mas_liberada_contato_ligacao(self):
        with tenant_context(self.empresa):
            # 1) enviar-atrasados (lote) -> 403
            r1 = self.factory.post("/api/qualidade/enviar-atrasados/", {"mes": "2026-12"}, format="json")
            r1.empresa = self.empresa
            force_authenticate(r1, user=self.auditor)
            self.assertEqual(QualidadeEnviarAtrasadosView.as_view()(r1).status_code, 403)

            # 2) upload-pdf -> 403
            pdf = SimpleUploadedFile("f.pdf", b"%PDF-1.4 ok", content_type="application/pdf")
            r2 = self.factory.post(f"/api/qualidade/faturas/{self.fatura.id}/upload-pdf/", {"file": pdf}, format="multipart")
            r2.empresa = self.empresa
            force_authenticate(r2, user=self.auditor)
            self.assertEqual(QualidadeFaturaUploadPdfView.as_view()(r2, pk=self.fatura.id).status_code, 403)

            # 3) sincronizar-faltantes -> 403
            r3 = self.factory.post("/api/qualidade/sincronizar-faltantes/", {"mes": "2026-12"}, format="json")
            r3.empresa = self.empresa
            force_authenticate(r3, user=self.auditor)
            self.assertEqual(QualidadeSincronizarFaltantesView.as_view()(r3).status_code, 403)

            # 4) status-tratamento -> 403
            r4 = self.factory.post(
                f"/api/qualidade/contratos/{self.contrato.id}/status-tratamento/",
                {"status_id": None},
                format="json",
            )
            r4.empresa = self.empresa
            force_authenticate(r4, user=self.auditor)
            self.assertEqual(QualidadeAtualizarStatusTratamentoView.as_view()(r4, pk=self.contrato.id).status_code, 403)

            # 5) cobrança individual enviar (flag False) -> 403
            r5 = self.factory.post(
                f"/api/qualidade/contratos/{self.contrato.id}/enviar/",
                {"canal": "whatsapp"},
                format="json",
            )
            r5.empresa = self.empresa
            force_authenticate(r5, user=self.auditor)
            self.assertEqual(QualidadeEnviarCobrancaView.as_view()(r5, pk=self.contrato.id).status_code, 403)

            # 6) contato individual -> 200
            r6 = self.factory.post(
                f"/api/qualidade/contratos/{self.contrato.id}/contato/",
                {"telefone": "11999998888"},
                format="json",
            )
            r6.empresa = self.empresa
            force_authenticate(r6, user=self.auditor)
            self.assertEqual(QualidadeAtualizarContatoView.as_view()(r6, pk=self.contrato.id).status_code, 200)

            # 7) ligação individual -> 200
            r7 = self.factory.post(
                f"/api/qualidade/contratos/{self.contrato.id}/ligacao/",
                {"telefone": "11999998888", "observacao": "Contato realizado"},
                format="json",
            )
            r7.empresa = self.empresa
            force_authenticate(r7, user=self.auditor)
            self.assertEqual(QualidadeRegistrarLigacaoView.as_view()(r7, pk=self.contrato.id).status_code, 200)

    def test_rn08_12a_reauditoria_status_final_bloqueia_operacional_e_permite_admin_preservando_abertura_e_obs(self):
        view = VendaViewSet.as_view(
            {"post": "finalizar_auditoria"},
            permission_classes=[permissions.IsAuthenticated],
        )
        abertura_orig = self.venda.data_abertura

        with tenant_context(self.empresa):
            # Operacional (Auditoria) bloqueado com 403 em venda INSTALADA
            r_aud = self.factory.post(
                f"/api/vendas/{self.venda.id}/finalizar_auditoria/",
                {"status": self.st_cadastrada.id, "observacoes": "Tentativa operacional"},
                format="json",
            )
            r_aud.empresa = self.empresa
            force_authenticate(r_aud, user=self.auditor)
            self.assertEqual(view(r_aud, pk=self.venda.id).status_code, 403)

            # Admin sem motivo -> 400
            r_adm_sem = self.factory.post(
                f"/api/vendas/{self.venda.id}/finalizar_auditoria/",
                {"status": self.st_cadastrada.id},
                format="json",
            )
            r_adm_sem.empresa = self.empresa
            force_authenticate(r_adm_sem, user=self.admin)
            self.assertEqual(view(r_adm_sem, pk=self.venda.id).status_code, 400)

            # Admin com motivo -> 200, preserva data_abertura e concatena observacoes
            r_adm_ok = self.factory.post(
                f"/api/vendas/{self.venda.id}/finalizar_auditoria/",
                {
                    "status": self.st_cadastrada.id,
                    "observacoes": "Reauditoria aprovada pela diretoria",
                },
                format="json",
            )
            r_adm_ok.empresa = self.empresa
            force_authenticate(r_adm_ok, user=self.admin)
            resp = view(r_adm_ok, pk=self.venda.id)

        self.assertEqual(resp.status_code, 200)
        self.venda.refresh_from_db()
        self.assertEqual(self.venda.data_abertura, abertura_orig)
        self.assertIn("Observação inicial da venda", self.venda.observacoes)
        self.assertIn("Reauditoria aprovada pela diretoria", self.venda.observacoes)
        self.assertIn("adm_rbac", self.venda.observacoes)
        self.assertIn("BRT", self.venda.observacoes)

    def test_resumo_auditoria_exige_perfil_e_pagina_resultado(self):
        view = VendaViewSet.as_view(
            {"get": "resumo_auditoria"},
            permission_classes=[permissions.IsAuthenticated],
        )
        with tenant_context(self.empresa):
            # Vendedor -> 403
            r_v = self.factory.get("/api/vendas/resumo_auditoria/")
            r_v.empresa = self.empresa
            force_authenticate(r_v, user=self.vendedor)
            self.assertEqual(view(r_v).status_code, 403)

            # Cria 2ª venda no mês para validar limit=1
            Venda.objects.create(
                empresa=self.empresa,
                cliente=self.cli,
                vendedor=self.vendedor,
                plano=self.plano,
                forma_pagamento=self.fp,
                ordem_servico="11112222",
                status_tratamento=self.st_auditada,
            )
            r_a = self.factory.get("/api/vendas/resumo_auditoria/?limit=1&offset=0")
            r_a.empresa = self.empresa
            force_authenticate(r_a, user=self.auditor)
            resp = view(r_a)

        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["paginacao"]["limit"], 1)
        self.assertEqual(len(resp.data["lista_vendas"]), 1)
        self.assertGreaterEqual(resp.data["total_vendas_mes"], 2)
