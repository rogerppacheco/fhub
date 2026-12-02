"""
Gestão da plataforma pela Diretoria Fhub (``/api/plataforma/``): empresas e assinaturas.
"""
from datetime import date

from django.contrib.auth import authenticate, get_user_model
from django.db import connection
from django.test import SimpleTestCase
from django.test.utils import CaptureQueriesContext

from billing.models import Assinatura, Plano
from usuarios.models import Perfil

from .matriz import MATRIZ_SLUG
from .middleware import caminho_publico, exige_tenant, restrita_a_matriz
from .models import Empresa
from .plataforma import CnpjInvalido, normalizar_cnpj
from .testing import ativar_empresa_matriz
from .tests import _bearer, _CenarioDuasEmpresas

Usuario = get_user_model()

EMPRESAS = '/api/plataforma/empresas/'
PLANOS = '/api/plataforma/planos/'
JSON = {'content_type': 'application/json'}


class CnpjTests(SimpleTestCase):
    def test_aceita_com_ou_sem_pontuacao_e_devolve_formatado(self):
        for entrada in ('11.222.333/0001-81', '11222333000181', ' 11 222 333 0001 81 '):
            with self.subTest(entrada=entrada):
                self.assertEqual(normalizar_cnpj(entrada), '11.222.333/0001-81')
        self.assertEqual(normalizar_cnpj('00000000000191'), '00.000.000/0001-91')

    def test_aceita_o_formato_alfanumerico(self):
        # Exemplo publicado pela Receita Federal para o CNPJ alfanumérico.
        self.assertEqual(normalizar_cnpj('12.abc.345/01de-35'), '12.ABC.345/01DE-35')

    def test_vazio_continua_vazio(self):
        self.assertEqual(normalizar_cnpj(''), '')
        self.assertEqual(normalizar_cnpj('  '), '')

    def test_recusa_tamanho_e_digito_verificador_errados(self):
        for entrada in ('11.222.333/0001-80', '1122233300018', '112223330001811', '12.ABC.345/01DE-3X', 'abc'):
            with self.subTest(entrada=entrada):
                with self.assertRaises(CnpjInvalido):
                    normalizar_cnpj(entrada)


class RotasDaPlataformaTests(SimpleTestCase):
    def test_dispensam_tenant_sem_serem_publicas_nem_restritas_a_matriz(self):
        for rota in (EMPRESAS, f'{EMPRESAS}acme/', f'{EMPRESAS}acme/acesso-inicial/', PLANOS):
            with self.subTest(rota=rota):
                self.assertFalse(exige_tenant(rota))
                self.assertFalse(caminho_publico(rota))
                self.assertFalse(restrita_a_matriz(rota))

    def test_rota_de_nome_parecido_continua_exigindo_tenant(self):
        self.assertTrue(exige_tenant('/api/plataforma-de-outro-modulo/'))


class _Cenario(_CenarioDuasEmpresas):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.matriz = ativar_empresa_matriz()
        cls.admin_da_matriz = Usuario.objects.create_user(
            username='admin.matriz',
            password='x',
            empresa=cls.matriz,
            perfil=Perfil.objects.create(cod_perfil='admin', nome='Admin'),
        )

    def _como(self, usuario):
        return {**JSON, **_bearer(usuario)}

    def _lista(self, usuario=None):
        resposta = self.client.get(EMPRESAS, **_bearer(usuario or self.usuario_global))
        self.assertEqual(resposta.status_code, 200, resposta.content)
        return {empresa['slug']: empresa for empresa in resposta.json()}

    def _alterar(self, slug, dados, usuario=None):
        return self.client.patch(f'{EMPRESAS}{slug}/', dados, **self._como(usuario or self.usuario_global))


