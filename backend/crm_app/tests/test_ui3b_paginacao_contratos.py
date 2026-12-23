from datetime import date, time
from unittest.mock import patch

from django.contrib.auth.models import Group
from django.test import TestCase
from rest_framework.test import APIClient

from crm_app.models import (
    AnteciparInstalacaoSolicitacao,
    CdoiSolicitacao,
    Comunicado,
)
from tenants.testing import ativar_empresa_matriz
from tenants.utils import tenant_context
from usuarios.models import Usuario


class Ui3bPaginacaoContratosTests(TestCase):
    def setUp(self):
        self.empresa = ativar_empresa_matriz()
        self.client = APIClient()
        with tenant_context(self.empresa):
            grupo_dir, _ = Group.objects.get_or_create(name="Diretoria")
            self.user = Usuario.objects.create_user(
                username="dir_ui3b",
                email="dir_ui3b@fhub.local",
                password="Ui3b!Password2026",
                empresa=self.empresa,
                is_superuser=True,
                is_staff=True,
            )
            self.user.groups.add(grupo_dir)
        self.client.force_authenticate(user=self.user)
        self.headers = {"HTTP_HOST": "127.0.0.1", "HTTP_X_TENANT_SLUG": self.empresa.slug}

    def test_comunicados_busca_e_paginacao_opt_in(self):
        with tenant_context(self.empresa):
            for i in range(4):
                Comunicado.objects.create(
                    titulo=f"Aviso {'Urgente' if i == 0 else 'Geral'} {i}",
                    mensagem="Conteúdo de teste",
                    data_programada=date(2026, 12, 23),
                    hora_programada=time(10, 0),
                    perfil_destino="TODOS",
                    canal_alvo="PAP" if i == 0 else "TODOS",
                    criado_por=self.user,
                )

        r_plain = self.client.get("/api/crm/comunicados/", **self.headers)
        self.assertEqual(r_plain.status_code, 200)
        self.assertIsInstance(r_plain.json(), list)
        self.assertEqual(len(r_plain.json()), 4)

        r_pag = self.client.get("/api/crm/comunicados/?page=1&page_size=2", **self.headers)
        self.assertEqual(r_pag.status_code, 200)
        body = r_pag.json()
        self.assertEqual(body["count"], 4)
        self.assertEqual(len(body["results"]), 2)

        r_q = self.client.get("/api/crm/comunicados/?q=Urgente&page=1&page_size=10", **self.headers)
        self.assertEqual(r_q.status_code, 200)
        self.assertEqual(r_q.json()["count"], 1)

    def test_cdoi_listar_busca_e_paginacao_opt_in(self):
        with tenant_context(self.empresa):
            for i in range(3):
                CdoiSolicitacao.objects.create(
                    nome_condominio=f"Residencial {'Alfa' if i == 0 else 'Beta'} {i}",
                    nome_sindico="Síndico Teste",
                    contato_sindico="41999990000",
                    cep="80010000",
                    logradouro="Rua Teste",
                    numero=str(100 + i),
                    bairro="Centro",
                    cidade="Curitiba",
                    uf="PR",
                    criado_por=self.user,
                )

        r_plain = self.client.get("/api/crm/cdoi/listar/", **self.headers)
        self.assertEqual(r_plain.status_code, 200)
        self.assertIsInstance(r_plain.json(), list)
        self.assertEqual(len(r_plain.json()), 3)

        r_pag = self.client.get("/api/crm/cdoi/listar/?page=1&page_size=2", **self.headers)
        self.assertEqual(r_pag.status_code, 200)
        body = r_pag.json()
        self.assertEqual(body["total"], 3)
        self.assertEqual(body["total_pages"], 2)
        self.assertEqual(len(body["results"]), 2)

        r_q = self.client.get("/api/crm/cdoi/listar/?q=Alfa&page=1&page_size=10", **self.headers)
        self.assertEqual(r_q.status_code, 200)
        self.assertEqual(r_q.json()["total"], 1)

    def test_historico_antecipar_busca_e_paginacao(self):
        with tenant_context(self.empresa):
            for i in range(3):
                AnteciparInstalacaoSolicitacao.objects.create(
                    usuario=self.user,
                    ordem_servico=f"OS-900{i}",
                    tipo_solicitacao="antecipacao",
                    mensagem_enviada="Teste",
                )

        r = self.client.get(
            "/api/crm/antecipar-instalacao/historico/?page=1&page_size=2",
            **self.headers,
        )
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertEqual(body["total"], 3)
        self.assertEqual(body["total_pages"], 2)
        self.assertEqual(len(body["results"]), 2)

        r_q = self.client.get(
            "/api/crm/antecipar-instalacao/historico/?q=OS-9001&page=1&page_size=10",
            **self.headers,
        )
        self.assertEqual(r_q.status_code, 200)
        self.assertEqual(r_q.json()["total"], 1)

    def test_controle_tts_busca_e_paginacao_opt_in(self):
        amostra = [
            {"matricula_vendedor": "TT100", "ultima_venda": "2026-12-20", "dias_sem_vender": 3},
            {"matricula_vendedor": "TT200", "ultima_venda": "2026-12-15", "dias_sem_vender": 8},
            {"matricula_vendedor": "TT300", "ultima_venda": "2026-12-22", "dias_sem_vender": 1},
        ]
        with patch("crm_app.views.controle_tts_listar_ordenado", return_value=amostra):
            r_plain = self.client.get("/api/crm/controle-tts/", **self.headers)
            self.assertEqual(r_plain.status_code, 200)
            self.assertEqual(len(r_plain.json()["itens"]), 3)

            r_pag = self.client.get("/api/crm/controle-tts/?page=2&page_size=2", **self.headers)
            self.assertEqual(r_pag.status_code, 200)
            body = r_pag.json()
            self.assertEqual(body["total"], 3)
            self.assertEqual(body["page"], 2)
            self.assertEqual(body["total_pages"], 2)
            self.assertEqual(len(body["itens"]), 1)

            r_q = self.client.get("/api/crm/controle-tts/?q=tt200&page=1&page_size=10", **self.headers)
            self.assertEqual(r_q.status_code, 200)
            self.assertEqual(r_q.json()["total"], 1)
            self.assertEqual(r_q.json()["itens"][0]["matricula_vendedor"], "TT200")
