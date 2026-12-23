"""Testes de paginação opt-in em catálogos, paginação server-side de usuários e permissões não-admin."""
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase
from rest_framework.test import APIClient

from crm_app.models import CidadeOfertaEspecial, Operadora, Plano, StatusCRM
from tenants.models import Empresa
from usuarios.models import Perfil


class GovernancaPaginacaoPermissoesTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.empresa = Empresa.objects.filter(slug='matriz-fhub').first() or Empresa.objects.create(
            slug='matriz-fhub',
            nome='Matriz QA',
            ativo=True,
        )
        self.admin = User.objects.create_superuser(
            username='gov_admin_qa',
            email='gov_admin_qa@example.com',
            password='x',
            empresa=self.empresa,
        )
        perfil_sup, _ = Perfil.objects.get_or_create(nome='Supervisor')
        grupo_sup, _ = Group.objects.get_or_create(name='Supervisor')
        self.supervisor = User.objects.create_user(
            username='gov_sup_qa',
            first_name='Ana',
            last_name='Supervisora',
            email='gov_sup_qa@example.com',
            password='x',
            empresa=self.empresa,
            perfil=perfil_sup,
        )
        self.supervisor.groups.add(grupo_sup)

        for i in range(4):
            User.objects.create_user(
                username=f'gov_vend_qa_{i}',
                first_name=f'Vendedor{i}',
                last_name='Teste',
                email=f'gov_vend_{i}@example.com',
                password='x',
                empresa=self.empresa,
                is_active=(i != 3),
            )

        self.operadora = Operadora.objects.create(nome='Operadora QA OptIn', ativo=True)
        for i in range(4):
            Plano.objects.create(
                nome=f'Plano OptIn {i}',
                valor=Decimal('99.90') + i,
                operadora=self.operadora,
                ativo=True,
            )
        StatusCRM.objects.create(nome='Status QA OptIn', tipo='Esteira')
        for i in range(3):
            CidadeOfertaEspecial.objects.create(
                uf='SP',
                municipio=f'Cidade QA {i}',
                ativo=True,
            )

        self.hdr = {'HTTP_HOST': '127.0.0.1', 'HTTP_X_TENANT_SLUG': self.empresa.slug}

    def test_catalogos_retornam_lista_completa_por_padrao_e_paginam_em_opt_in(self):
        client = APIClient()
        client.force_authenticate(user=self.admin)

        # Sem ?page= -> lista completa (não trunca selects/dropdowns)
        resp_full = client.get('/api/crm/planos/', **self.hdr)
        self.assertEqual(resp_full.status_code, 200)
        self.assertIsInstance(resp_full.json(), list)
        self.assertGreaterEqual(len(resp_full.json()), 4)

        # Com ?page=1&page_size=2 -> paginação opt-in
        resp_pag = client.get('/api/crm/planos/?page=1&page_size=2', **self.hdr)
        self.assertEqual(resp_pag.status_code, 200)
        body = resp_pag.json()
        self.assertIn('results', body)
        self.assertEqual(len(body['results']), 2)
        self.assertGreaterEqual(body['count'], 4)

        # Cidades oferta especial: lista completa vs opt-in
        resp_cid_full = client.get('/api/crm/cidades-oferta-especial/', **self.hdr)
        self.assertEqual(resp_cid_full.status_code, 200)
        self.assertIsInstance(resp_cid_full.json(), list)

        resp_cid_pag = client.get('/api/crm/cidades-oferta-especial/?page=1&page_size=2', **self.hdr)
        self.assertEqual(resp_cid_pag.status_code, 200)
        self.assertEqual(len(resp_cid_pag.json()['results']), 2)

        # Permissões: lista completa vs opt-in
        resp_perm_full = client.get('/api/permissoes/', **self.hdr)
        self.assertEqual(resp_perm_full.status_code, 200)
        self.assertIsInstance(resp_perm_full.json(), list)

        resp_perm_pag = client.get('/api/permissoes/?page=1&page_size=5', **self.hdr)
        self.assertEqual(resp_perm_pag.status_code, 200)
        self.assertEqual(len(resp_perm_pag.json()['results']), 5)

    def test_usuarios_paginacao_server_side_e_filtros(self):
        client = APIClient()
        client.force_authenticate(user=self.admin)

        resp = client.get('/api/usuarios/?page=1&page_size=2&search=gov_vend_qa&is_active=true', **self.hdr)
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body['count'], 3)
        self.assertEqual(len(body['results']), 2)
        self.assertIsNotNone(body['next'])

        resp_todos = client.get('/api/usuarios/?page=1&page_size=10&search=gov_vend_qa', **self.hdr)
        self.assertEqual(resp_todos.status_code, 200)
        self.assertEqual(resp_todos.json()['count'], 4)

    def test_supervisor_nao_admin_acessa_usuarios_e_cadastros_sem_403(self):
        client = APIClient()
        client.force_authenticate(user=self.supervisor)

        for rota in (
            '/api/usuarios/?page=1&page_size=10',
            '/api/crm/planos/',
            '/api/crm/status/',
            '/api/crm/motivos-pendencia/',
            '/api/crm/status-agendamento/',
        ):
            resp = client.get(rota, **self.hdr)
            self.assertEqual(resp.status_code, 200, f'Esperava 200 em {rota}, veio {resp.status_code}')
