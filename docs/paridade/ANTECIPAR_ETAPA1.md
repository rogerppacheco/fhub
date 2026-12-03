# Antecipar Instalação — Relatório Etapa 1

**Fonte:** `site-record/core/templates/antecipar-instalacao.html` (~79kB)  
**Destino:** `fhub` · **2026-12-02** · só mapeamento.  
**Doc prévio:** `C3_ANTECIPAR.md` (resumo OK; UI Next já existe mas parcial).

---

## 1. Models / paths

| Model | Estado | GAP E2 |
|---|---|---|
| `AnteciparInstalacaoConfig` | TenantAware + `uniq_antecipar_config_empresa` | **já OK** |
| `AnteciparInstalacaoSolicitacao` | TenantAware | **já OK** |
| `GrupoDisparo` (destinos) | TenantAware (Esteira E2) | **já OK** |

`MIGRATED_PATHS`: `/api/crm/antecipar-instalacao/` — **já OK**.  
Isolamento parcial em `IsolamentoAuditoriaTests` (config/solicitação); **GAP:** rotas buscar/solicitar/historico/resposta no suite dedicado.

---

## 2. UI legado → Next

| Aba | Legado | Next atual | GAP E3 |
|---|---|---|---|
| Solicitar | buscar + tipos antecipação/reparo/instalação física | busca + solicitar genérico | tipos + campos reparo |
| Configuração | GET + editar PATCH (GC, grupos, tels, relatório) | **só leitura** | formulário PATCH |
| Histórico | lista + export + resposta GC | lista + export | registrar resposta GC |

APIs: `buscar/`, `solicitar/`, `config/` (GET/PATCH), `historico/`, `historico/exportar/`, `solicitacao/<pk>/resposta/`.

---

## 3. Workers

`processar_relatorio_esteira_gc` → `processar_envio_relatorio_esteira_gc()` **já** loop tenant (config Antecipar).  
**GAP E4:** teste formal isolamento.

---

## 4. Plano 2→4

1. E2 IsolamentoAnteciparTests (rotas).  
2. E3 config editável + histórico resposta GC + tipos solicitar.  
3. E4 teste job relatório GC.

---

**FIM ETAPA 1.**
