# Esteira — Relatório Etapa 2 (Backend tenant)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino:** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** models TenantAware + UniqueConstraint, migrações 3 fases, paths/API. Sem Frontend (Etapa 3).

---

## 1. Models + UniqueConstraint

| Model | Antes | Depois |
|---|---|---|
| `PendenciaIndevidaAnexo` | `models.Model` sem empresa | **`TenantAwareModel`** + `empresa` obrigatória |
| `GrupoDisparo` | `models.Model` sem empresa | **`TenantAwareModel`** + `UniqueConstraint(empresa, chat_id)` = `uniq_grupo_disparo_empresa_chat_id` |
| Demais models Esteira (config, eventos, sync, Nio, lista, churn…) | TenantAware | **já OK** (Etapa 1) |
| `CredencialRoboPAP` / `CONSULTA_ESTEIRA` | TenantAware | **já OK** |

Nenhum `cpf unique` global de churn reintroduzido.

---

## 2. Migrações 3 fases

| Migração | Conteúdo |
|---|---|
| `0281` | Etapa A: `empresa` null=True em Anexo + GrupoDisparo |
| `0282` | Etapa B: anexo ← registro; grupo ← configs Esteira/Antecipar M2M/FK; órfãos → `matriz-fhub` |
| `0283` | Etapa C: `empresa` required + UC `(empresa, chat_id)` |

Aplicado localmente (SQLite): `[X]` 0281–0283.

---

## 3. DRF / paths / config

### Já OK
- Prefixo `/api/crm/esteira/` em `MIGRATED_PATHS`
- `IsTenantMember` via enforcement global nas APIViews autenticadas
- `get_esteira_vendas_config()` usa `EsteiraVendasConfig.objects` (TenantManager) — documentado que jobs precisam de `tenant_context`
- Sync Z-API de grupos cria `GrupoDisparo` sob o tenant da request

### Ampliado nesta etapa (`tenants/middleware.py`)

- `/api/crm/pendencia-indevida/` — registrar + relatório
- `/api/crm/grupos-disparo/` — ViewSet WPP

### Permissões (inalteradas, auditadas)
Config / Nio / sync / churn / gestão continuam com `is_member` (Dir/BO/Admin ± Supervisor) **além** do tenant — paridade legado.

---

## 4. Verificação

- `python manage.py migrate` 0281–0283 — OK  
- `python manage.py check` — OK  
- `tenants.tests.IsolamentoEsteiraTests` — **10/10 OK** (inclui Anexo, GrupoDisparo, UC chat_id, rotas novas)

---

## 5. Fora desta etapa (Etapa 3 / 4)

- UI Next 1:1 do inventário `ESTEIRA_ETAPA1.md` §2 (`/t/[slug]/esteira` ainda ausente)  
- Regressão jobs sync PAP / lista agendamento / relatórios + testes mudança de status cross-empresa  

---

**FIM ETAPA 2 — aguardando aprovação para Etapa 3 (Frontend).**
