from django.test import TestCase

from usuarios.models import Perfil, Usuario


class UsuarioModelTest(TestCase):
    """
    Suite de testes para o modelo Usuario.
    """

    @classmethod
    def setUpTestData(cls):
        cls.perfil, _ = Perfil.objects.get_or_create(nome='Consultor')
        cls.usuario = Usuario.objects.create_user(
            username='consultor_teste',
            password='SenhaSegura123',
            first_name='João',
            last_name='Silva',
            email='joao.silva@teste.com',
            perfil=cls.perfil,
        )

    def test_usuario_foi_criado_com_sucesso(self):
        usuario_no_banco = Usuario.objects.get(id=self.usuario.id)
        self.assertEqual(usuario_no_banco.username, 'consultor_teste')
        self.assertEqual(usuario_no_banco.first_name, 'João')
        self.assertEqual(usuario_no_banco.get_full_name(), 'João Silva')
        self.assertTrue(usuario_no_banco.is_active)
        self.assertFalse(usuario_no_banco.is_staff)

    def test_perfil_do_usuario_esta_correto(self):
        self.assertEqual(self.usuario.perfil.nome, 'Consultor')
        self.assertEqual(str(self.usuario.perfil), 'Consultor')
