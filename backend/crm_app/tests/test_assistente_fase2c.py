"""Fase 2C-1: canal WEB_ASSISTENTE, idempotência e rascunho Vender."""

from __future__ import annotations

from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import Group
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from billing.models import Assinatura
from billing.services import obter_plano_padrao
from crm_app.assistente_models import (
    AssistenteJob,
    AssistenteMensagem,
    ConfirmacaoClienteLink,
    VendaAssistenteRascunho,
)
from crm_app.models import FormaPagamento, Operadora, Plano
from crm_app.pap_job_fila import (
    PapJobFila,
    enfileirar_job_pap,
    recuperar_jobs_pap_travados,
)
from crm_app.services.pap_dispatcher import despachar_pap
from crm_app.services.pap_job_processor import processar_job
from tenants.models import Empresa
from tenants.utils import tenant_context
from usuarios.models import Perfil, Usuario


@override_settings(
    PAP_USE_DEDICATED_WORKER=True,
    PAP_WORKER_MODE=False,
    ASSISTENTE_VENDER_ENABLED=False,
)
class AssistenteFase2CTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.empresa_a = Empresa.objects.create(nome='Venda Alfa', slug='venda-alfa', ativo=True)
        cls.empresa_b = Empresa.objects.create(nome='Venda Beta', slug='venda-beta', ativo=True)
        plano_saas = obter_plano_padrao()
        for empresa in (cls.empresa_a, cls.empresa_b):
            Assinatura.objects.update_or_create(
                empresa=empresa,
                defaults={
                    'plano': plano_saas,
                    'status': Assinatura.Status.ACTIVE,
                    'data_vencimento': timezone.localdate(),
                },
            )
        perfil, _ = Perfil.objects.get_or_create(cod_perfil='VEND_2C', defaults={'nome': 'Vendedor'})
        perfil_dir, _ = Perfil.objects.get_or_create(cod_perfil='DIR_2C', defaults={'nome': 'Diretoria'})
        grupo_dir, _ = Group.objects.get_or_create(name='Diretoria')
        cls.vend_a = Usuario.objects.create_user(
            username='vend_2c_a', password='SenhaSegura123', perfil=perfil, empresa=cls.empresa_a,
        )
        cls.vend_a2 = Usuario.objects.create_user(
            username='vend_2c_a2', password='SenhaSegura123', perfil=perfil, empresa=cls.empresa_a,
        )
        cls.vend_b = Usuario.objects.create_user(
            username='vend_2c_b', password='SenhaSegura123', perfil=perfil, empresa=cls.empresa_b,
        )
        cls.admin_a = Usuario.objects.create_user(
            username='admin_2c_a', password='SenhaSegura123', perfil=perfil_dir, empresa=cls.empresa_a,
        )
        cls.admin_a.groups.add(grupo_dir)
        with tenant_context(cls.empresa_a):
            cls.op_a = Operadora.objects.create(nome='Nio Alfa', empresa=cls.empresa_a, ativo=True)
            cls.plano_a = Plano.objects.create(
                nome='Fibra 500', valor='99.90', operadora=cls.op_a, empresa=cls.empresa_a, ativo=True,
            )
            cls.forma_a = FormaPagamento.objects.create(nome='Boleto', empresa=cls.empresa_a, ativo=True)
        with tenant_context(cls.empresa_b):
            cls.op_b = Operadora.objects.create(nome='Nio Beta', empresa=cls.empresa_b, ativo=True)
            cls.plano_b = Plano.objects.create(
                nome='Fibra 700', valor='119.90', operadora=cls.op_b, empresa=cls.empresa_b, ativo=True,
            )
            cls.forma_b = FormaPagamento.objects.create(nome='Pix', empresa=cls.empresa_b, ativo=True)

    def setUp(self):
        cache.clear()

    def _client(self, user, slug: str) -> APIClient:
        client = APIClient()
        client.force_authenticate(user=user)
        client.defaults['HTTP_X_TENANT_SLUG'] = slug
        return client

    def test_web_sem_telefone_nao_quebra_e_nao_chama_whatsapp(self):
        assistente = AssistenteJob.objects.create(
            empresa=self.empresa_a,
            usuario=self.vend_a,
            comando='VENDER',
            status=AssistenteJob.STATUS_PENDENTE,
        )
        job_despachado = {}

        def _fallback(*_args, **_kwargs):
            job_despachado['chamou'] = True

        despachar_pap(
            'status_online',
            '',
            {'empresa_id': self.empresa_a.pk, 'cpf': '52998224725'},
            _fallback,
            canal_retorno=PapJobFila.CANAL_WEB_ASSISTENTE,
            chave_idempotencia='web-sem-tel',
            assistente_job=assistente,
            solicitado_por=self.vend_a,
            nao_reenfileirar_automaticamente=True,
        )
        self.assertFalse(job_despachado)
        job = PapJobFila.objects.get(chave_idempotencia='web-sem-tel')
        self.assertEqual(job.telefone, '')
        self.assertEqual(job.canal_retorno, PapJobFila.CANAL_WEB_ASSISTENTE)
        job.tentativas = 1
        job.max_tentativas = 1
        job.save(update_fields=['tentativas', 'max_tentativas'])

        with patch('crm_app.whatsapp_service.WhatsAppService') as whats, patch(
            'crm_app.models.SessaoWhatsapp.objects.filter'
        ) as sessao:
            ok = processar_job(job, handler_executor=lambda fn: fn())
        self.assertFalse(ok)
        whats.assert_not_called()
        sessao.assert_not_called()
        job.refresh_from_db()
        self.assertEqual(job.status, PapJobFila.STATUS_ERRO)
        self.assertIsInstance(job.resultado_json, dict)
        self.assertNotIn('52998224725', str(job.resultado_json))
        self.assertNotIn('cpf', job.payload)
        assistente.refresh_from_db()
        self.assertEqual(assistente.status, AssistenteJob.STATUS_ERRO)
        self.assertTrue(assistente.erro_msg)

    def test_legado_whatsapp_continua_exigindo_handler_antigo(self):
        job = enfileirar_job_pap(
            'status_online',
            {'telefone': '5511900001111', 'cpf': '12345678901', 'empresa_id': self.empresa_a.pk},
            telefone='5511900001111',
            empresa=self.empresa_a,
        )
        self.assertEqual(job.canal_retorno, PapJobFila.CANAL_WHATSAPP)
        chamado = {}

        def _fake(job_arg):
            chamado['tipo'] = job_arg.tipo
            chamado['telefone'] = job_arg.payload.get('telefone')

        with patch('crm_app.services.pap_job_processor._executar_handler', side_effect=_fake):
            ok = processar_job(job)
        self.assertTrue(ok)
        self.assertEqual(chamado['tipo'], 'status_online')
        self.assertEqual(chamado['telefone'], '5511900001111')
        job.refresh_from_db()
        self.assertEqual(job.status, PapJobFila.STATUS_CONCLUIDO)
        self.assertIn('cpf', job.payload)

    def test_idempotencia_devolve_mesmo_job(self):
        primeiro = enfileirar_job_pap(
            'status_online',
            {'empresa_id': self.empresa_a.pk},
            empresa=self.empresa_a,
            canal_retorno=PapJobFila.CANAL_WEB_ASSISTENTE,
            chave_idempotencia='mesma-chave',
        )
        segundo = enfileirar_job_pap(
            'status_online',
            {'empresa_id': self.empresa_a.pk},
            empresa=self.empresa_a,
            canal_retorno=PapJobFila.CANAL_WEB_ASSISTENTE,
            chave_idempotencia='mesma-chave',
        )
        self.assertEqual(primeiro.id, segundo.id)
        self.assertEqual(PapJobFila.objects.filter(chave_idempotencia='mesma-chave').count(), 1)

    def test_manutencao_nao_reenfileira_quando_flag_ligada(self):
        job = enfileirar_job_pap(
            'status_online',
            {'empresa_id': self.empresa_a.pk, 'cpf': '52998224725'},
            empresa=self.empresa_a,
            canal_retorno=PapJobFila.CANAL_WEB_ASSISTENTE,
            nao_reenfileirar_automaticamente=True,
            max_tentativas=1,
        )
        PapJobFila.objects.filter(pk=job.id).update(
            status=PapJobFila.STATUS_PROCESSANDO,
            iniciado_em=timezone.now() - timedelta(minutes=20),
            tentativas=1,
        )
        stats = recuperar_jobs_pap_travados()
        self.assertGreaterEqual(stats['processando_erro'], 1)
        job.refresh_from_db()
        self.assertEqual(job.status, PapJobFila.STATUS_ERRO)
        self.assertEqual(job.etapa_atual, 'REVISAO_MANUAL')
        self.assertNotIn('WhatsApp', job.erro)
        self.assertNotIn('cpf', job.payload)

    def test_limpa_payload_no_sucesso_web(self):
        job = enfileirar_job_pap(
            'status_online',
            {'empresa_id': self.empresa_a.pk, 'cpf': '52998224725', 'telefone': ''},
            empresa=self.empresa_a,
            canal_retorno=PapJobFila.CANAL_WEB_ASSISTENTE,
        )
        with patch('crm_app.services.pap_job_processor._executar_handler', return_value=None):
            ok = processar_job(job)
        self.assertTrue(ok)
        job.refresh_from_db()
        self.assertEqual(job.status, PapJobFila.STATUS_CONCLUIDO)
        self.assertNotIn('cpf', job.payload)
        self.assertEqual(job.resultado_json.get('ok'), True)

    def _criar_rascunho(self, user, slug, plano_id, forma_id):
        return self._client(user, slug).post(
            '/api/crm/assistente/vender/rascunhos/',
            {
                'plano_id': plano_id,
                'forma_pagamento_id': forma_id,
                'endereco_resumo': {'cep': '30140071', 'numero': '100'},
                'dados_cliente': {'nome': 'Cliente Teste', 'cpf': '52998224725', 'telefone': '31999998888'},
            },
            format='json',
        )

    def test_idor_rascunho_404(self):
        criado = self._criar_rascunho(self.vend_a, self.empresa_a.slug, self.plano_a.id, self.forma_a.id)
        self.assertEqual(criado.status_code, 201)
        rascunho_id = criado.data['id']
        outro_user = self._client(self.vend_a2, self.empresa_a.slug).get(
            f'/api/crm/assistente/vender/rascunhos/{rascunho_id}/'
        )
        self.assertEqual(outro_user.status_code, 404)
        outro_tenant = self._client(self.vend_b, self.empresa_b.slug).get(
            f'/api/crm/assistente/vender/rascunhos/{rascunho_id}/'
        )
        self.assertEqual(outro_tenant.status_code, 404)

    def test_plano_de_outro_tenant_rejeitado(self):
        resp = self._criar_rascunho(self.vend_a, self.empresa_a.slug, self.plano_b.id, self.forma_a.id)
        self.assertEqual(resp.status_code, 404)

    def test_flag_off_bloqueia_envio_e_mantem_vender_em_breve(self):
        catalogo = self._client(self.vend_a, self.empresa_a.slug).get('/api/crm/assistente/catalogo/')
        vender = next(item for item in catalogo.data['comandos'] if item['codigo'] == 'VENDER')
        self.assertEqual(vender['status'], 'em_breve')
        criado = self._criar_rascunho(self.vend_a, self.empresa_a.slug, self.plano_a.id, self.forma_a.id)
        envio = self._client(self.vend_a, self.empresa_a.slug).post(
            f"/api/crm/assistente/vender/rascunhos/{criado.data['id']}/enviar-pap/",
            {'chave_idempotencia': 'abc'},
            format='json',
        )
        self.assertEqual(envio.status_code, 403)

    def test_envio_sem_confirmacao_409_e_com_flag_501(self):
        criado = self._criar_rascunho(self.vend_a, self.empresa_a.slug, self.plano_a.id, self.forma_a.id)
        rascunho_id = criado.data['id']
        with override_settings(ASSISTENTE_VENDER_ENABLED=True, ASSISTENTE_VENDER_TENANTS=[]):
            sem_link = self._client(self.vend_a, self.empresa_a.slug).post(
                f'/api/crm/assistente/vender/rascunhos/{rascunho_id}/enviar-pap/',
                {'chave_idempotencia': 'chave-1'},
                format='json',
            )
            self.assertEqual(sem_link.status_code, 409)
            gerado = self._client(self.vend_a, self.empresa_a.slug).post(
                f'/api/crm/assistente/vender/rascunhos/{rascunho_id}/gerar-confirmacao/',
                {},
                format='json',
            )
            self.assertEqual(gerado.status_code, 201)
            self.assertNotIn('52998224725', str(gerado.data))
            link = ConfirmacaoClienteLink.all_objects.get(pk=gerado.data['confirmacao']['id'])
            link.status = ConfirmacaoClienteLink.STATUS_CONFIRMADO
            link.save(update_fields=['status'])
            envio = self._client(self.vend_a, self.empresa_a.slug).post(
                f'/api/crm/assistente/vender/rascunhos/{rascunho_id}/enviar-pap/',
                {'chave_idempotencia': 'chave-1'},
                format='json',
            )
            self.assertEqual(envio.status_code, 501)
            self.assertEqual(envio.data.get('codigo'), 'executor_pendente_2c2')
            self.assertFalse(PapJobFila.objects.filter(chave_idempotencia='chave-1').exists())
            rascunho = VendaAssistenteRascunho.all_objects.get(pk=rascunho_id)
            self.assertIsNone(rascunho.pap_job_id)

    def test_cpf_ausente_em_mensagem_link_e_mascara(self):
        criado = self._criar_rascunho(self.vend_a, self.empresa_a.slug, self.plano_a.id, self.forma_a.id)
        self.assertEqual(criado.status_code, 201)
        self.assertEqual(criado.data['cliente']['cpf'], '***.***.***-25')
        self.assertNotIn('52998224725', str(criado.data))
        rascunho = VendaAssistenteRascunho.all_objects.get(pk=criado.data['id'])
        self.assertNotIn('52998224725', rascunho.dados_cliente_temp)
        gerado = self._client(self.vend_a, self.empresa_a.slug).post(
            f"/api/crm/assistente/vender/rascunhos/{criado.data['id']}/gerar-confirmacao/",
            {},
            format='json',
        )
        self.assertEqual(gerado.status_code, 201)
        link = ConfirmacaoClienteLink.all_objects.get(pk=gerado.data['confirmacao']['id'])
        self.assertNotIn('52998224725', str(link.resumo_exibicao))
        self.assertFalse(
            AssistenteMensagem.all_objects.filter(texto_usuario__contains='52998224725').exists()
        )
        self.assertNotIn('cpf', link.resumo_exibicao)

    def test_chave_vazia_nao_colide_na_unique(self):
        PapJobFila.objects.create(
            empresa=self.empresa_a, tipo='status_online', payload={}, chave_idempotencia='',
        )
        PapJobFila.objects.create(
            empresa=self.empresa_a, tipo='status_online', payload={}, chave_idempotencia='',
        )
        self.assertEqual(
            PapJobFila.objects.filter(empresa=self.empresa_a, chave_idempotencia='').count(),
            2,
        )

    def test_patch_apos_confirmado_bloqueia(self):
        criado = self._criar_rascunho(self.vend_a, self.empresa_a.slug, self.plano_a.id, self.forma_a.id)
        gerado = self._client(self.vend_a, self.empresa_a.slug).post(
            f"/api/crm/assistente/vender/rascunhos/{criado.data['id']}/gerar-confirmacao/",
            {},
            format='json',
        )
        self.assertEqual(gerado.status_code, 201)
        link = ConfirmacaoClienteLink.all_objects.get(pk=gerado.data['confirmacao']['id'])
        link.status = ConfirmacaoClienteLink.STATUS_CONFIRMADO
        link.save(update_fields=['status'])
        patch = self._client(self.vend_a, self.empresa_a.slug).patch(
            f"/api/crm/assistente/vender/rascunhos/{criado.data['id']}/",
            {'endereco_resumo': {'cep': '30140071', 'numero': '200'}},
            format='json',
        )
        self.assertEqual(patch.status_code, 409)

    def test_recusa_apaga_dados_temporarios(self):
        criado = self._criar_rascunho(self.vend_a, self.empresa_a.slug, self.plano_a.id, self.forma_a.id)
        gerado = self._client(self.vend_a, self.empresa_a.slug).post(
            f"/api/crm/assistente/vender/rascunhos/{criado.data['id']}/gerar-confirmacao/",
            {},
            format='json',
        )
        token = str(gerado.data.get('url_publica') or '').rsplit('/', 1)[-1]
        publico = APIClient()
        resp = publico.post(
            f'/api/crm/publico/confirmacao/{token}/responder/',
            {'acao': 'RECUSAR', 'motivo': 'Ajuste'},
            format='json',
        )
        self.assertEqual(resp.status_code, 200)
        rascunho = VendaAssistenteRascunho.all_objects.get(pk=criado.data['id'])
        self.assertEqual(rascunho.status, VendaAssistenteRascunho.STATUS_CANCELADO)
        self.assertEqual(rascunho.dados_cliente_temp, '')

    def test_processor_nao_reenfileira_quando_flag_ligada(self):
        job = enfileirar_job_pap(
            'status_online',
            {'empresa_id': self.empresa_a.pk},
            empresa=self.empresa_a,
            canal_retorno=PapJobFila.CANAL_WEB_ASSISTENTE,
            nao_reenfileirar_automaticamente=True,
            max_tentativas=2,
        )
        job.tentativas = 1
        job.save(update_fields=['tentativas'])
        with patch('crm_app.services.pap_job_processor._executar_handler', side_effect=RuntimeError('falha')):
            ok = processar_job(job)
        self.assertFalse(ok)
        job.refresh_from_db()
        self.assertEqual(job.status, PapJobFila.STATUS_ERRO)
        self.assertEqual(job.etapa_atual, 'REVISAO_MANUAL')
