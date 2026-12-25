"""Onda 3 commit 2: RN-09, partição FPD e fronteira de 60 dias."""
from __future__ import annotations

from datetime import date

from django.test import SimpleTestCase

from crm_app.fpd_status_mapping import (
    normalizar_ds_status_fpd,
    normalizar_status_fpd,
    resolver_status_fatura_fpd,
)
from crm_app.services.qualidade_service import (
    FAIXAS_NIO_ORDEM,
    _faixa_por_dias_vivos,
    _normalizar_faixa_nio,
    classificar_particao_fpd,
)


class TestNormalizacaoRn09(SimpleTestCase):
    def test_caixa_mista_vira_chave_canonica(self):
        self.assertEqual(normalizar_ds_status_fpd(' Paga '), 'PAGA')
        self.assertEqual(normalizar_ds_status_fpd('Ajustada'), 'AJUSTADA')
        self.assertEqual(normalizar_ds_status_fpd('Baixa_por_acordo'), 'BAIXA_POR_ACORDO')
        self.assertEqual(normalizar_ds_status_fpd('Cancelada'), 'CANCELADA')
        self.assertEqual(normalizar_ds_status_fpd('Erro_nao_recobravel'), 'ERRO_NAO_RECOBRAVEL')
        self.assertEqual(normalizar_ds_status_fpd('Aguardando_arrecadacao'), 'AGUARDANDO_ARRECADACAO')
        self.assertEqual(normalizar_ds_status_fpd('Zerada'), 'ZERADA')

    def test_mapeamento_desmembra_acordo_e_inadimplencia(self):
        self.assertEqual(normalizar_status_fpd('Paga'), 'PAGO')
        self.assertEqual(normalizar_status_fpd('AJUSTADA'), 'ACORDO_AJUSTE')
        self.assertEqual(normalizar_status_fpd('Baixa_por_acordo'), 'ACORDO_AJUSTE')
        self.assertEqual(normalizar_status_fpd('Cancelada_por_inadimplencia'), 'CANCELADA_INADIMPLENCIA')
        self.assertEqual(normalizar_status_fpd('Cancelada'), 'OUTROS')
        self.assertEqual(
            resolver_status_fatura_fpd('Cancelada_por_inadimplencia', ds_sit_fatura='FECHADA'),
            'CANCELADA_INADIMPLENCIA',
        )


class TestParticaoFpd(SimpleTestCase):
    def test_particao_sem_dupla_contagem(self):
        hoje = date(2026, 12, 25)
        casos = {
            'PAGO': classificar_particao_fpd('PAGO', hoje=hoje),
            'ACORDO_AJUSTE': classificar_particao_fpd('OUTROS', ds_status='Ajustada', hoje=hoje),
            'ATRASADO': classificar_particao_fpd('NAO_PAGO', data_vencimento=date(2026, 12, 1), hoje=hoje),
            'CANCELADA_INADIMPLENCIA': classificar_particao_fpd(
                'OUTROS',
                ds_status='CANCELADA_POR_INADIMPLENCIA',
                hoje=hoje,
            ),
            'OUTROS': classificar_particao_fpd('OUTROS', ds_status='Cancelada', hoje=hoje),
            'EM_ABERTO': classificar_particao_fpd('NAO_PAGO', data_vencimento=date(2026, 12, 30), hoje=hoje),
            'SEM_VENCIMENTO': classificar_particao_fpd('NAO_PAGO', data_vencimento=None, hoje=hoje),
        }
        self.assertEqual(casos['PAGO'], 'PAGO')
        self.assertEqual(casos['ACORDO_AJUSTE'], 'ACORDO_AJUSTE')
        self.assertEqual(casos['ATRASADO'], 'ATRASADO')
        self.assertEqual(casos['CANCELADA_INADIMPLENCIA'], 'CANCELADA_INADIMPLENCIA')
        self.assertEqual(casos['OUTROS'], 'OUTROS')
        self.assertEqual(casos['EM_ABERTO'], 'EM_ABERTO')
        self.assertEqual(casos['SEM_VENCIMENTO'], 'SEM_VENCIMENTO')
        self.assertEqual(len(set(casos.values())), len(casos))


class TestFaixa60Dias(SimpleTestCase):
    def test_rotulo_zero_a_quinze(self):
        self.assertEqual(dict(FAIXAS_NIO_ORDEM)['d10_15'], '0 a 15 dias')

    def test_fronteira_59_e_60(self):
        self.assertEqual(_faixa_por_dias_vivos(59), 'd45_59')
        self.assertEqual(_faixa_por_dias_vivos(60), 'd60_plus')

    def test_numerico_prevalece_sobre_texto_45_a_60(self):
        self.assertEqual(_normalizar_faixa_nio('45 A 60', 59), 'd45_59')
        self.assertEqual(_normalizar_faixa_nio('45 A 60', 60), 'd60_plus')

    def test_texto_so_quando_numerico_nulo(self):
        self.assertEqual(_normalizar_faixa_nio('45 A 60', None), 'd45_59')
        self.assertEqual(_normalizar_faixa_nio('>= 60', None), 'd60_plus')
