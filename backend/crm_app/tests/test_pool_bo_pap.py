from django.test import TestCase
from django.utils import timezone

from crm_app.pool_bo_pap import (
    MSG_TODOS_ACESSOS_EM_USO,
    obter_login_bo,
)
from usuarios.models import CredencialRoboPAP


class PoolBoPapTests(TestCase):
    def setUp(self) -> None:
        self.robo = CredencialRoboPAP.objects.create(
            funcao="WHATSAPP_BOT",
            matricula="12345",
            senha="senha-pap",
            ativo=True,
            em_uso=False,
        )

    def test_aloca_credencial_robo_pap_disponivel(self) -> None:
        bo, erro = obter_login_bo(
            "5531999999999",
            tipo_automacao="credito",
        )

        self.assertEqual(bo, self.robo)
        self.assertIsNone(erro)
        self.robo.refresh_from_db()
        self.assertTrue(self.robo.em_uso)

    def test_informa_ocupacao_quando_bo_elegivel_esta_em_uso(self) -> None:
        self.robo.em_uso = True
        self.robo.ultimo_uso = timezone.now()
        self.robo.save(update_fields=["em_uso", "ultimo_uso"])

        bo, erro = obter_login_bo(
            "5531999999999",
            tipo_automacao="credito",
        )

        self.assertIsNone(bo)
        self.assertEqual(erro, MSG_TODOS_ACESSOS_EM_USO)

    def test_informa_ausencia_quando_automacao_nao_esta_liberada(self) -> None:
        self.robo.ativo = False
        self.robo.save(update_fields=["ativo"])

        bo, erro = obter_login_bo(
            "5531999999999",
            tipo_automacao="credito",
        )

        self.assertIsNone(bo)
        self.assertIn("Nenhum login BackOffice", erro or "")
