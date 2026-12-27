"""Download do Apoia e link público de confirmação."""

from __future__ import annotations

import hashlib
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import Group
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from billing.models import Assinatura
from billing.services import obter_plano_padrao
from crm_app.assistente_models import ConfirmacaoClienteLink
from crm_app.models import FhubApoia
from tenants.models import Empresa
from tenants.utils import tenant_context
from usuarios.models import Perfil, Usuario


class AssistenteFase2Tests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.empresa_a = Empresa.objects.create(nome='Fase Alfa', slug='fase-alfa', ativo=True)
        cls.empresa_b = Empresa.objects.create(nome='Fase Beta', slug='fase-beta', ativo=True)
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
        perfil_dir, _ = Perfil.objects.get_or_create(cod_perfil='DIR_F2', defaults={'nome': 'Diretoria'})
        perfil_vend, _ = Perfil.objects.get_or_create(cod_perfil='VEND_F2', defaults={'nome': 'Vendedor'})
        grupo_dir, _ = Group.objects.get_or_create(name='Diretoria')
        cls.admin_a = Usuario.objects.create_user(
            username='admin_fase2_a',
            password='SenhaSegura123',
            perfil=perfil_dir,
            empresa=cls.empresa_a,
        )
        cls.admin_a.groups.add(grupo_dir)
        cls.vend_a = Usuario.objects.create_user(
            username='vend_fase2_a',
            password='SenhaSegura123',
            perfil=perfil_vend,
            empresa=cls.empresa_a,
        )
        cls.vend_a2 = Usuario.objects.create_user(
            username='vend_fase2_a2',
            password='SenhaSegura123',
            perfil=perfil_vend,
            empresa=cls.empresa_a,
        )
        cls.vend_b = Usuario.objects.create_user(
            username='vend_fase2_b',
            password='SenhaSegura123',
            perfil=perfil_vend,
            empresa=cls.empresa_b,
        )
        with tenant_context(cls.empresa_a):
            cls.arquivo_a = FhubApoia.objects.create(
                empresa=cls.empresa_a,
                arquivo=SimpleUploadedFile('manual-fibra.pdf', b'%PDF-fase2', content_type='application/pdf'),
                nome_original='manual fibra.pdf',
                tipo_arquivo='PDF',
                tamanho_bytes=10,
                titulo='Manual Fibra',
                ativo=True,
            )
        with tenant_context(cls.empresa_b):
            cls.arquivo_b = FhubApoia.objects.create(
                empresa=cls.empresa_b,
                arquivo=SimpleUploadedFile('segredo.pdf', b'%PDF-beta', content_type='application/pdf'),
                nome_original='segredo.pdf',
                tipo_arquivo='PDF',
                tamanho_bytes=9,
                titulo='Segredo Beta',
                ativo=True,
            )

    def setUp(self):
        cache.clear()

    def _client(self, user, slug: str) -> APIClient:
        client = APIClient()
        client.force_authenticate(user=user)
        client.defaults['HTTP_X_TENANT_SLUG'] = slug
        return client

    def _criar_link(self, user=None) -> tuple[APIClient, dict]:
        client = self._client(user or self.vend_a, self.empresa_a.slug)
        resp = client.post(
            '/api/crm/assistente/confirmacoes/',
            {'resumo_exibicao': {'plano': 'Fibra 500', 'valor': 'R$ 99,90', 'endereco_parcial': 'Rua A, Centro'}},
            format='json',
        )
        self.assertEqual(resp.status_code, 201)
        return client, resp.data

    def _token(self, dados: dict) -> str:
        caminho = str(dados['url_publica'])
        return caminho.rsplit('/', 1)[-1]

    def test_apoia_download_tenant_e_headers(self):
        resp = self._client(self.vend_a, self.empresa_a.slug).get(
            f'/api/crm/assistente/apoia/{self.arquivo_a.id}/download/',
        )
        self.assertEqual(resp.status_code, 200)
        self.assertIn('attachment', resp['Content-Disposition'])
        self.assertIn('manual', resp['Content-Disposition'])
        self.assertEqual(resp['X-Content-Type-Options'], 'nosniff')
        self.assertEqual(resp['Cache-Control'], 'private, no-store')
        self.assertEqual(b''.join(resp.streaming_content), b'%PDF-fase2')

    def test_apoia_cross_tenant_404(self):
        resp = self._client(self.vend_a, self.empresa_a.slug).get(
            f'/api/crm/assistente/apoia/{self.arquivo_b.id}/download/',
        )
        self.assertEqual(resp.status_code, 404)

    def test_apoia_outro_tenant_403(self):
        resp = self._client(self.vend_a, self.empresa_b.slug).get(
            f'/api/crm/assistente/apoia/{self.arquivo_b.id}/download/',
        )
        self.assertEqual(resp.status_code, 403)

    def test_apoia_sem_auth_401(self):
        client = APIClient()
        client.defaults['HTTP_X_TENANT_SLUG'] = self.empresa_a.slug
        resp = client.get(f'/api/crm/assistente/apoia/{self.arquivo_a.id}/download/')
        self.assertEqual(resp.status_code, 401)

    def test_token_salvo_apenas_como_hash(self):
        _client, dados = self._criar_link()
        token = self._token(dados)
        link = ConfirmacaoClienteLink.all_objects.get(pk=dados['id'])
        self.assertEqual(link.token_hash, hashlib.sha256(token.encode('utf-8')).hexdigest())
        self.assertNotEqual(link.token_hash, token)
        self.assertNotIn('token_hash', dados)
        listagem = self._client(self.vend_a, self.empresa_a.slug).get('/api/crm/assistente/confirmacoes/')
        self.assertEqual(listagem.status_code, 200)
        self.assertNotIn('token_hash', str(listagem.data))
        self.assertNotIn(token, str(listagem.data))

    def test_get_publico_nao_altera_status(self):
        _client, dados = self._criar_link()
        token = self._token(dados)
        publico = APIClient()
        resp = publico.get(f'/api/crm/publico/confirmacao/{token}/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['status'], 'PENDENTE')
        self.assertEqual(resp.data['protocolo'], dados['protocolo'])
        link = ConfirmacaoClienteLink.all_objects.get(pk=dados['id'])
        self.assertEqual(link.status, ConfirmacaoClienteLink.STATUS_PENDENTE)
        self.assertIsNone(link.respondido_em)

    def test_confirmar_atomico_segunda_chamada_409(self):
        _client, dados = self._criar_link()
        token = self._token(dados)
        publico = APIClient()
        primeira = publico.post(
            f'/api/crm/publico/confirmacao/{token}/responder/',
            {'acao': 'CONFIRMAR'},
            format='json',
        )
        self.assertEqual(primeira.status_code, 200)
        self.assertEqual(primeira.data['status'], 'CONFIRMADO')
        segunda = publico.post(
            f'/api/crm/publico/confirmacao/{token}/responder/',
            {'acao': 'CONFIRMAR'},
            format='json',
        )
        self.assertEqual(segunda.status_code, 409)

    def test_link_expirado_410(self):
        _client, dados = self._criar_link()
        token = self._token(dados)
        ConfirmacaoClienteLink.all_objects.filter(pk=dados['id']).update(
            expira_em=timezone.now() - timedelta(minutes=1),
        )
        publico = APIClient()
        consulta = publico.get(f'/api/crm/publico/confirmacao/{token}/')
        self.assertEqual(consulta.status_code, 200)
        self.assertEqual(consulta.data['status'], 'EXPIRADO')
        resposta = publico.post(
            f'/api/crm/publico/confirmacao/{token}/responder/',
            {'acao': 'CONFIRMAR'},
            format='json',
        )
        self.assertEqual(resposta.status_code, 410)

    def test_token_invalido_404_generico(self):
        resp = APIClient().get('/api/crm/publico/confirmacao/token-inexistente/')
        self.assertEqual(resp.status_code, 404)
        self.assertEqual(resp.data['detail'], 'Link não encontrado.')

    def test_resumo_recusa_pii(self):
        resp = self._client(self.vend_a, self.empresa_a.slug).post(
            '/api/crm/assistente/confirmacoes/',
            {'resumo_exibicao': {'plano': 'Fibra', 'cpf': '52998224725'}},
            format='json',
        )
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(ConfirmacaoClienteLink.all_objects.filter(empresa=self.empresa_a).count(), 0)

    @override_settings(CONFIRMACAO_PUBLICA_LIMITE=1)
    def test_rate_limit_publico_429(self):
        _client, dados = self._criar_link()
        token = self._token(dados)
        publico = APIClient()
        primeira = publico.get(f'/api/crm/publico/confirmacao/{token}/')
        self.assertEqual(primeira.status_code, 200)
        segunda = publico.get(f'/api/crm/publico/confirmacao/{token}/')
        self.assertEqual(segunda.status_code, 429)

    def test_idor_listagem_autenticada(self):
        _client, dados = self._criar_link(self.vend_a)
        outro = self._client(self.vend_a2, self.empresa_a.slug).get(
            f'/api/crm/assistente/confirmacoes/{dados["id"]}/',
        )
        self.assertEqual(outro.status_code, 404)
        lista = self._client(self.vend_a2, self.empresa_a.slug).get('/api/crm/assistente/confirmacoes/')
        ids = [item['id'] for item in lista.data['itens']]
        self.assertNotIn(dados['id'], ids)
        gestao = self._client(self.admin_a, self.empresa_a.slug).get(
            f'/api/crm/assistente/confirmacoes/{dados["id"]}/',
        )
        self.assertEqual(gestao.status_code, 200)

    def test_recusar_publico(self):
        _client, dados = self._criar_link()
        token = self._token(dados)
        resp = APIClient().post(
            f'/api/crm/publico/confirmacao/{token}/responder/',
            {'acao': 'RECUSAR', 'motivo': 'Quero outro plano'},
            format='json',
        )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['status'], 'RECUSADO')

    def test_download_r2_nao_expoe_url(self):
        with tenant_context(self.empresa_a):
            arquivo = FhubApoia.objects.create(
                empresa=self.empresa_a,
                arquivo=SimpleUploadedFile('vazio.pdf', b'', content_type='application/pdf'),
                nome_original='remoto.pdf',
                tipo_arquivo='PDF',
                tamanho_bytes=4,
                titulo='Remoto',
                ativo=True,
                url_externa='https://r2.example.invalid/objeto',
            )
            arquivo.arquivo.delete(save=True)

        class _Remoto:
            status_code = 200
            headers = {'Content-Type': 'application/pdf', 'Content-Length': '4'}

            def iter_content(self, chunk_size: int = 0):
                del chunk_size
                yield b'data'

            def close(self) -> None:
                return None

        with override_settings(CLOUDFLARE_R2_PUBLIC_URL='https://r2.example.invalid'):
            with patch(
                'crm_app.services.assistente.apoia_download.socket.getaddrinfo',
                return_value=[(None, None, None, None, ('1.1.1.1', 443))],
            ):
                with patch('crm_app.services.assistente.apoia_download.requests.get', return_value=_Remoto()) as remoto:
                    resp = self._client(self.vend_a, self.empresa_a.slug).get(
                        f'/api/crm/assistente/apoia/{arquivo.id}/download/',
                    )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(b''.join(resp.streaming_content), b'data')
        self.assertNotIn('r2.example', str(resp.items()))
        remoto.assert_called_once()
