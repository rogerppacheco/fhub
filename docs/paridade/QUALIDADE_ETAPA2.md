# Qualidade — Relatório Etapa 2 (Backend tenant)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino:** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** models TenantAware + migrações 3 fases + jobs Nio multi-tenant. Sem Frontend (Etapa 3).

---

## 1. Models

| Model | Antes | Depois |
|---|---|---|
| `HistoricoBuscaFatura` | `models.Model` | **`TenantAwareModel`** |
| `LogImportacaoFPD` | `models.Model` | **`TenantAwareModel`** |
| Demais (Foco, Safra, Contrato, Fatura, ImportacaoFPD) | TenantAware | **já OK** |

---

## 2. Migrações 3 fases

| Migração | Conteúdo |
|---|---|
| `0287` | Etapa A: `empresa` null=True |
| `0288` | Etapa B: backfill via `usuario.empresa` → órfãos `matriz-fhub` |
| `0289` | Etapa C: `empresa` obrigatória |

---

## 3. Jobs / match Nio

| Peça | Correção |
|---|---|
| `buscar_faturas_automatico` (scheduler) | loop `empresas_ativas_para_job` + `processar_lote_match_noturno` (alinha nome “Match Nio”) |
| `finalizar_match_nio_noturno` | loop tenant |
| Lock cache | `match_nio_noturno_lock:{empresa_id}` |
| `match_faturas_nio_noturno` | `--empresa` + loop |
| `buscar_faturas_nio_automatico` | `--empresa` + loop |

---

## 4. Testes

`IsolamentoQualidadeTests` em `tenants/tests.py` — models + rotas `/api/qualidade/*` e `/api/bonus-m10/*`.

---

**FIM ETAPA 2 — Frontend 1:1 em seguida (sem gate).**
