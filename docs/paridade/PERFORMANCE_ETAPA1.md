# Performance — Relatório Etapa 1

**Fonte:** `site-record/core/templates/painel_performance.html`  
**Destino:** `fhub` · **2026-12-02** · só mapeamento.  
**Doc prévio:** `C4_PERFORMANCE.md` (resumo OK; UI Next ainda stub).

---

## 1. Models / paths

| Model | Estado | GAP E2 |
|---|---|---|
| `AgendamentoDisparo` | TenantAware (0266–0268) | **já OK** |
| `LogEnvioPerformance` | TenantAware | **já OK** |

`MIGRATED_PATHS` já: `/api/crm/performance-painel/`, `/api/crm/automacao-performance/`, `/api/crm/relatorios/performance-vendas/`.

**GAP:** `/api/crm/atuacao-campo/`, `/api/crm/enviar-imagem-performance/` (e opcional `/api/crm/grupos-disparo-api/` se usado).

Isolamento parcial em `IsolamentoOndaCDTests`. **GAP:** `IsolamentoPerformanceTests` com rotas atuação/automação/envio.

---

## 2. UI legado → Next

| Aba | Legado | Next atual | GAP E3 |
|---|---|---|---|
| Hoje / Semanal / Mensal | tabelas + filtros + Excel/WPP/Robô | stub scalars/listas | tabelas + toolbar |
| Gestão | filtros próprios + visão | stub | filtros + tabela |
| Atuação em Campo | API `atuacao-campo` + diário/export | chama `performance-painel?periodo=atuacao` | APIs dedicadas |
| Robô | modal regras/histórico | ausente | automacao-performance |
| WPP | envio manual imagem | ausente | enviar-whatsapp / enviar-imagem |

Export Next: `periodo` minúsculo; legado Excel espera `HOJE|SEMANAL|MENSAL|GESTAO` — **corrigir**.

---

## 3. Workers

`processar_envio_performance` **já** loop tenant.  
**GAP E4:** teste formal isolamento do job.

---

## 4. Plano 2→4

1. E2 MIGRATED_PATHS + IsolamentoPerformanceTests.  
2. E3 painel 1:1 funcional (abas, Excel, robô, WPP, atuação).  
3. E4 teste job.

---

**FIM ETAPA 1.**
