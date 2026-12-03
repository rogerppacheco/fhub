# Comissão — Relatório Etapa 2 (Backend tenant)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino:** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** paths/API + testes isolamento models. Sem Frontend (Etapa 3).  
**Base:** `COMISSAO_ETAPA1.md` (B4 stale nos gaps de model/job).

---

## 1. Models

| Model | Ação Etapa 2 |
|---|---|
| Regras / faixas / operadora / config / PagamentoComissao* | **já TenantAware** — sem migração nova |
| Unicidade `uniq_pagamento_comissao_empresa_ano_mes` | **já OK** (0274) |

Nenhuma migração 3 fases nesta etapa.

---

## 2. DRF / MIGRATED_PATHS

| Path | Antes | Depois |
|---|---|---|
| `/api/crm/comissionamento/` (+ regras*) | migrado | inalterado |
| `/api/crm/fechar-pagamento/` | ausente | **incluído** |
| `/api/crm/reabrir-pagamento/` | ausente | **incluído** |

Arquivo: `tenants/middleware.py`.

---

## 3. IsolamentoComissaoTests

Ampliado em `tenants/tests.py`:

- MODELOS: + `PagamentoComissao`, `PagamentoComissaoItem`
- ROTAS: + `fechar-pagamento/`, `reabrir-pagamento/`
- setUp: pares Acme/Globex de pagamento + item

---

## 4. Jobs (só auditoria E2)

`preaquecer_cache_folha_comissionamento` já com `empresas_ativas_para_job` + `tenant_context` — validação formal na Etapa 4.

---

**FIM ETAPA 2 — Frontend gaps em seguida (sem gate).**
