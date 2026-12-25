"""
Testes unitários e de integração da Onda 1 (Commit 4) — Auditoria e FPD:
- BUG-09: DemandaInclusaoConcluirView usa request.user.id (sem HTTP 500).
- BUG-11: classificação de reprovação em finalizar_auditoria (sem falso positivo em
          'BIOMETRIA NÃO APROVADA') + disparo de WhatsApp via transaction.on_commit.
- BUG-14 / BUG-22: atomicidade/titularidade em alocar_auditoria e finalizar_auditoria,
          limpeza de auditor_atual e trilha antes/depois/motivo em HistoricoAlteracaoVenda.
- BUG-19: resolver_status_fatura_fpd usa timezone.localdate() (janela 21:00–23:59 BRT).
"""
from datetime import date, datetime, timezone as dt_timezone
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase, override_settings
from rest_framework import permissions
from rest_framework.test import APIRequestFactory, force_authenticate

from crm_app.auditoria_inclusao_api import DemandaInclusaoConcluirView
from crm_app.fpd_status_mapping import resolver_status_fatura_fpd
from crm_app.models import (
    Cliente,
    DemandaInclusaoViabilidade,
    FormaPagamento,
    HistoricoAlteracaoVenda,
    Operadora,
    Plano,
    SessaoTratamento,
    StatusCRM,
    Venda,
)
from crm_app.views import VendaViewSet, _eh_status_reprovacao_auditoria
from tenants.utils import tenant_context
from tenants.models import Empresa

User = get_user_model()


class TestClassificacaoReprovacaoAuditoria(TestCase):
    """BUG-11: _eh_status_reprovacao_auditoria cobre todos os status críticos sem falso positivo."""

    def test_status_reprovacao_e_sucesso(self):
        casos = [
            ('BIOMETRIA NÃO APROVADA', True),
            ('REPROVADO CARTÃO', True),
            ('CPF NÃO APROVA', True),
            ('CLIENTE DESISTIU', True),
            ('DUPLICIDADE', True),
            ('CONSTA PEDIDO', True),
            ('CADASTRADA', False),
            ('AUDITADA', False),
            ('APROVADA', False),
        ]
        for nome_status, esperado_repro in casos:
            with self.subTest(status=nome_status):
                self.assertEqual(
                    _eh_status_reprovacao_auditoria(nome_status),
                    esperado_repro,
                    f"Classificação incorreta para '{nome_status}'",
                )


class TestDemandaInclusaoConcluirBug09(TestCase):
    """BUG-09: DemandaInclusaoConcluirView conclui demanda PENDENTE sem AttributeError."""

    def setUp(self):
        self.factory = APIRequestFactory()
        self.empresa = Empresa.objects.create(nome='Tenant Inc', slug='tenant-inc', ativo=True)
        self.grupo_aud = Group.objects.get_or_create(name='Auditoria')[0]
        self.auditor = User.objects.create_user(
            username='aud_inc_1',
            email='aud_inc_1@test.local',
            password='x',
            empresa=self.empresa,
        )
        self.auditor.groups.add(self.grupo_aud)

    def test_concluir_demanda_pendente_retorna_200(self):
        with tenant_context(self.empresa):
            demanda = DemandaInclusaoViabilidade.objects.create(
                empresa=self.empresa,
                protocolo='INC-TEST-001',
                status=DemandaInclusaoViabilidade.STATUS_PENDENTE,
                telefone_solicitante='5511900000001',
                dados={'cep': '01001000', 'numero_fachada': '10'},
            )
            req = self.factory.post(f'/api/crm/auditoria/inclusao/{demanda.pk}/concluir/', {}, format='json')
            req.empresa = self.empresa
            force_authenticate(req, user=self.auditor)
            resp = DemandaInclusaoConcluirView.as_view()(req, pk=demanda.pk)

        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.data.get('success'))
        demanda.refresh_from_db()
        self.assertEqual(demanda.status, DemandaInclusaoViabilidade.STATUS_ENVIADA)
        self.assertEqual(demanda.auditor_id, self.auditor.id)
        self.assertIsNotNone(demanda.enviado_em)


