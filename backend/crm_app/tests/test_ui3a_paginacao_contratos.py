"""Testes da Onda UI-3A: paginação opt-in e busca em Conhecimento IA, Bônus M10, Boas-vindas e Presença."""
from datetime import date
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from crm_app.models import (
    DocumentoConhecimentoIA,
    SafraM10,
    UrlConhecimentoIA,
)
from presenca.models import Presenca
from tenants.models import Empresa


class Ui3aPaginacaoContratosTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.empresa = Empresa.objects.filter(slug='matriz-fhub').first() or Empresa.objects.create(
            slug='matriz-fhub',
            nome='Matriz QA',
            ativo=True,
        )
        self.admin = User.objects.create_superuser(
            username='ui3a_admin_qa',
            email='ui3a_admin_qa@example.com',
            password='x',
            empresa=self.empresa,
            participa_controle_presenca=True,
        )
        self.colab = User.objects.create_user(
            username='ui3a_colab_qa',
            first_name='Carla',
            last_name='Equipe',
            email='ui3a_colab_qa@example.com',
            password='x',
            empresa=self.empresa,
            supervisor=self.admin,
            participa_controle_presenca=True,
        )
        for i in range(4):
            DocumentoConhecimentoIA.objects.create(
                titulo=f'Manual Fibra {i}',
                nome_original=f'manual_{i}.pdf',
                tipo='PDF',
                ativo=(i != 3),
                conteudo_extraido='Texto extraído' if i < 2 else '',
                usuario=self.admin,
            )
            UrlConhecimentoIA.objects.create(
                titulo=f'Portal Ajuda {i}',
                url=f'https://exemplo.fhub.local/doc/{i}',
                ativo=True,
                conteudo_extraido='Conteúdo URL' if i < 2 else '',
                usuario=self.admin,
            )
        for i in range(3):
            Presenca.objects.create(
                colaborador=self.colab,
                data=date(2026, 12, 10 + i),
                status=True,
                lancado_por=self.admin,
            )
        self.safra = SafraM10.objects.create(mes_referencia=date(2026, 12, 1))
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)
        self.hdr = {'HTTP_HOST': '127.0.0.1', 'HTTP_X_TENANT_SLUG': self.empresa.slug}

    def test_conhecimento_ia_docs_e_urls_busca_e_paginacao_opt_in(self):
        # Sem ?page= -> lista completa retrocompatível
        r_full = self.client.get('/api/crm/conhecimento-ia/list/', **self.hdr)
        self.assertEqual(r_full.status_code, 200)
        self.assertEqual(len(r_full.json()['resultados']), 4)

        # Com ?page=1&page_size=2&q=Manual -> paginado
        r_pag = self.client.get('/api/crm/conhecimento-ia/list/?page=1&page_size=2&q=Manual', **self.hdr)
        self.assertEqual(r_pag.status_code, 200)
        body = r_pag.json()
        self.assertEqual(body['total'], 4)
        self.assertEqual(body['total_pages'], 2)
        self.assertEqual(len(body['resultados']), 2)

        # URLs opt-in
        r_url = self.client.get('/api/crm/conhecimento-ia/urls/?page=2&page_size=2', **self.hdr)
        self.assertEqual(r_url.status_code, 200)
        self.assertEqual(r_url.json()['page'], 2)
        self.assertEqual(len(r_url.json()['resultados']), 2)

    def test_bonus_m10_clamp_e_fpd_opt_in(self):
        r_m10 = self.client.get(
            f'/api/bonus-m10/dashboard-m10/?safra={self.safra.id}&page=abc&page_size=999',
            **self.hdr,
        )
        self.assertEqual(r_m10.status_code, 200)
        data = r_m10.json()
        self.assertEqual(data['page'], 1)
        self.assertEqual(data['page_size'], 100)

        r_fpd = self.client.get('/api/bonus-m10/dashboard-fpd/?page=1&page_size=10', **self.hdr)
        self.assertEqual(r_fpd.status_code, 200)
        self.assertEqual(r_fpd.json()['page'], 1)

    def test_presenca_opt_in_e_filtro_colaborador(self):
        # Sem ?page= -> lista completa (não trunca selects)
        r_todos = self.client.get('/api/presenca/todos-usuarios/', **self.hdr)
        self.assertEqual(r_todos.status_code, 200)
        self.assertIsInstance(r_todos.json(), list)
        self.assertGreaterEqual(len(r_todos.json()), 2)

        # Com ?page=1&page_size=1 -> paginado
        r_todos_pag = self.client.get('/api/presenca/todos-usuarios/?page=1&page_size=1', **self.hdr)
        self.assertEqual(r_todos_pag.status_code, 200)
        self.assertEqual(len(r_todos_pag.json()['results']), 1)

        # Registros filtrados por colaborador com paginação opt-in
        r_reg = self.client.get(
            f'/api/presenca/registros/?colaborador={self.colab.id}&page=1&page_size=2',
            **self.hdr,
        )
        self.assertEqual(r_reg.status_code, 200)
        reg_body = r_reg.json()
        self.assertEqual(reg_body['count'], 3)
        self.assertEqual(len(reg_body['results']), 2)
