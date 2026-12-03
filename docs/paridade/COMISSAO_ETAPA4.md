# Comissão — Relatório Etapa 4 (Workers / validação)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino:** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** regressão jobs multi-tenant + testes isolamento. Sem novas telas.

---

## 1. Jobs / scheduler

| Job (id) | Isolamento |
|---|---|
| `preaquecer_cache_folha` (06:00) | loop `empresas_ativas_para_job` + `tenant_context` (já E1/E2) |
| `preaquecer_cache_folha_meiodia` (12:00) | idem |

Cache: chaves `folha_comissao:{empresa}:…`.

---

## 2. Testes

### `crm_app/tests/test_comissao_jobs_isolamento.py` — **OK**
Registro APScheduler + pré-aquecimento percorre Acme/Globex com tenant.

### `tenants.tests.IsolamentoComissaoTests` — **OK** (ampliado E2: Pagamento* + fechar/reabrir)

`python manage.py check` — OK.  
`npx tsc --noEmit` (frontend) — OK.

---

## 3. Gaps conscientes (fora do ciclo Comissão 1:1)

- UI Cartão / DACC / Boleto, extensão Chrome, secrets Z-API
- Modal e-mail extrato do legado (WPP/PDF cobrem)
- Template legado chama `comissionamento/fechar|reabrir` — urls reais são `/fechar-pagamento/` e `/reabrir-pagamento/` (Next alinhado aos urls)

---

**FIM ETAPA 4 — Comissão 1:1 (mapa → backend → frontend → workers/testes) concluída neste ciclo.**