class TestAlocarFinalizarAuditoria(TestCase):
    """BUG-11, BUG-14 e BUG-22: alocação atômica, titularidade, on_commit e histórico antes/depois."""

    def setUp(self):
        self.factory = APIRequestFactory()
        self.empresa = Empresa.objects.create(nome='Tenant Aud', slug='tenant-aud', ativo=True)
        self.grp_aud = Group.objects.get_or_create(name='Auditoria')[0]
        self.grp_sup = Group.objects.get_or_create(name='Supervisor')[0]

        self.auditor_a = User.objects.create_user(
            username='aud_a', email='aud_a@test.local', password='x', empresa=self.empresa
        )
        self.auditor_a.groups.add(self.grp_aud)

        self.auditor_b = User.objects.create_user(
            username='aud_b', email='aud_b@test.local', password='x', empresa=self.empresa
        )
        self.auditor_b.groups.add(self.grp_aud)

        self.supervisor = User.objects.create_user(
            username='sup_a', email='sup_a@test.local', password='x', empresa=self.empresa
        )
        self.supervisor.groups.add(self.grp_sup)

        self.vendedor = User.objects.create_user(
            username='vend_a',
            email='vend_a@test.local',
            password='x',
            empresa=self.empresa,
            supervisor=self.supervisor,
            tel_whatsapp='5511988887777',
        )

        with tenant_context(self.empresa):
            self.operadora = Operadora.objects.create(empresa=self.empresa, nome='NIO')
            self.cliente = Cliente.objects.create(
                empresa=self.empresa,
                nome_razao_social='CLIENTE TESTE AUDIT',
                cpf_cnpj='11122233344',
            )
            self.plano = Plano.objects.create(
                empresa=self.empresa, operadora=self.operadora, nome='FIBRA 500M', valor=99.90
            )
            self.forma_pgto = FormaPagamento.objects.create(empresa=self.empresa, nome='BOLETO')
            self.st_pendente = StatusCRM.objects.create(
                empresa=self.empresa, nome='PENDENTE', tipo='Tratamento'
            )
            self.st_biometria_nao_aprovada = StatusCRM.objects.create(
                empresa=self.empresa, nome='BIOMETRIA NÃO APROVADA', tipo='Tratamento'
            )
            self.st_auditada = StatusCRM.objects.create(
                empresa=self.empresa, nome='AUDITADA', tipo='Tratamento'
            )

    def _criar_venda(self, auditor_atual=None):
        with tenant_context(self.empresa):
            return Venda.objects.create(
                empresa=self.empresa,
                cliente=self.cliente,
                vendedor=self.vendedor,
                plano=self.plano,
                forma_pagamento=self.forma_pgto,
                status_tratamento=self.st_pendente,
                auditor_atual=auditor_atual,
                logradouro='RUA TESTE',
                numero_residencia='100',
                bairro='CENTRO',
            )

    def test_alocar_bloqueia_segundo_auditor_com_409(self):
        venda = self._criar_venda()
        view = VendaViewSet.as_view(
            {'post': 'alocar_auditoria'},
            permission_classes=[permissions.IsAuthenticated],
        )

        with tenant_context(self.empresa):
            req_a = self.factory.post(f'/api/vendas/{venda.pk}/alocar-auditoria/', {}, format='json')
            req_a.empresa = self.empresa
            force_authenticate(req_a, user=self.auditor_a)
            resp_a = view(req_a, pk=venda.pk)

            req_b = self.factory.post(f'/api/vendas/{venda.pk}/alocar-auditoria/', {}, format='json')
            req_b.empresa = self.empresa
            force_authenticate(req_b, user=self.auditor_b)
            resp_b = view(req_b, pk=venda.pk)

        self.assertEqual(resp_a.status_code, 200)
        self.assertEqual(resp_b.status_code, 409)
        venda.refresh_from_db()
        self.assertEqual(venda.auditor_atual_id, self.auditor_a.id)

    def test_finalizar_bloqueia_outro_auditor_mas_permite_supervisor(self):
        venda = self._criar_venda(auditor_atual=self.auditor_a)
        view = VendaViewSet.as_view(
            {'post': 'finalizar_auditoria'},
            permission_classes=[permissions.IsAuthenticated],
        )

        with tenant_context(self.empresa):
            # Auditor B não pode finalizar venda alocada ao Auditor A
            req_b = self.factory.post(
                f'/api/vendas/{venda.pk}/finalizar_auditoria/',
                {'status': self.st_auditada.id},
                format='json',
            )
            req_b.empresa = self.empresa
            force_authenticate(req_b, user=self.auditor_b)
            resp_b = view(req_b, pk=venda.pk)

        self.assertEqual(resp_b.status_code, 409)
        venda.refresh_from_db()
        self.assertEqual(venda.auditor_atual_id, self.auditor_a.id)
        self.assertEqual(venda.status_tratamento_id, self.st_pendente.id)

        with tenant_context(self.empresa):
            # Supervisor pode assumir e finalizar, limpando auditor_atual
            req_sup = self.factory.post(
                f'/api/vendas/{venda.pk}/finalizar_auditoria/',
                {'status': self.st_auditada.id},
                format='json',
            )
            req_sup.empresa = self.empresa
            force_authenticate(req_sup, user=self.supervisor)
            resp_sup = view(req_sup, pk=venda.pk)

        self.assertEqual(resp_sup.status_code, 200)
        venda.refresh_from_db()
        self.assertIsNone(venda.auditor_atual_id)
        self.assertEqual(venda.status_tratamento_id, self.st_auditada.id)

    def test_biometria_nao_aprovada_eh_reprovacao_grava_historico_e_dispara_whatsapp_on_commit(self):
        from crm_app.services import tempo_tratamento_service as tt_svc

        venda = self._criar_venda(auditor_atual=self.auditor_a)
        view = VendaViewSet.as_view(
            {'post': 'finalizar_auditoria'},
            permission_classes=[permissions.IsAuthenticated],
        )

        with tenant_context(self.empresa):
            tt_svc.iniciar_sessao(venda, self.auditor_a, SessaoTratamento.MODULO_AUDITORIA)

        with patch('crm_app.views.WhatsAppService') as mock_zap_cls:
            with tenant_context(self.empresa):
                with self.captureOnCommitCallbacks(execute=False) as callbacks:
                    req = self.factory.post(
                        f'/api/vendas/{venda.pk}/finalizar_auditoria/',
                        {
                            'status': 'BIOMETRIA NÃO APROVADA',
                            'observacoes': 'Selfie ilegível na biometria',
                        },
                        format='json',
                    )
                    req.empresa = self.empresa
                    force_authenticate(req, user=self.auditor_a)
                    resp = view(req, pk=venda.pk)

                    # Antes do commit: nenhum WhatsApp foi disparado ainda!
                    mock_zap_cls.return_value.enviar_mensagem_texto.assert_not_called()

                self.assertEqual(resp.status_code, 200)
                self.assertEqual(len(callbacks), 1)
                # Executa callback on_commit
                for cb in callbacks:
                    cb()

            mock_zap_cls.return_value.enviar_mensagem_texto.assert_called_once()
            tel_chamado, texto_chamado = mock_zap_cls.return_value.enviar_mensagem_texto.call_args[0]
            self.assertEqual(tel_chamado, '5511988887777')
            self.assertIn('BIOMETRIA NÃO APROVADA', texto_chamado)

        venda.refresh_from_db()
        self.assertIsNone(venda.auditor_atual_id)
        self.assertEqual(venda.status_tratamento_id, self.st_biometria_nao_aprovada.id)

        with tenant_context(self.empresa):
            sessao = SessaoTratamento.objects.filter(venda=venda).latest('id')
            self.assertEqual(sessao.motivo_fim, SessaoTratamento.MOTIVO_REPROVADO)

            hist = HistoricoAlteracaoVenda.objects.filter(venda=venda).latest('id')
            self.assertEqual(hist.alteracoes['antes']['status_tratamento'], 'PENDENTE')
            self.assertEqual(hist.alteracoes['depois']['status_tratamento'], 'BIOMETRIA NÃO APROVADA')
            self.assertEqual(hist.alteracoes['antes']['auditor_atual_id'], self.auditor_a.id)
            self.assertIsNone(hist.alteracoes['depois']['auditor_atual_id'])
            self.assertEqual(hist.alteracoes['motivo'], 'Selfie ilegível na biometria')


