"""Fase 2D: consultas PAP ao vivo no assistente web."""
from __future__ import annotations

from unittest.mock import patch

from django.contrib.auth.models import Group
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from billing.models import Assinatura
from billing.services import obter_plano_padrao
from crm_app.assistente_models import AssistenteJob, AssistenteMensagem
from crm_app.pap_job_fila import PapJobFila, enfileirar_job_pap
from crm_app.services.pap_job_processor import processar_job
from tenants.models import Empresa
from tenants.utils import tenant_context
from usuarios.models import Perfil, Usuario

CPF_TESTE = '52998224725'


@override_settings(
    ASSISTENTE_CONSULTAS_PAP_ENABLED=False,
    ASSISTENTE_CONSULTAS_PAP_TENANTS=[],
    ASSISTENTE_VENDER_ENABLED=False,
    PAP_USE_DEDICATED_WORKER=True,
    PAP_WORKER_MODE=False,
    ASSISTENTE_CONSULTAS_PAP_LIMITE_POR_MINUTO=5,
    ASSISTENTE_CONSULTAS_PAP_CONCORRENCIA=2,
)
class AssistenteFase2DTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.empresa_a = Empresa.objects.create(nome='Pap Alfa', slug='pap-alfa', ativo=True)
        cls.empresa_b = Empresa.objects.create(nome='Pap Beta', slug='pap-beta', ativo=True)
        plano = obter_plano_padrao()
        for empresa in (cls.empresa_a, cls.empresa_b):
            Assinatura.objects.update_or_create(
                empresa=empresa,
                defaults={
                    'plano': plano,
                    'status': Assinatura.Status.ACTIVE,
                    'data_vencimento': timezone.localdate(),
                },
            )
        perfil, _ = Perfil.objects.get_or_create(cod_perfil='VEND_2D', defaults={'nome': 'Vendedor'})
        perfil_dir, _ = Perfil.objects.get_or_create(cod_perfil='DIR_2D', defaults={'nome': 'Diretoria'})
        grupo_dir, _ = Group.objects.get_or_create(name='Diretoria')
        cls.vend_a = Usuario.objects.create_user(
            username='vend_2d_a', password='SenhaSegura123', perfil=perfil, empresa=cls.empresa_a,
        )
        cls.vend_credito = Usuario.objects.create_user(
            username='vend_2d_cred',
            password='SenhaSegura123',
            perfil=perfil,
            empresa=cls.empresa_a,
            autorizar_analise_credito_wpp=True,
        )
        cls.vend_b = Usuario.objects.create_user(
            username='vend_2d_b', password='SenhaSegura123', perfil=perfil, empresa=cls.empresa_b,
        )
        cls.admin_a = Usuario.objects.create_user(
            username='admin_2d_a', password='SenhaSegura123', perfil=perfil_dir, empresa=cls.empresa_a,
        )
        cls.admin_a.groups.add(grupo_dir)

    def setUp(self):
        cache.clear()

    def _client(self, user, slug: str) -> APIClient:
        client = APIClient()
        client.force_authenticate(user=user)
        client.defaults['HTTP_X_TENANT_SLUG'] = slug
        return client

    def _catalogo(self, user, slug):
        return self._client(user, slug).get('/api/crm/assistente/catalogo/')

    def test_flag_off_mantem_consultas_em_breve_e_status_local(self):
        catalogo = self._catalogo(self.vend_credito, self.empresa_a.slug)
        self.assertEqual(catalogo.status_code, 200)
        self.assertFalse(catalogo.data['consultas_pap_habilitado'])
        por_codigo = {item['codigo']: item for item in catalogo.data['comandos']}
        self.assertEqual(por_codigo['CREDITO']['status'], 'em_breve')
        self.assertEqual(por_codigo['STATUS_ONLINE']['status'], 'em_breve')
        self.assertEqual(por_codigo['PEDIDO_ONLINE']['status'], 'em_breve')
        self.assertEqual(por_codigo['STATUS']['status'], 'ativo')
        self.assertEqual(por_codigo['PEDIDO']['status'], 'ativo')
        status_local = self._client(self.vend_a, self.empresa_a.slug).post(
            '/api/crm/assistente/executar/',
            {'texto': 'STATUS 123'},
            format='json',
        )
        self.assertEqual(status_local.status_code, 200)
        pedido_local = self._client(self.vend_a, self.empresa_a.slug).post(
            '/api/crm/assistente/executar/',
            {'texto': 'PEDIDO 123'},
            format='json',
        )
        self.assertEqual(pedido_local.status_code, 200)
        bloqueado = self._client(self.vend_credito, self.empresa_a.slug).post(
            '/api/crm/assistente/executar/',
            {'texto': f'CREDITO {CPF_TESTE}', 'chave_idempotencia': 'off-1'},
            format='json',
        )
        self.assertEqual(bloqueado.status_code, 403)
        self.assertFalse(PapJobFila.objects.filter(canal_retorno='WEB_ASSISTENTE').exists())

    def test_flag_piloto_isola_tenant(self):
        with override_settings(
            ASSISTENTE_CONSULTAS_PAP_ENABLED=True,
            ASSISTENTE_CONSULTAS_PAP_TENANTS=['pap-alfa'],
        ):
            alfa = self._catalogo(self.vend_a, self.empresa_a.slug)
            beta = self._catalogo(self.vend_b, self.empresa_b.slug)
            self.assertTrue(alfa.data['consultas_pap_habilitado'])
            self.assertFalse(beta.data['consultas_pap_habilitado'])
            status_alfa = next(item for item in alfa.data['comandos'] if item['codigo'] == 'STATUS_ONLINE')
            status_beta = next(item for item in beta.data['comandos'] if item['codigo'] == 'STATUS_ONLINE')
            self.assertEqual(status_alfa['status'], 'ativo')
            self.assertEqual(status_beta['status'], 'em_breve')

    def test_rbac_credito_e_idor_job(self):
        with override_settings(ASSISTENTE_CONSULTAS_PAP_ENABLED=True, ASSISTENTE_CONSULTAS_PAP_TENANTS=[]):
            negado = self._client(self.vend_a, self.empresa_a.slug).post(
                '/api/crm/assistente/executar/',
                {'texto': f'CREDITO {CPF_TESTE}', 'chave_idempotencia': 'rbac-1'},
                format='json',
            )
            self.assertEqual(negado.status_code, 403)
            self.assertFalse(PapJobFila.objects.exists())
            criado = self._client(self.vend_a, self.empresa_a.slug).post(
                '/api/crm/assistente/executar/',
                {'texto': f'STATUS ONLINE {CPF_TESTE}', 'chave_idempotencia': 'idor-1'},
                format='json',
            )
            self.assertEqual(criado.status_code, 202)
            job_id = criado.data['job_id']
            outro = self._client(self.vend_credito, self.empresa_a.slug).get(
                f'/api/crm/assistente/jobs/{job_id}/'
            )
            self.assertEqual(outro.status_code, 404)
            outro_tenant = self._client(self.vend_b, self.empresa_b.slug).get(
                f'/api/crm/assistente/jobs/{job_id}/'
            )
            self.assertEqual(outro_tenant.status_code, 404)
            proprio = self._client(self.vend_a, self.empresa_a.slug).get(
                f'/api/crm/assistente/jobs/{job_id}/'
            )
            self.assertEqual(proprio.status_code, 200)
            self.assertIn('etapa_atual', proprio.data)
            self.assertIn('mfa_expira_em', proprio.data)
            self.assertNotIn(CPF_TESTE, str(proprio.data))

    def test_enfileira_sem_thread_e_sem_playwright(self):
        with override_settings(ASSISTENTE_CONSULTAS_PAP_ENABLED=True, ASSISTENTE_CONSULTAS_PAP_TENANTS=[]):
            with patch('threading.Thread') as thread_cls:
                with patch('crm_app.services_pap_nio.NioPapAutomation', create=True) as pap_cls:
                    resp = self._client(self.vend_a, self.empresa_a.slug).post(
                        '/api/crm/assistente/executar/',
                        {'texto': f'PEDIDO ONLINE {CPF_TESTE}', 'chave_idempotencia': 'fila-1'},
                        format='json',
                    )
            self.assertEqual(resp.status_code, 202)
            thread_cls.assert_not_called()
            pap_cls.assert_not_called()
            job = PapJobFila.objects.get(chave_idempotencia='fila-1')
            self.assertEqual(job.canal_retorno, PapJobFila.CANAL_WEB_ASSISTENTE)
            self.assertEqual(job.telefone, '')
            self.assertEqual(job.max_tentativas, 1)
            self.assertTrue(job.nao_reenfileirar_automaticamente)
            self.assertEqual(job.tipo, 'consulta_pedido')
            self.assertNotIn(CPF_TESTE, str(job.payload.get('cpf_mascarado')))
            self.assertTrue(str(job.payload.get('cpf') or '').startswith('fernet:'))
            mensagem = AssistenteMensagem.all_objects.filter(job_id=resp.data['job_id']).first()
            self.assertIsNotNone(mensagem)
            self.assertNotIn(CPF_TESTE, mensagem.texto_usuario)

    def test_credito_preserva_limites_e_recusa_cnpj_sem_representante(self):
        with override_settings(ASSISTENTE_CONSULTAS_PAP_ENABLED=True, ASSISTENTE_CONSULTAS_PAP_TENANTS=[]):
            cliente = self._client(self.vend_credito, self.empresa_a.slug)
            cnpj = cliente.post(
                '/api/crm/assistente/executar/',
                {'texto': 'CREDITO 11222333000181', 'chave_idempotencia': 'cnpj-1'},
                format='json',
            )
            self.assertEqual(cnpj.status_code, 400)
            self.assertFalse(PapJobFila.objects.exists())
            from crm_app.models import AnaliseCreditoHistorico

            AnaliseCreditoHistorico.objects.create(
                usuario=self.vend_credito,
                cpf_consultado=CPF_TESTE,
                telefone_solicitante='',
                status_execucao=AnaliseCreditoHistorico.STATUS_SUCESSO,
            )
            limitado = cliente.post(
                '/api/crm/assistente/executar/',
                {'texto': f'CREDITO {CPF_TESTE}', 'chave_idempotencia': 'limite-1'},
                format='json',
            )
            self.assertEqual(limitado.status_code, 429)
            self.assertFalse(PapJobFila.objects.filter(tipo='analise_credito').exists())

    def test_os_fica_mascarada_na_mensagem_e_no_job(self):
        from crm_app.models import Cliente, Venda

        with tenant_context(self.empresa_a):
            cliente_venda = Cliente.objects.create(
                empresa=self.empresa_a,
                nome_razao_social='Cliente Local',
                cpf_cnpj=CPF_TESTE,
            )
            Venda.objects.create(
                empresa=self.empresa_a,
                cliente=cliente_venda,
                vendedor=self.vend_a,
                ordem_servico='OS998877',
                ativo=True,
            )
        with override_settings(ASSISTENTE_CONSULTAS_PAP_ENABLED=True, ASSISTENTE_CONSULTAS_PAP_TENANTS=[]):
            resp = self._client(self.vend_a, self.empresa_a.slug).post(
                '/api/crm/assistente/executar/',
                {'texto': 'STATUS ONLINE OS998877', 'chave_idempotencia': 'os-1'},
                format='json',
            )
        self.assertEqual(resp.status_code, 202)
        mensagem = AssistenteMensagem.all_objects.get(job_id=resp.data['job_id'], papel=AssistenteMensagem.PAPEL_USER)
        self.assertNotIn('OS998877', mensagem.texto_usuario)
        self.assertIn('***8877', mensagem.texto_usuario)
        job = AssistenteJob.all_objects.get(pk=resp.data['job_id'])
        self.assertEqual(job.parametros_mascarados.get('os'), '***8877')
        self.assertNotIn('OS998877', str(job.parametros_mascarados))
        self.assertNotIn(CPF_TESTE, str(job.parametros_mascarados))

    def test_dedup_em_voo_e_nova_consulta_depois(self):
        with override_settings(ASSISTENTE_CONSULTAS_PAP_ENABLED=True, ASSISTENTE_CONSULTAS_PAP_TENANTS=[]):
            cliente = self._client(self.vend_a, self.empresa_a.slug)
            primeiro = cliente.post(
                '/api/crm/assistente/executar/',
                {'texto': f'STATUS ONLINE {CPF_TESTE}', 'chave_idempotencia': 'dedup-1'},
                format='json',
            )
            segundo = cliente.post(
                '/api/crm/assistente/executar/',
                {'texto': f'STATUS ONLINE {CPF_TESTE}', 'chave_idempotencia': 'dedup-2'},
                format='json',
            )
            self.assertEqual(primeiro.status_code, 202)
            self.assertEqual(segundo.status_code, 202)
            self.assertEqual(primeiro.data['job_id'], segundo.data['job_id'])
            self.assertEqual(PapJobFila.objects.filter(tipo='status_online').count(), 1)
            PapJobFila.objects.filter(assistente_job_id=primeiro.data['job_id']).update(
                status=PapJobFila.STATUS_CONCLUIDO,
            )
            terceiro = cliente.post(
                '/api/crm/assistente/executar/',
                {'texto': f'STATUS ONLINE {CPF_TESTE}', 'chave_idempotencia': 'dedup-3'},
                format='json',
            )
            self.assertEqual(terceiro.status_code, 202)
            self.assertNotEqual(terceiro.data['job_id'], primeiro.data['job_id'])

    def test_teto_concorrencia_429(self):
        with override_settings(
            ASSISTENTE_CONSULTAS_PAP_ENABLED=True,
            ASSISTENTE_CONSULTAS_PAP_TENANTS=[],
            ASSISTENTE_CONSULTAS_PAP_CONCORRENCIA=1,
        ):
            cliente = self._client(self.vend_a, self.empresa_a.slug)
            primeiro = cliente.post(
                '/api/crm/assistente/executar/',
                {'texto': f'STATUS ONLINE {CPF_TESTE}', 'chave_idempotencia': 'cap-1'},
                format='json',
            )
            self.assertEqual(primeiro.status_code, 202)
            segundo = cliente.post(
                '/api/crm/assistente/executar/',
                {'texto': 'STATUS ONLINE 39053344705', 'chave_idempotencia': 'cap-2'},
                format='json',
            )
            self.assertEqual(segundo.status_code, 429)
            self.assertIn('andamento', segundo.data['detail'])

    def test_processador_web_mfa_resultado_e_limpeza(self):
        job_assist = AssistenteJob.objects.create(
            empresa=self.empresa_a,
            usuario=self.vend_a,
            comando='STATUS_ONLINE',
            status=AssistenteJob.STATUS_PENDENTE,
            parametros_mascarados={'documento': '***.***.***-25'},
        )
        from crm_app.services.pap_consulta_web import proteger_documento

        job = enfileirar_job_pap(
            'status_online',
            {
                'empresa_id': self.empresa_a.pk,
                'usuario_id': self.vend_a.pk,
                'cpf': proteger_documento(CPF_TESTE),
                'cpf_mascarado': '***.***.***-25',
                'documento_hash': 'abc',
            },
            empresa=self.empresa_a,
            canal_retorno=PapJobFila.CANAL_WEB_ASSISTENTE,
            assistente_job=job_assist,
            solicitado_por=self.vend_a,
            nao_reenfileirar_automaticamente=True,
            max_tentativas=1,
        )
        visto = {}

        def _fake_status(telefone, cpf, os_filtro=None, run_id=None):
            from crm_app.models import SessaoWhatsapp
            from crm_app.pap_mfa_aviso import publicar_aviso_mfa
            from crm_app.services.pap_saida_consulta import card_pedidos, saida_atual

            visto['telefone'] = telefone
            visto['cpf'] = cpf
            visto['sessoes'] = SessaoWhatsapp.objects.count()
            publicar_aviso_mfa('TTTESTE', '')
            atual = PapJobFila.objects.get(pk=job.pk)
            visto['etapa'] = atual.etapa_atual
            visto['mfa'] = atual.mfa_expira_em
            saida_atual().concluir(card_pedidos(
                'Status online',
                [{'numero_os': '9988', 'status': 'Em instalacao', 'data_hora': 'hoje', 'plano': 'Fibra'}],
                sem_resultado=False,
            ))

        with patch('crm_app.whatsapp_service.WhatsAppService') as whats:
            with patch('crm_app.services.pap_operadora_guard.bloqueio_por_documento', return_value=''):
                with patch(
                    'crm_app.whatsapp_webhook_handler._executar_consulta_status_online_background',
                    side_effect=_fake_status,
                ):
                    ok = processar_job(job)
        self.assertTrue(ok)
        whats.assert_not_called()
        self.assertEqual(visto['telefone'], f'web-{self.vend_a.pk}')
        self.assertEqual(visto['cpf'], CPF_TESTE)
        self.assertEqual(visto['etapa'], 'AGUARDANDO_MFA')
        self.assertIsNotNone(visto['mfa'])
        job.refresh_from_db()
        self.assertEqual(job.status, PapJobFila.STATUS_CONCLUIDO)
        self.assertNotIn('cpf', job.payload)
        self.assertNotIn(CPF_TESTE, str(job.payload))
        self.assertNotIn(CPF_TESTE, str(job.resultado_json))
        job_assist.refresh_from_db()
        self.assertEqual(job_assist.status, AssistenteJob.STATUS_CONCLUIDO)
        self.assertEqual(job_assist.resultado.get('titulo'), 'Status online')

    def test_processador_apaga_cpf_na_excecao(self):
        from crm_app.services.pap_consulta_web import proteger_documento

        job = enfileirar_job_pap(
            'consulta_pedido',
            {
                'empresa_id': self.empresa_a.pk,
                'usuario_id': self.vend_a.pk,
                'cpf': proteger_documento(CPF_TESTE),
            },
            empresa=self.empresa_a,
            canal_retorno=PapJobFila.CANAL_WEB_ASSISTENTE,
            nao_reenfileirar_automaticamente=True,
            max_tentativas=1,
        )

        def _boom(*_args, **_kwargs):
            raise RuntimeError('falha interna')

        with patch('crm_app.services.pap_operadora_guard.bloqueio_por_documento', return_value=''):
            with patch(
                'crm_app.whatsapp_webhook_handler._executar_consulta_pedido_background',
                side_effect=_boom,
            ):
                ok = processar_job(job)
        self.assertFalse(ok)
        job.refresh_from_db()
        self.assertEqual(job.status, PapJobFila.STATUS_ERRO)
        self.assertNotIn('cpf', job.payload)
        self.assertNotIn(CPF_TESTE, job.erro)
        self.assertNotIn('Traceback', job.erro)

    def test_regressao_whatsapp_chama_handler_legado(self):
        job = enfileirar_job_pap(
            'status_online',
            {
                'empresa_id': self.empresa_a.pk,
                'telefone': '31999990000',
                'cpf': CPF_TESTE,
            },
            telefone='31999990000',
            empresa=self.empresa_a,
            canal_retorno=PapJobFila.CANAL_WHATSAPP,
        )
        with patch(
            'crm_app.whatsapp_webhook_handler._executar_consulta_status_online_background',
        ) as handler:
            with patch('crm_app.services.pap_operadora_guard.bloqueio_por_documento', return_value=''):
                ok = processar_job(job)
        self.assertTrue(ok)
        handler.assert_called_once()
        self.assertEqual(handler.call_args.args[0], '31999990000')
        job.refresh_from_db()
        self.assertIn('cpf', job.payload)
