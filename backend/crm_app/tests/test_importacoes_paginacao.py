"""Testes de paginação segura, clamp de limit e isolamento por tenant nos logs de importação."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from crm_app.models import LogImportacaoOSAB
from tenants.models import Empresa


class ImportacoesPaginacaoTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.empresa = Empresa.objects.filter(slug='matriz-fhub').first() or Empresa.objects.create(
            slug='matriz-fhub',
            nome='Matriz QA',
            ativo=True,
        )
        self.outra_empresa = Empresa.objects.create(
            slug='filial-isolada-qa',
            nome='Filial Isolada QA',
            ativo=True,
        )
        self.user = User.objects.create_superuser(
            username='imp_pag_qa',
            email='imp_pag_qa@example.com',
            password='x',
            empresa=self.empresa,
        )
        LogImportacaoOSAB.objects.create(
            empresa=self.empresa,
            usuario=self.user,
            nome_arquivo='osab_matriz_ok.xlsx',
            status='SUCESSO',
        )
        LogImportacaoOSAB.objects.create(
            empresa=self.outra_empresa,
            usuario=self.user,
            nome_arquivo='osab_outra_empresa.xlsx',
            status='SUCESSO',
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.hdr = {'HTTP_HOST': '127.0.0.1', 'HTTP_X_TENANT_SLUG': self.empresa.slug}

    def test_logs_osab_clamp_paginacao_filtros_e_tenant(self):
        resp = self.client.get(
            '/api/crm/logs-osab/?page=abc&limit=9999&status=SUCESSO&search=matriz',
            **self.hdr,
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data['limit'], 100)
        self.assertEqual(data['page'], 1)
        self.assertGreaterEqual(data['total_pages'], 1)
        self.assertEqual(data['total'], 1)
        nomes = [item['nome_arquivo'] for item in data['logs']]
        self.assertEqual(nomes, ['osab_matriz_ok.xlsx'])

    def test_logs_fpd_clamp_paginacao_e_parametros_invalidos(self):
        resp = self.client.get(
            '/api/bonus-m10/logs-importacao-fpd/?page=-3&limit=9999&search=teste',
            **self.hdr,
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data['limit'], 200)
        self.assertEqual(data['page'], 1)
        self.assertGreaterEqual(data['total_pages'], 1)

    def test_importacoes_fpd_clamp_paginacao_e_parametros_invalidos(self):
        resp = self.client.get(
            '/api/bonus-m10/importacoes-fpd/?page=abc&limit=9999',
            **self.hdr,
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data['limit'], 200)
        self.assertEqual(data['pagina'], 1)