class AcessoAPlataformaTests(_Cenario):
    ROTAS = (
        ('get', EMPRESAS),
        ('post', EMPRESAS),
        ('get', f'{EMPRESAS}acme/'),
        ('patch', f'{EMPRESAS}acme/'),
        ('post', f'{EMPRESAS}acme/acesso-inicial/'),
        ('get', PLANOS),
    )

    def test_exige_login(self):
        for metodo, rota in self.ROTAS:
            with self.subTest(metodo=metodo, rota=rota):
                self.assertEqual(getattr(self.client, metodo)(rota, **JSON).status_code, 401)

    def test_quem_nao_e_da_diretoria_e_recusado(self):
        # Nem o gestor de uma empresa nem o administrador da Matriz: só usuário global.
        for usuario in (self.usuario_acme, self.admin_da_matriz):
            for metodo, rota in self.ROTAS:
                for extra in ({}, {'HTTP_X_TENANT_SLUG': usuario.empresa.slug}):
                    with self.subTest(usuario=usuario.username, metodo=metodo, rota=rota, extra=extra):
                        resposta = getattr(self.client, metodo)(rota, **self._como(usuario), **extra)
                        self.assertEqual(resposta.status_code, 403, resposta.content)
        self.assertEqual(Empresa.objects.count(), 3)

    def test_diretoria_e_superusuario_entram(self):
        for usuario in (self.usuario_global, self.superusuario_acme):
            with self.subTest(usuario=usuario.username):
                self.assertEqual(set(self._lista(usuario)), {'acme', 'globex', MATRIZ_SLUG})


class ListaDeEmpresasTests(_Cenario):
    def test_traz_inativas_assinatura_e_contagens(self):
        Empresa.objects.filter(pk=self.globex.pk).update(ativo=False)
        Usuario.objects.create_user(username='vendedor.acme', password='x', empresa=self.acme)
        Usuario.objects.create_user(username='saiu.acme', password='x', empresa=self.acme, is_active=False)

        empresas = self._lista()

        self.assertEqual(list(empresas), ['acme', MATRIZ_SLUG, 'globex'])  # ordem de nome
        acme = empresas['acme']
        self.assertEqual(
            set(acme),
            {'id', 'slug', 'nome', 'cnpj', 'ativo', 'matriz', 'criado_em',
             'usuarios_ativos', 'gestor_pendente', 'assinatura'},
        )
        # Gestor do onboarding, superusuário vinculado e o vendedor; o inativo não conta.
        self.assertEqual(acme['usuarios_ativos'], 3)
        self.assertEqual(acme['gestor_pendente'], 'gestor.acme')
        self.assertFalse(acme['matriz'])
        plano = Plano.objects.get()
        self.assertEqual(
            acme['assinatura'],
            {
                'status': 'active',
                'plano': plano.pk,
                'plano_nome': plano.nome,
                'max_usuarios': plano.max_usuarios,
                'data_vencimento': date.today().isoformat(),
            },
        )
        self.assertFalse(empresas['globex']['ativo'])
        self.assertTrue(empresas[MATRIZ_SLUG]['matriz'])

    def test_gestor_que_ja_definiu_a_senha_nao_fica_pendente(self):
        Usuario.objects.filter(pk=self.usuario_acme.pk).update(obriga_troca_senha=False)
        self.assertIsNone(self._lista()['acme']['gestor_pendente'])

    def test_empresa_sem_assinatura_aparece_sem_ela(self):
        Assinatura.objects.filter(empresa=self.acme).delete()
        self.assertIsNone(self._lista()['acme']['assinatura'])

    def test_quantidade_de_consultas_nao_cresce_com_as_empresas(self):
        with CaptureQueriesContext(connection) as antes:
            self._lista()
        for numero in range(5):
            Empresa.objects.create(nome=f'Extra {numero}', slug=f'extra-{numero}')
        with CaptureQueriesContext(connection) as depois:
            self._lista()
        self.assertEqual(len(depois), len(antes))

    def test_planos(self):
        Plano.objects.create(nome='Pro', preco_mensal='199.90', max_usuarios=50)
        resposta = self.client.get(PLANOS, **_bearer(self.usuario_global))
        self.assertEqual(resposta.status_code, 200, resposta.content)
        self.assertEqual(
            [(plano['nome'], plano['preco_mensal'], plano['max_usuarios'], plano['ativo'])
             for plano in resposta.json()],
            [('Padrão', '0.00', 10, True), ('Pro', '199.90', 50, True)],
        )


