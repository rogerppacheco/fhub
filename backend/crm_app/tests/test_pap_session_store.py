"""Testes do store multitenant disco <-> Redis de sessões PAP (Commit 1)."""

from __future__ import annotations

import json
import os
import tempfile
import time

from django.core.cache import cache
from django.test import SimpleTestCase, override_settings

from crm_app import pap_session_store
from gestao_equipes.settings import build_caches_config, redis_url_com_db


_CACHE_LOCAL = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "test-pap-session-store-mt",
    }
}


def _estado_pap_saudavel(token: str = "jwt-pap-ok") -> dict:
    return {
        "cookies": [
            {
                "name": "ESTSAUTHPERSISTENT",
                "value": "ms-device-cookie",
                "domain": ".login.microsoftonline.com",
            },
            {
                "name": "pap_auth",
                "value": token,
                "domain": "pap.niointernet.com.br",
            },
        ],
        "origins": [
            {
                "origin": "https://pap.niointernet.com.br",
                "localStorage": [{"name": "token", "value": token}],
            }
        ],
    }


def _estado_so_microsoft() -> dict:
    return {
        "cookies": [
            {
                "name": "ESTSAUTHPERSISTENT",
                "value": "ms-only-cookie",
                "domain": ".login.microsoftonline.com",
            }
        ],
        "origins": [],
    }


@override_settings(CACHES=_CACHE_LOCAL)
class PapSessionStoreMultitenantTests(SimpleTestCase):
    def setUp(self):
        cache.clear()
        self._tmpdir = tempfile.TemporaryDirectory()
        self._override = override_settings(
            PAP_SESSIONS_DIR=self._tmpdir.name,
            PAP_SESSIONS_FALLBACK_DIRS="",
        )
        self._override.enable()

    def tearDown(self):
        self._override.disable()
        self._tmpdir.cleanup()
        cache.clear()

    def test_rejeita_empresa_id_ausente_ou_invalido_sem_fallback_matriz(self):
        for invalido in (None, 0, -1, "", False, "abc"):
            with self.assertRaises(ValueError):
                pap_session_store.caminho_sessao(invalido, "TT100001")
            with self.assertRaises(ValueError):
                pap_session_store.chave_cache_estado(invalido, "TT100001")
            with self.assertRaises(ValueError):
                pap_session_store.gravar_sessao_dados(invalido, "TT100001", _estado_pap_saudavel())

    def test_storage_tem_auth_pap_distingue_sessao_integra_de_so_microsoft(self):
        self.assertTrue(pap_session_store._storage_tem_auth_pap(_estado_pap_saudavel()))
        self.assertFalse(pap_session_store._storage_tem_auth_pap(_estado_so_microsoft()))
        self.assertFalse(pap_session_store._storage_tem_auth_pap({}))
        self.assertFalse(pap_session_store._storage_tem_auth_pap(None))
        # Apenas localStorage de pap.niointernet.com.br também conta como autenticado
        so_ls = {
            "cookies": [],
            "origins": [
                {
                    "origin": "https://pap.niointernet.com.br",
                    "localStorage": [{"name": "session", "value": "1"}],
                }
            ],
        }
        self.assertTrue(pap_session_store._storage_tem_auth_pap(so_ls))

    def test_isolamento_total_entre_duas_empresas_com_mesma_matricula(self):
        matricula = "TT999001"
        ok_a = pap_session_store.gravar_sessao_dados(10, matricula, _estado_pap_saudavel("tok-emp-10"))
        ok_b = pap_session_store.gravar_sessao_dados(20, matricula, _estado_pap_saudavel("tok-emp-20"))
        self.assertTrue(ok_a)
        self.assertTrue(ok_b)

        path_a = pap_session_store.caminho_sessao(10, matricula)
        path_b = pap_session_store.caminho_sessao(20, matricula)
        self.assertNotEqual(path_a, path_b)
        self.assertIn("emp_10", path_a)
        self.assertIn("emp_20", path_b)
        self.assertTrue(os.path.isfile(path_a))
        self.assertTrue(os.path.isfile(path_b))

        chave_a = pap_session_store.chave_cache_estado(10, matricula)
        chave_b = pap_session_store.chave_cache_estado(20, matricula)
        self.assertEqual(chave_a, "pap_session_state:emp_10:TT999001")
        self.assertEqual(chave_b, "pap_session_state:emp_20:TT999001")

        # Conteúdos permanecem estritamente separados
        with open(path_a, encoding="utf-8") as fh:
            dados_a = json.load(fh)
        with open(path_b, encoding="utf-8") as fh:
            dados_b = json.load(fh)
        self.assertEqual(dados_a["cookies"][1]["value"], "tok-emp-10")
        self.assertEqual(dados_b["cookies"][1]["value"], "tok-emp-20")

        # Invalidar empresa 10 não toca empresa 20 (nem disco nem cache nem renewed_at)
        pap_session_store.registrar_renovacao_ts(10, matricula, 1000.0)
        pap_session_store.registrar_renovacao_ts(20, matricula, 2000.0)
        pap_session_store.invalidar_sessao(10, matricula)

        self.assertFalse(os.path.isfile(path_a))
        self.assertIsNone(pap_session_store.obter_metadados_sessao_cache(10, matricula))
        self.assertEqual(pap_session_store.obter_ultima_renovacao_ts(10, matricula), 0.0)

        self.assertTrue(os.path.isfile(path_b))
        meta_b = pap_session_store.obter_metadados_sessao_cache(20, matricula)
        self.assertIsNotNone(meta_b)
        self.assertTrue(meta_b["has_pap_auth"])
        self.assertEqual(pap_session_store.obter_ultima_renovacao_ts(20, matricula), 2000.0)

    def test_bloqueia_sobrescrita_degradada_no_cache_sobre_sessao_saudavel(self):
        self.assertTrue(
            pap_session_store.gravar_sessao_dados(7, "TT700001", _estado_pap_saudavel("bom"))
        )
        gravou_degradado = pap_session_store._gravar_cache(7, "TT700001", _estado_so_microsoft())
        self.assertFalse(gravou_degradado)

        meta = pap_session_store.obter_metadados_sessao_cache(7, "TT700001")
        self.assertIsNotNone(meta)
        self.assertTrue(meta["has_pap_auth"])

    def test_cache_mais_novo_ou_integro_vence_arquivo_local_velho_ou_degradado(self):
        emp = 15
        mat = "TT800001"
        caminho = pap_session_store.caminho_sessao(emp, mat)

        # 1) Arquivo local degradado (só Microsoft) + cache íntegro -> cache vence e regrava atomicamente
        pap_session_store._gravar_json(caminho, _estado_so_microsoft(), mtime=time.time() + 500)
        cache.set(
            pap_session_store.chave_cache_estado(emp, mat),
            {
                "updated_at": time.time(),
                "has_pap_auth": True,
                "state": _estado_pap_saudavel("recuperado-redis"),
            },
            timeout=3600,
        )
        path_out, origem, _ts = pap_session_store.preparar_sessao_com_metadados(emp, mat)
        self.assertEqual(origem, "cache")
        self.assertEqual(path_out, caminho)
        with open(caminho, encoding="utf-8") as fh:
            atual = json.load(fh)
        self.assertEqual(atual["cookies"][1]["value"], "recuperado-redis")

        # 2) Ambos íntegros, mas cache mais novo (+10s) -> cache vence
        ts_antigo = time.time() - 120
        ts_novo = time.time()
        pap_session_store._gravar_json(caminho, _estado_pap_saudavel("velho"), mtime=ts_antigo)
        cache.set(
            pap_session_store.chave_cache_estado(emp, mat),
            {
                "updated_at": ts_novo,
                "has_pap_auth": True,
                "state": _estado_pap_saudavel("novo-redis"),
            },
            timeout=3600,
        )
        path_out2, origem2, ts_out2 = pap_session_store.preparar_sessao_com_metadados(emp, mat)
        self.assertEqual(origem2, "cache")
        self.assertEqual(path_out2, caminho)
        self.assertAlmostEqual(ts_out2, ts_novo, delta=0.5)
        with open(caminho, encoding="utf-8") as fh:
            atual2 = json.load(fh)
        self.assertEqual(atual2["cookies"][1]["value"], "novo-redis")

    def test_leitura_retrocompativel_de_payload_legado_sem_envelope(self):
        emp = 22
        mat = "TT811111"
        cache.set(
            pap_session_store.chave_cache_estado(emp, mat),
            _estado_pap_saudavel("legado-dict"),
            timeout=3600,
        )
        meta = pap_session_store.obter_metadados_sessao_cache(emp, mat)
        self.assertIsNotNone(meta)
        self.assertTrue(meta["has_pap_auth"])
        self.assertEqual(meta["updated_at"], 0.0)
        caminho, origem, _ = pap_session_store.preparar_sessao_com_metadados(emp, mat)
        self.assertEqual(origem, "cache")
        self.assertIsNotNone(caminho)


