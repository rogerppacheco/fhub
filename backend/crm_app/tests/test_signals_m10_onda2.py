"""
Testes unitários da Onda 2 — Commit 3 (BUG-12: unificação de signals post_save(Venda) -> ContratoM10):
- Save com status_esteira=NULL não cria ContratoM10.
- Save repetido com status_esteira='INSTALADA' cria apenas 1 ContratoM10 (idempotente, sem duplicata).
- Save fora de tenant_context preserva empresa_id explicitamente em ContratoM10 e SafraM10.
"""
from datetime import date

from django.core.management import call_command
from django.test import TestCase

from crm_app.models import (
    Cliente,
    ContratoM10,
    FormaPagamento,
    Operadora,
    Plano,
    SafraM10,
    StatusCRM,
    Venda,
)
from tenants.models import Empresa
from tenants.utils import tenant_context


class TestSignalsM10Unificados(TestCase):
    def setUp(self):
        self.emp_a = Empresa.objects.create(nome="Tenant M10 A", slug="tenant-m10-a", ativo=True)
        self.emp_b = Empresa.objects.create(nome="Tenant M10 B", slug="tenant-m10-b", ativo=True)

        with tenant_context(self.emp_a):
            op_a = Operadora.objects.create(empresa=self.emp_a, nome="NIO")
            self.plano_a = Plano.objects.create(empresa=self.emp_a, operadora=op_a, nome="500M", valor=99)
            self.fp_a = FormaPagamento.objects.create(empresa=self.emp_a, nome="BOLETO")
            self.cli_a = Cliente.objects.create(
                empresa=self.emp_a, nome_razao_social="CLI M10 A", cpf_cnpj="10020030040"
            )
            self.st_inst_a = StatusCRM.objects.create(empresa=self.emp_a, nome="INSTALADA", tipo="Esteira")
            self.st_ag_a = StatusCRM.objects.create(empresa=self.emp_a, nome="AGENDADO", tipo="Esteira")
            self.st_canc_a = StatusCRM.objects.create(empresa=self.emp_a, nome="CANCELADA", tipo="Esteira")

        with tenant_context(self.emp_b):
            op_b = Operadora.objects.create(empresa=self.emp_b, nome="NIO")
            self.plano_b = Plano.objects.create(empresa=self.emp_b, operadora=op_b, nome="600M", valor=119)
            self.fp_b = FormaPagamento.objects.create(empresa=self.emp_b, nome="BOLETO")
            self.cli_b = Cliente.objects.create(
                empresa=self.emp_b, nome_razao_social="CLI M10 B", cpf_cnpj="50060070080"
            )
            self.st_inst_b = StatusCRM.objects.create(empresa=self.emp_b, nome="INSTALADA", tipo="Esteira")
            self.st_canc_b = StatusCRM.objects.create(empresa=self.emp_b, nome="CANCELADO", tipo="Esteira")

    def test_status_esteira_null_nao_cria_contrato_m10(self):
        with tenant_context(self.emp_a):
            venda = Venda.objects.create(
                empresa=self.emp_a,
                cliente=self.cli_a,
                plano=self.plano_a,
                forma_pagamento=self.fp_a,
                ordem_servico="22334455",
                data_instalacao=date(2026, 12, 10),
                status_esteira=None,
            )
            self.assertEqual(ContratoM10.all_objects.filter(venda_id=venda.id).count(), 0)

    def test_save_repetido_nao_duplica_contrato_m10(self):
        with tenant_context(self.emp_a):
            venda = Venda.objects.create(
                empresa=self.emp_a,
                cliente=self.cli_a,
                plano=self.plano_a,
                forma_pagamento=self.fp_a,
                ordem_servico="33445566",
                data_instalacao=date(2026, 12, 12),
                status_esteira=self.st_inst_a,
            )
            # Salva novamente (simula re-save da esteira/auditoria)
            venda.observacoes = "Atualização posterior"
            venda.save()

            contratos = list(ContratoM10.all_objects.filter(venda_id=venda.id))
            self.assertEqual(len(contratos), 1)
            self.assertEqual(contratos[0].empresa_id, self.emp_a.id)
            self.assertEqual(contratos[0].numero_contrato, "33445566")

    def test_save_fora_de_tenant_context_preserva_empresa_id_da_venda(self):
        # Fora de tenant_context: empresa explícita da venda B deve ser preservada
        venda_b = Venda.objects.create(
            empresa=self.emp_b,
            cliente=self.cli_b,
            plano=self.plano_b,
            forma_pagamento=self.fp_b,
            ordem_servico="44556677",
            data_instalacao=date(2026, 12, 15),
            status_esteira=self.st_inst_b,
        )
        contratos = list(ContratoM10.all_objects.filter(venda_id=venda_b.id))
        self.assertEqual(len(contratos), 1)
        self.assertEqual(contratos[0].empresa_id, self.emp_b.id)
        self.assertTrue(
            SafraM10.all_objects.filter(empresa_id=self.emp_b.id, mes_referencia=date(2026, 12, 1)).exists()
        )
        call_command("inspecionar_contratos_m10_duplicados", "--dry-run", "--empresa-id", str(self.emp_b.id))

    def test_transicao_instalada_para_cancelada_fora_de_tenant_context_isola_empresas(self):
        # Cria vendas instaladas em 2 empresas diferentes (mesma OS para validar isolamento)
        venda_a = Venda.objects.create(
            empresa=self.emp_a,
            cliente=self.cli_a,
            plano=self.plano_a,
            forma_pagamento=self.fp_a,
            ordem_servico="99887766",
            data_instalacao=date(2026, 12, 16),
            status_esteira=self.st_inst_a,
        )
        venda_b = Venda.objects.create(
            empresa=self.emp_b,
            cliente=self.cli_b,
            plano=self.plano_b,
            forma_pagamento=self.fp_b,
            ordem_servico="99887766",
            data_instalacao=date(2026, 12, 16),
            status_esteira=self.st_inst_b,
        )

        # Transita apenas venda_a para CANCELADA fora de tenant_context
        venda_a.status_esteira = self.st_canc_a
        venda_a.save()

        # Re-save repetido deve ser idempotente (sem duplicar)
        venda_a.save()

        c_a = ContratoM10.all_objects.get(empresa_id=self.emp_a.id, venda_id=venda_a.id)
        c_b = ContratoM10.all_objects.get(empresa_id=self.emp_b.id, venda_id=venda_b.id)
        self.assertEqual(ContratoM10.all_objects.filter(empresa_id=self.emp_a.id, venda_id=venda_a.id).count(), 1)
        self.assertEqual(c_a.status_contrato, "CANCELADO")
        self.assertIsNotNone(c_a.data_cancelamento)
        self.assertEqual(c_a.numero_contrato, "99887766")
        # Empresa B permanece intacta (ATIVO)
        self.assertEqual(c_b.status_contrato, "ATIVO")
        self.assertIsNone(c_b.data_cancelamento)

    def test_ativo_true_para_false_fora_de_tenant_context_cancela_apenas_tenant_da_venda(self):
        venda_a = Venda.objects.create(
            empresa=self.emp_a,
            cliente=self.cli_a,
            plano=self.plano_a,
            forma_pagamento=self.fp_a,
            ordem_servico="77665544",
            data_instalacao=date(2026, 12, 17),
            status_esteira=self.st_inst_a,
        )
        venda_b = Venda.objects.create(
            empresa=self.emp_b,
            cliente=self.cli_b,
            plano=self.plano_b,
            forma_pagamento=self.fp_b,
            ordem_servico="77665544",
            data_instalacao=date(2026, 12, 17),
            status_esteira=self.st_inst_b,
        )

        # Inativa venda_b fora de tenant_context
        venda_b.ativo = False
        venda_b.save()

        c_a = ContratoM10.all_objects.get(empresa_id=self.emp_a.id, venda_id=venda_a.id)
        c_b = ContratoM10.all_objects.get(empresa_id=self.emp_b.id, venda_id=venda_b.id)
        self.assertEqual(c_b.status_contrato, "CANCELADO")
        self.assertIsNotNone(c_b.data_cancelamento)
        self.assertEqual(c_a.status_contrato, "ATIVO")