class CriacaoDeEmpresaTests(_Cenario):
    def _criar(self, **dados):
        corpo = {'nome': 'Initech', 'slug': 'initech', **dados}
        return self.client.post(EMPRESAS, corpo, **self._como(self.usuario_global))

    def test_cria_a_empresa_com_assinatura_e_gestor(self):
        with self.assertLogs('tenants', level='INFO') as logs:
            with self.captureOnCommitCallbacks(execute=True):
                resposta = self._criar(cnpj='11222333000181')
        self.assertEqual(resposta.status_code, 201, resposta.content)
        corpo = resposta.json()

        self.assertEqual(set(corpo), {'empresa', 'acesso_inicial'})
        empresa = corpo['empresa']
        self.assertEqual((empresa['slug'], empresa['nome'], empresa['cnpj'], empresa['ativo']),
                         ('initech', 'Initech', '11.222.333/0001-81', True))
        # A regra do onboarding continua valendo: nasce aguardando pagamento.
        self.assertEqual(empresa['assinatura']['status'], 'pending_payment')
        self.assertEqual(empresa['usuarios_ativos'], 1)
        self.assertEqual(empresa['gestor_pendente'], 'gestor.initech')

        acesso = corpo['acesso_inicial']
        self.assertEqual(acesso['username'], 'gestor.initech')
        gestor = authenticate(username=acesso['username'], password=acesso['senha'])
        self.assertIsNotNone(gestor)
        self.assertEqual(gestor.empresa.slug, 'initech')
        self.assertTrue(gestor.obriga_troca_senha)
        self.assertFalse(gestor.is_superuser)
        # A senha é entregue na resposta e em nenhum outro lugar.
        self.assertFalse(any(acesso['senha'] in linha for linha in logs.output))
        self.assertTrue(any('Empresa initech criada por diretoria' in linha for linha in logs.output))

    def test_assinatura_inicial_pode_ser_escolhida(self):
        resposta = self._criar(assinatura_status='trial')
        self.assertEqual(resposta.status_code, 201, resposta.content)
        self.assertEqual(Assinatura.objects.get(empresa__slug='initech').status, 'trial')

    def test_o_gestor_e_criado_na_empresa_nova_mesmo_com_slug_de_outra_no_cabecalho(self):
        resposta = self.client.post(
            EMPRESAS, {'nome': 'Initech', 'slug': 'initech'},
            **self._como(self.usuario_global), HTTP_X_TENANT_SLUG='acme',
        )
        self.assertEqual(resposta.status_code, 201, resposta.content)
        self.assertEqual(Usuario.objects.get(username='gestor.initech').empresa.slug, 'initech')

    def test_recusa_dados_invalidos_sem_criar_nada(self):
        casos = (
            ({'nome': ''}, 'nome'),
            ({'nome': 'acme'}, 'nome'),                       # repetido, sem diferenciar maiúsculas
            ({'slug': 'acme'}, 'slug'),                       # repetido
            ({'slug': 'Initech'}, 'slug'),
            ({'slug': 'ini tech'}, 'slug'),
            ({'slug': 'ini_tech'}, 'slug'),
            ({'slug': '-initech'}, 'slug'),
            ({'slug': 'i'}, 'slug'),
            ({'slug': 'x' * 51}, 'slug'),
            ({'cnpj': '11.222.333/0001-80'}, 'cnpj'),         # dígito verificador errado
            ({'assinatura_status': 'gratis'}, 'assinatura_status'),
        )
        for dados, campo in casos:
            with self.subTest(dados=dados):
                resposta = self._criar(**dados)
                self.assertEqual(resposta.status_code, 400, resposta.content)
                self.assertIn(campo, resposta.json())
        self.assertEqual(Empresa.objects.count(), 3)
        self.assertFalse(Usuario.objects.filter(username__startswith='gestor.ini').exists())

    def test_cnpj_nao_se_repete_entre_empresas(self):
        Empresa.objects.filter(pk=self.acme.pk).update(cnpj='11.222.333/0001-81')
        resposta = self._criar(cnpj='11222333000181')
        self.assertEqual(resposta.status_code, 400, resposta.content)
        self.assertIn('cnpj', resposta.json())
        # Sem CNPJ, várias empresas convivem.
        self.assertEqual(self._criar().status_code, 201)