class TestFpdStatusMappingFusoBrt(TestCase):
    """BUG-19: janela 21:00–23:59 BRT usa data local (America/Sao_Paulo), não UTC."""

    @override_settings(TIME_ZONE='America/Sao_Paulo', USE_TZ=True)
    def test_janela_21h_23h59_brt_nao_marca_fatura_do_dia_como_atrasada(self):
        # 2026-12-26 01:30 UTC == 2026-12-25 22:30 BRT (ainda dia 25 no Brasil!)
        agora_utc_janela_brt = datetime(2026, 12, 26, 1, 30, 0, tzinfo=dt_timezone.utc)
        vencimento_dia_25 = date(2026, 12, 25)

        with patch('django.utils.timezone.now', return_value=agora_utc_janela_brt):
            status_resolvido = resolver_status_fatura_fpd(
                status_str='ABERTA',
                ds_sit_fatura='ABERTA',
                data_vencimento=vencimento_dia_25,
                dias_atraso=0,
            )
        self.assertEqual(status_resolvido, 'NAO_PAGO')

        # 2026-12-26 03:05 UTC == 2026-12-26 00:05 BRT (já virou dia 26 no Brasil!)
        agora_utc_apos_meia_noite_brt = datetime(2026, 12, 26, 3, 5, 0, tzinfo=dt_timezone.utc)
        with patch('django.utils.timezone.now', return_value=agora_utc_apos_meia_noite_brt):
            status_dia_seguinte = resolver_status_fatura_fpd(
                status_str='ABERTA',
                ds_sit_fatura='ABERTA',
                data_vencimento=vencimento_dia_25,
                dias_atraso=0,
            )
        self.assertEqual(status_dia_seguinte, 'ATRASADO')
