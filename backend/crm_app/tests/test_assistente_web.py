"""Isolamento, RBAC, parser, limite e máscara do assistente web."""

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
from crm_app.models import Cliente, Venda
from crm_app.services.assistente.executor import processar_job
from crm_app.services.assistente.mascaras import mascarar_cpf, mascarar_texto
from crm_app.services.assistente.parser import parsear
from tenants.models import Empresa
from tenants.utils import tenant_context
from usuarios.models import Perfil, Usuario


@override_settings(ASSISTENTE_LIMITE_POR_MINUTO=30)
class AssistenteWebTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.empresa_a = Empresa.objects.create(nome='Assist Alfa', slug='assist-alfa', ativo=True)
        cls.empresa_b = Empresa.objects.create(nome='Assist Beta', slug='assist-beta', ativo=True)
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
        perfil_dir, _ = Perfil.objects.get_or_create(cod_perfil='DIR_ASSIST', defaults={'nome': 'Diretoria'})
        perfil_vend, _ = Perfil.objects.get_or_create(cod_perfil='VEND_ASSIST', defaults={'nome': 'Vendedor'})
        grupo_dir, _ = Group.objects.get_or_create(name='Diretoria')
        cls.admin_a = Usuario.objects.create_user(
            username='admin_assist_a',
            password='SenhaSegura123',
            perfil=perfil_dir,
            empresa=cls.empresa_a,
        )
        cls.admin_a.groups.add(grupo_dir)
        cls.vend_a = Usuario.objects.create_user(
            username='vend_assist_a',
            password='SenhaSegura123',
            perfil=perfil_vend,
            empresa=cls.empresa_a,
        )
        cls.vend_b = Usuario.objects.create_user(
            username='vend_assist_b',
            password='SenhaSegura123',
            perfil=perfil_vend,
            empresa=cls.empresa_b,
        )

    def setUp(self):
        cache.clear()

    def _client(self, user, slug: str) -> APIClient:
        client = APIClient()
        client.force_authenticate(user=user)
        client.defaults['HTTP_X_TENANT_SLUG'] = slug
        return client

    def test_parser_menu_argumentos_e_invalido(self):
        menu = parsear('menu')
        self.assertEqual(menu.codigo, 'MENU')
        dfv = parsear('DFV 30140-071')
        self.assertEqual(dfv.codigo, 'DFV')
        self.assertIn('30140', dfv.argumento)
        credito = parsear('CRÉDITO 123.456.789-01')
        self.assertEqual(credito.codigo, 'CREDITO')
        apoia = parsear('APOIA fibra')
        self.assertEqual(apoia.codigo, 'APOIA')
        self.assertEqual(apoia.argumento, 'fibra')
        invalido = parsear('XYZABC')
        self.assertTrue(invalido.desconhecido)

    def test_mascara_cpf(self):
        self.assertEqual(mascarar_cpf('52998224725'), '***.***.***-25')
        self.assertNotIn('52998224725', mascarar_texto('consultar 529.982.247-25'))

    def test_catalogo_esconde_comissao_do_vendedor(self):
        resp = self._client(self.vend_a, self.empresa_a.slug).get('/api/crm/assistente/catalogo/')
        self.assertEqual(resp.status_code, 200)
        codigos = {item['codigo'] for item in resp.data['comandos']}
        self.assertIn('DFV', codigos)
        self.assertIn('VENDER', codigos)
        self.assertNotIn('COMISSAO', codigos)
        vender = next(item for item in resp.data['comandos'] if item['codigo'] == 'VENDER')
        self.assertEqual(vender['status'], 'em_breve')

    def test_rbac_comissao_403(self):
        resp = self._client(self.vend_a, self.empresa_a.slug).post(
            '/api/crm/assistente/executar/',
            {'texto': 'COMISSAO'},
            format='json',
        )
        self.assertEqual(resp.status_code, 403)

    def test_menu_sincrono(self):
        resp = self._client(self.vend_a, self.empresa_a.slug).post(
            '/api/crm/assistente/executar/',
            {'texto': 'MENU'},
            format='json',
        )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['modo'], 'SYNC')
        self.assertEqual(resp.data['resposta']['titulo'], 'Menu do assistente')

    def test_comando_invalido(self):
        resp = self._client(self.vend_a, self.empresa_a.slug).post(
            '/api/crm/assistente/executar/',
            {'texto': 'XYZABC'},
            format='json',
        )
        self.assertEqual(resp.status_code, 400)

    @override_settings(ASSISTENTE_LIMITE_POR_MINUTO=1)
    def test_rate_limit_429(self):
        client = self._client(self.vend_a, self.empresa_a.slug)
        primeiro = client.post('/api/crm/assistente/executar/', {'texto': 'MENU'}, format='json')
        self.assertEqual(primeiro.status_code, 200)
        segundo = client.post('/api/crm/assistente/executar/', {'texto': 'MENU'}, format='json')
        self.assertEqual(segundo.status_code, 429)

    def test_async_enfileira_sem_playwright(self):
        with patch('crm_app.tasks_celery.processar_assistente_job.delay') as delay:
            delay.return_value.id = 'task-assist-1'
            with patch('crm_app.services.dfv_powerbi_service.consultar_fachadas_por_cep') as consulta:
                resp = self._client(self.vend_a, self.empresa_a.slug).post(
                    '/api/crm/assistente/executar/',
                    {'texto': 'DFV 30140071'},
                    format='json',
                )
                consulta.assert_not_called()
        self.assertEqual(resp.status_code, 202)
        self.assertEqual(resp.data['modo'], 'ASYNC')
        delay.assert_called_once()
        job = AssistenteJob.all_objects.get(pk=resp.data['job_id'])
        self.assertEqual(job.status, AssistenteJob.STATUS_PENDENTE)
        self.assertEqual(job.task_id, 'task-assist-1')

    def test_isolamento_job_e_historico(self):
        with tenant_context(self.empresa_b):
            job = AssistenteJob.objects.create(
                empresa=self.empresa_b,
                usuario=self.vend_b,
                comando='DFV',
                status=AssistenteJob.STATUS_CONCLUIDO,
                parametros_mascarados={'argumento': '30140071'},
                resultado={'titulo': 'segredo-beta'},
            )
            AssistenteMensagem.objects.create(
                empresa=self.empresa_b,
                usuario=self.vend_b,
                papel=AssistenteMensagem.PAPEL_USER,
                comando='DFV',
                texto_usuario='segredo-beta',
            )
        client_a = self._client(self.vend_a, self.empresa_a.slug)
        job_resp = client_a.get(f'/api/crm/assistente/jobs/{job.id}/')
        self.assertEqual(job_resp.status_code, 404)
        hist = client_a.get('/api/crm/assistente/historico/')
        self.assertEqual(hist.status_code, 200)
        textos = ' '.join(item.get('texto') or '' for item in hist.data['itens'])
        self.assertNotIn('segredo-beta', textos)

    def test_cpf_nao_aparece_em_log_nem_historico(self):
        cpf = '52998224725'
        with self.assertLogs('crm_app.services.assistente.executor', level='INFO') as capturado:
            resp = self._client(self.vend_a, self.empresa_a.slug).post(
                '/api/crm/assistente/executar/',
                {'texto': f'STATUS {cpf}'},
                format='json',
            )
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(capturado.output)
        self.assertNotIn(cpf, '\n'.join(capturado.output))
        with tenant_context(self.empresa_a):
            gravado = AssistenteMensagem.objects.filter(usuario=self.vend_a, papel='USER').latest('id')
        self.assertNotIn(cpf, gravado.texto_usuario)
        self.assertIn('***', gravado.texto_usuario)

    def test_vendedor_nao_ve_venda_de_outro(self):
        with tenant_context(self.empresa_a):
            cliente = Cliente.objects.create(
                cpf_cnpj='39053344705',
                nome_razao_social='Cliente de outro vendedor',
            )
            Venda.objects.create(
                vendedor=self.admin_a,
                cliente=cliente,
                ordem_servico='OS-OUTRO-1',
                pedido_pap='PED-OUTRO-1',
            )
        resp = self._client(self.vend_a, self.empresa_a.slug).post(
            '/api/crm/assistente/executar/',
            {'texto': 'STATUS OS-OUTRO-1'},
            format='json',
        )
        self.assertEqual(resp.status_code, 200)
        corpo = str(resp.data)
        self.assertNotIn('OS-OUTRO-1', corpo)
        self.assertNotIn('Cliente de outro vendedor', corpo)

    def test_job_apaga_parametros_no_erro(self):
        with tenant_context(self.empresa_a):
            job = AssistenteJob.objects.create(
                empresa=self.empresa_a,
                usuario=self.vend_a,
                comando='COMANDO_INEXISTENTE',
                status=AssistenteJob.STATUS_PENDENTE,
                parametros_execucao={'argumento': '52998224725'},
                parametros_mascarados={'argumento': '***.***.***-25'},
            )
        processar_job(job.id)
        job.refresh_from_db()
        self.assertEqual(job.status, AssistenteJob.STATUS_ERRO)
        self.assertEqual(job.parametros_execucao, {})
        self.assertNotIn('52998224725', job.erro_msg)
        self.assertNotIn('Traceback', job.erro_msg)
