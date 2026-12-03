# Funil — Relatório Etapa 2 (Backend tenant)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino:** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** models TenantAware + UniqueConstraint, migrações 3 fases, jobs/paths. Sem Frontend (Etapa 3).

---

## 1. Models + UniqueConstraint

| Model | Antes | Depois |
|---|---|---|
| `RepescagemBioImportacao` | `models.Model` | **TenantAware** |
| `RepescagemBioRegistro` | `models.Model` + UC global etapa | **TenantAware** + `uniq_repescagem_bio_empresa_etapa` |
| `RepescagemBioPedidoPap` | `cpf unique` global | **TenantAware** + `uniq_repescagem_bio_pedido_pap_empresa_cpf` |
| `AssertivaNomeCache` | `cpf unique` global | **TenantAware** + `uniq_assertiva_nome_cache_empresa_cpf` |
| `ImportacaoChurn.numero_pedido` | `unique=True` global | UC `(empresa, numero_pedido)` condicional |
| Demais models Funil/Mailing/Histórico | TenantAware | **já OK** (Etapa 1) |

---

## 2. Migrações 3 fases

| Migração | Conteúdo |
|---|---|
| `0284` | Etapa A: `empresa` null=True (Bio* + Assertiva) |
| `0285` | Etapa B: órfãos → `matriz-fhub` |
| `0286` | Etapa C: `empresa` required + UCs + churn numero_pedido |

---

## 3. Jobs / paths

| Item | Correção |
|---|---|
| `buscar_historico_pap_funil` | loop `empresas_ativas_para_job` + `tenant_context` + `--empresa` |
| `buscar_repescagem_bio_ged` | idem |
| `processar_envio_relatorio_historico_pap` | loop tenant; cache key por slug |
| `MIGRATED_PATHS` | `+/api/crm/repescagem-bio/` |
| IsolamentoFunilTests | + Bio/Assertiva models + rotas export/disparo/mailing/bio |

---

## 4. Verificação

- `python manage.py migrate` 0284–0286 — OK  
- `python manage.py check` — OK  

---

## 5. Fora desta etapa

- Frontend 1:1 (Etapa 3)  
- Suíte jobs completa (Etapa 4)

---

**FIM ETAPA 2 — Frontend em seguida (sem gate).**
