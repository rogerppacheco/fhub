# Boas-vindas — Relatório Etapa 1 (Engenharia Reversa 1:1)

**Fonte (READ-ONLY):** `site-record/core/templates/boas-vindas.html` (~20kB)  
**Destino:** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** mapeamento apenas.  
**Docs prévios:** `C2_BOAS_VINDAS.md` — **GAP FilaEnvio stale** (já TenantAware).

---

## 1. Models

| Model | Estado fhub | GAP E2 |
|---|---|---|
| `StatusBoasVindas` | TenantAware + `uniq_status_boas_vindas_empresa_codigo` | **já OK** |
| `BoasVindasEnviado` | TenantAware | **já OK** |
| `MensagemClienteBoasVindas` | TenantAware | **já OK** |
| `FilaEnvioBoasVindas` | TenantAware (0275–0277) | **já OK** (C2 stale) |
| `HistoricoAtendimentoIACliente` | `models.Model` (FK venda) | **GAP adjacente** (fora do núcleo abas; Onda D/IA) |

`MIGRATED_PATHS`: `/api/crm/boas-vindas/` — **já OK**.

---

## 2. UI legado

| Aba / ação | API |
|---|---|
| Instalações (data, tabela, agendar, fila-status, enviar 1 agora) | `instalacoes/`, `fila-status/`, `enviar/` |
| Retornos (lista + chat + salvar status) | `retornos/`, `status/`, PATCH status no envio |

### Next `/t/[slug]/boas-vindas`

| Item | Estado |
|---|---|
| 2 abas + lista | **MVP** |
| Agendar / fila-status / enviar 1 / chat / salvar status | **GAP E3** |

---

## 3. Workers

`processar_fila_boas_vindas` (5 min): comando **já** com `empresas_ativas_para_job` + `tenant_context` + `--empresa-slug`.  
**GAP E4:** teste isolamento formal.

---

## 4. Plano 2→4

1. E2: IsolamentoBoasVindasTests (sem migração nova no núcleo).  
2. E3: ações Instalações + Retornos (status).  
3. E4: `test_boas_vindas_jobs_isolamento.py`.

---

**FIM ETAPA 1.**