class AlteracaoDeEmpresaTests(_Cenario):
    def test_altera_nome_e_cnpj(self):
        resposta = self._alterar('acme', {'nome': '  Acme   Telecom ', 'cnpj': '11222333000181'})
        self.assertEqual(resposta.status_code, 200, resposta.content)
        self.assertEqual((resposta.json()['nome'], resposta.json()['cnpj']),
                         ('Acme Telecom', '11.222.333/0001-81'))
        self.acme.refresh_from_db()
        self.assertEqual((self.acme.nome, self.acme.cnpj, self.acme.slug),
                         ('Acme Telecom', '11.222.333/0001-81', 'acme'))
        # Regravar o próprio nome e o próprio CNPJ não conta como repetição.
        self.assertEqual(
            self._alterar('acme', {'nome': 'acme telecom', 'cnpj': '11.222.333/0001-81'}).status_code, 200,
        )
        # O CNPJ pode ser apagado.
        self.assertEqual(self._alterar('acme', {'cnpj': ''}).json()['cnpj'], '')

    def test_recusa_nome_e_cnpj_de_outra_empresa(self):
        Empresa.objects.filter(pk=self.globex.pk).update(cnpj='11.222.333/0001-81')
        for dados, campo in (({'nome': 'GLOBEX'}, 'nome'), ({'cnpj': '11222333000181'}, 'cnpj')):
            with self.subTest(dados=dados):
                resposta = self._alterar('acme', dados)
                self.assertEqual(resposta.status_code, 400, resposta.content)
                self.assertIn(campo, resposta.json())

    def test_identificador_nao_muda(self):
        resposta = self._alterar('acme', {'slug': 'acme-2', 'nome': 'Outra'})
        self.assertEqual(resposta.status_code, 400, resposta.content)
        self.assertIn('slug', resposta.json())
        self.acme.refresh_from_db()
        self.assertEqual((self.acme.slug, self.acme.nome), ('acme', 'Acme'))

    def test_sem_campo_conhecido_nao_ha_o_que_alterar(self):
        self.assertEqual(self._alterar('acme', {}).status_code, 400)
        self.assertEqual(self._alterar('acme', {'criado_em': '2020-01-01'}).status_code, 400)

    def test_empresa_inexistente(self):
        self.assertEqual(self._alterar('nao-existe', {'nome': 'X'}).status_code, 404)

    def test_inativar_tira_a_empresa_do_ar_e_reativar_devolve(self):
        resposta = self._alterar('acme', {'ativo': False})
        self.assertEqual(resposta.status_code, 200, resposta.content)
        self.assertFalse(resposta.json()['ativo'])

        sessao = self.client.get('/api/auth/sessao/', **_bearer(self.usuario_acme)).json()
        self.assertEqual(sessao['empresas'], [])
        rota = self.client.get('/api/crm/formas-pagamento/', HTTP_X_TENANT_SLUG='acme',
                               **_bearer(self.usuario_global))
        self.assertEqual(rota.status_code, 404)
        # A empresa inativa continua na lista da Diretoria, que é por onde ela volta.
        self.assertFalse(self._lista()['acme']['ativo'])

        self.assertTrue(self._alterar('acme', {'ativo': True}).json()['ativo'])
        sessao = self.client.get('/api/auth/sessao/', **_bearer(self.usuario_acme)).json()
        self.assertEqual([empresa['slug'] for empresa in sessao['empresas']], ['acme'])

    def test_a_matriz_nao_e_inativada_nem_bloqueada(self):
        for dados, campo in (
            ({'ativo': False}, 'ativo'),
            ({'assinatura_status': 'canceled'}, 'assinatura_status'),
            ({'assinatura_status': 'pending_payment'}, 'assinatura_status'),
        ):
            with self.subTest(dados=dados):
                resposta = self._alterar(MATRIZ_SLUG, dados)
                self.assertEqual(resposta.status_code, 400, resposta.content)
                self.assertIn(campo, resposta.json())
        self.matriz.refresh_from_db()
        self.assertTrue(self.matriz.ativo)
        self.assertEqual(self.matriz.assinatura.status, 'active')
        # Os status que liberam o acesso e os demais dados continuam editáveis.
        self.assertEqual(self._alterar(MATRIZ_SLUG, {'assinatura_status': 'trial'}).status_code, 200)

    def test_status_da_assinatura_abre_e_fecha_o_paywall(self):
        def acesso_do_gestor():
            return self.client.get(
                '/api/crm/formas-pagamento/', HTTP_X_TENANT_SLUG='acme', **_bearer(self.usuario_acme)
            ).status_code

        self.assertEqual(acesso_do_gestor(), 200)
        for status_bloqueado in ('pending_payment', 'past_due', 'canceled'):
            with self.subTest(status=status_bloqueado):
                resposta = self._alterar('acme', {'assinatura_status': status_bloqueado})
                self.assertEqual(resposta.json()['assinatura']['status'], status_bloqueado)
                self.assertEqual(acesso_do_gestor(), 402)
        for status_liberado in ('trial', 'active'):
            with self.subTest(status=status_liberado):
                self._alterar('acme', {'assinatura_status': status_liberado})
                self.assertEqual(acesso_do_gestor(), 200)
        # A outra empresa não foi tocada.
        self.assertEqual(Assinatura.objects.get(empresa=self.globex).status, 'active')

    def test_plano_e_vencimento(self):
        pro = Plano.objects.create(nome='Pro', preco_mensal='199.90', max_usuarios=50)
        resposta = self._alterar('acme', {'assinatura_plano': pro.pk, 'assinatura_vencimento': '2027-01-31'})
        self.assertEqual(resposta.status_code, 200, resposta.content)
        assinatura = resposta.json()['assinatura']
        self.assertEqual(
            (assinatura['plano'], assinatura['plano_nome'], assinatura['max_usuarios'],
             assinatura['data_vencimento'], assinatura['status']),
            (pro.pk, 'Pro', 50, '2027-01-31', 'active'),
        )

        for dados, campo in (
            ({'assinatura_plano': 99999}, 'assinatura_plano'),
            ({'assinatura_vencimento': '31/01/2027'}, 'assinatura_vencimento'),
            ({'assinatura_status': 'gratis'}, 'assinatura_status'),
        ):
            with self.subTest(dados=dados):
                recusa = self._alterar('acme', dados)
                self.assertEqual(recusa.status_code, 400, recusa.content)
                self.assertIn(campo, recusa.json())

    def test_plano_inativo_so_e_aceito_se_ja_for_o_da_empresa(self):
        antigo = Plano.objects.create(nome='Antigo', preco_mensal='10', max_usuarios=5, ativo=False)
        recusa = self._alterar('acme', {'assinatura_plano': antigo.pk})
        self.assertEqual(recusa.status_code, 400, recusa.content)

        Assinatura.objects.filter(empresa=self.acme).update(plano=antigo)
        resposta = self._alterar('acme', {'assinatura_plano': antigo.pk, 'assinatura_status': 'trial'})
        self.assertEqual(resposta.status_code, 200, resposta.content)

    def test_empresa_sem_assinatura_ganha_uma_ao_ser_alterada(self):
        Assinatura.objects.filter(empresa=self.acme).delete()
        resposta = self._alterar('acme', {'assinatura_status': 'trial'})
        self.assertEqual(resposta.status_code, 200, resposta.content)
        self.assertEqual(resposta.json()['assinatura']['status'], 'trial')