class RedisCacheDbConfigTests(SimpleTestCase):
    def test_redis_url_com_db_deriva_db_1_preservando_esquema_e_host(self):
        self.assertEqual(
            redis_url_com_db("redis://localhost:6379/0", db=1),
            "redis://localhost:6379/1",
        )
        self.assertEqual(
            redis_url_com_db("redis://redis.railway.internal:6379", db=1),
            "redis://redis.railway.internal:6379/1",
        )
        self.assertEqual(
            redis_url_com_db("rediss://user:pass@host.internal:6380/0?ssl_cert_reqs=none", db=1),
            "rediss://user:pass@host.internal:6380/1?ssl_cert_reqs=none",
        )

    def test_build_caches_config_usa_db_1_e_preserva_fallbacks(self):
        cfg_prod = build_caches_config("redis://redis.internal:6379/0", 300, running_tests=False)
        self.assertEqual(cfg_prod["default"]["BACKEND"], "django.core.cache.backends.redis.RedisCache")
        self.assertEqual(cfg_prod["default"]["LOCATION"], "redis://redis.internal:6379/1")
        self.assertEqual(cfg_prod["default"]["KEY_PREFIX"], "fhub")

        cfg_sem_redis = build_caches_config("", 300, running_tests=False)
        self.assertEqual(cfg_sem_redis["default"]["BACKEND"], "django.core.cache.backends.db.DatabaseCache")

        cfg_test = build_caches_config("redis://redis.internal:6379/0", 300, running_tests=True)
        self.assertEqual(cfg_test["default"]["BACKEND"], "django.core.cache.backends.locmem.LocMemCache")
