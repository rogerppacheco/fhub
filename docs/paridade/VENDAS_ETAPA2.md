# Vendas — Relatório Etapa 2 (Backend tenant)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino:** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** models TenantAware + UniqueConstraint, migrações 3 fases, DRF/`MIGRATED_PATHS`. Sem Frontend (Etapa 3).

---

## 1. Models + UniqueConstraint

| Model | Antes | Depois |
|---|---|---|
| `Cliente` | TenantAware + `uniq_cliente_empresa_cpf_cnpj` | **já OK** (sem mudança) |
| `Venda` | TenantAware + `uniq_venda_empresa_pedido_pap` | **já OK** |
| `HistoricoAlteracaoVenda` | `models.Model` sem empresa | **`TenantAwareModel`** + `empresa` obrigatória |
| `MotivoPendencia` | TenantAware sem unique | **`UniqueConstraint(empresa, nome)`** = `uniq_motivo_pendencia_empresa_nome` |
| FormaPagamento / StatusCRM / StatusAgendamento / Operadora | constraints por empresa | **já OK** |

Nenhum unique global de CPF/`pedido_pap` reintroduzido.

---

## 2. Migrações 3 fases — HistoricoAlteracaoVenda

| Migração | Conteúdo |
|---|---|
| `0278` | Etapa A: `empresa` null=True |
| `0279` | Etapa B: com venda → `empresa` da venda; sem venda → Matriz (`matriz-fhub`) |
| `0280` | Etapa C: `empresa` required + constraint MotivoPendencia |

Aplicado localmente (SQLite): `[X]` 0278–0280 (e cadeia pendente 0254–0277 aplicada neste ambiente de teste).

---

## 3. DRF / paths

### Já OK (auditoria)
- `VendaViewSet` + `VendaPermission` + validators CPF/CNPJ em `create`/`update`
- `VendaCreateSerializer` / `VendaUpdateSerializer` com regras APP/SEM_APP, OS, status, escopo operadora
- `IsTenantMember` via enforcement global; managers de catálogo filtrados por tenant
- `MIGRATED_PATHS` já tinha `/api/crm/vendas/` e `/api/crm/clientes/`

### Ampliado nesta etapa (`tenants/middleware.py`)

Rotas da UI `crm_vendas.html` que **não** caíam sob `/vendas/`:

- `/api/crm/duplicar-venda/`
- `/api/crm/dashboard-resumo/`
- `/api/crm/planos/`, `/formas-pagamento/`, `/status/`, `/motivos-pendencia/`, `/status-agendamento/`
- `/api/crm/viacep/`
- `/api/crm/verificar-zap/`, `/api/crm/whatsapp/verificar/`, `/api/crm/verificar-email/`
- `/api/crm/lista-vendedores/`
- `/api/crm/clientes/dados-cnpj/`

`enviar-boas-vindas` já coberto pelo prefixo `/api/crm/vendas/`.

### Reemissão
`reemissao_venda_service.duplicar` usa `Venda.objects.get` — sob `tenant_context` da request (middleware) só enxerga a empresa corrente.

---

## 4. Verificação

- `python manage.py check` — OK  
- `makemigrations --check` apontou drifts **não relacionados** (funil/conversacao/credencial PAP Meta) — **não** gerados nesta etapa  
- Confirmação: `HistoricoAlteracaoVenda` ⊂ TenantAware; `empresa.null=False`; paths `exige_tenant` OK

---

## 5. Fora desta etapa (Etapa 3 / 4)

- UI Next 1:1 do inventário `VENDAS_ETAPA1.md` §2  
- Testes de isolamento Cliente/Venda/Histórico + jobs OSAB/PAP por empresa  

---

**FIM ETAPA 2 — aguardando aprovação para Etapa 3 (Frontend).**
