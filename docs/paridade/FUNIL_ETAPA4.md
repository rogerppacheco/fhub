# Funil — Relatório Etapa 4 (Workers / validação)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino:** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** regressão jobs multi-tenant + testes isolamento. Sem novas telas.

---

## 1. Jobs / scheduler

| Job (id) | Isolamento |
|---|---|
| `buscar_historico_pap_funil` | loop tenant + `--empresa` (Etapa 2) |
| `enviar_relatorio_historico_pap` | loop tenant + cache por slug |
| `buscar_repescagem_bio_ged` | loop tenant + `--empresa` |
| Dispatch funil / mailing | **já** loop (Etapa 1) |

---

## 2. Testes

### `crm_app/tests/test_funil_jobs_isolamento.py` — **8/8 OK**
Jobs APScheduler, busca PAP, bio GED, dispatch funil/mailing, relatório histórico.

### `tenants.tests.IsolamentoFunilTests` — **OK** (models Bio/Assertiva + rotas ampliadas)

`python manage.py check` — OK.

---

## 3. Gaps conscientes (fora do ciclo Funil 1:1)

- UI Cartão/DACC/Boleto, extensão Chrome, secrets Z-API
- Filtros avançados 1:1 de cada coluna do legado (parcial client-side)
- Importação Bio GED credentials por tenant (depende de pool Br Pronto)

---

**FIM ETAPA 4 — Funil 1:1 (mapa → backend → frontend → workers/testes) concluída neste ciclo.**