class AcessoInicialTests(_Cenario):
    ROTA = f'{EMPRESAS}acme/acesso-inicial/'

    def test_gera_outra_senha_para_o_gestor_que_ainda_nao_definiu_a_sua(self):
        self.usuario_acme.set_password('senha-perdida')
        self.usuario_acme.save()

        with self.assertLogs('tenants', level='INFO') as logs:
            resposta = self.client.post(self.ROTA, **self._como(self.usuario_global))
        self.assertEqual(resposta.status_code, 200, resposta.content)
        acesso = resposta.json()['acesso_inicial']

        self.assertEqual(acesso['username'], 'gestor.acme')
        self.assertGreaterEqual(len(acesso['senha']), 16)
        self.assertIsNone(authenticate(username='gestor.acme', password='senha-perdida'))
        gestor = authenticate(username='gestor.acme', password=acesso['senha'])
        self.assertIsNotNone(gestor)
        self.assertTrue(gestor.obriga_troca_senha)
        self.assertFalse(any(acesso['senha'] in linha for linha in logs.output))

    def test_quem_ja_definiu_a_senha_nao_e_alcancado(self):
        self.usuario_acme.set_password('senha-do-gestor')
        self.usuario_acme.obriga_troca_senha = False
        self.usuario_acme.save()

        resposta = self.client.post(self.ROTA, **self._como(self.usuario_global))
        self.assertEqual(resposta.status_code, 400, resposta.content)
        self.assertIsNotNone(authenticate(username='gestor.acme', password='senha-do-gestor'))

    def test_usuario_comum_com_troca_pendente_nao_e_tratado_como_gestor(self):
        Usuario.objects.filter(pk=self.usuario_acme.pk).update(obriga_troca_senha=False)
        vendedor = Usuario.objects.create_user(
            username='vendedor.acme', password='senha-do-vendedor', empresa=self.acme,
            obriga_troca_senha=True,
        )
        resposta = self.client.post(self.ROTA, **self._como(self.usuario_global))
        self.assertEqual(resposta.status_code, 400, resposta.content)
        self.assertIsNotNone(authenticate(username=vendedor.username, password='senha-do-vendedor'))

    def test_empresa_inexistente(self):
        resposta = self.client.post(f'{EMPRESAS}nao-existe/acesso-inicial/', **self._como(self.usuario_global))
        self.assertEqual(resposta.status_code, 404)
