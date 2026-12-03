# Funil — Relatório Etapa 1 (Engenharia Reversa 1:1)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino (WRITE só nas etapas seguintes):** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** somente mapeamento; sem código de aplicação, migração, frontend ou workers nesta etapa.  
**Página canônica UI:** `core/templates/funil-vendas.html` (~3407 linhas, JS inline)  
**Rota página:** Área Interna → Funil de vendas  
**API canônica:** `/api/crm/funil-venda-wpp/`, `/api/crm/funil-templates/`, `/api/crm/funil-tratar/`, `/api/crm/mailings/`, histórico PAP  
**Docs prévios:** `docs/paridade/B3_FUNIL.md` (resumo onda)

> **Nota de produto:** UI legada = **abas tipadas + filtros + seleção/disparo WPP + mailing**, não kanban. Next deve preservar as mesmas funções.

---

## 1. Models + UniqueConstraint com `empresa`

### 1.1 Núcleo Funil / Mailing / Histórico PAP

| Model | site-record | Unicidade site-record | Estado fhub | GAP Etapa 2 |
|---|---|---|---|---|
| `FunilVendaWppTentativa` | `models.Model` | — | **TenantAware** (0257–0259) | **já OK** |
| `FunilVendaWppEvento` | `models.Model` | — | **TenantAware** | **já OK** |
| `HistoricoPapPedido` | `models.Model` | `numero_pedido unique=True` **global** | **TenantAware** + `uniq_historico_pap_pedido_empresa_numero` | **já OK** |
| `HistoricoPapBusca` | `models.Model` | — | **TenantAware** | **já OK** |
| `FunilTemplateEnvio` | `models.Model` | — | **TenantAware** | **já OK** |
| `MailingLote` / `MailingContato` / `MailingEnvio` | `models.Model` | contato UC composto no legado | **TenantAware** | **já OK** |
| `FunilTratamento` | `models.Model` | `uniq_funil_tratamento_aba_ref` | **TenantAware** + `uniq_funil_tratamento_empresa_aba_ref` | **já OK** |
| `ConfigDisparoFunil` | `models.Model` | `aba unique=True` **global** | **TenantAware** + `uniq_config_disparo_funil_empresa_aba` | **já OK** |
| `FunilDisparoLote` | `models.Model` | — | **TenantAware** | **já OK** |

Nenhum model Funil núcleo ainda sem `empresa` obrigatória.

### 1.2 Isolamento já testado no fhub

`tenants.tests.IsolamentoFunilTests` cobre models + rotas:
`funil-venda-wpp/tentativas/`, `historico-pap/pedidos/`, `funil-templates/config-disparo/`, `funil-tratar/`, `mailings/`.

`MIGRATED_PATHS` já inclui prefixos funil / mailings / histórico.

---

## 2. UI/UX 100% — inventário `funil-vendas.html`

### 2.1 Shell / abas (`data-tipo`)

| Aba | Função |
|---|---|
| `INTERESSE` | Histórico PAP interesse + filtros + disparo templates |
| `PRE_VENDA` | Idem pré-venda |
| `VENDA` | Idem venda |
| `CHURN` | Repescar churn (lista dedicada) |
| `BIO` | Repescagem biometria |
| `MAILING` | Lotes/contatos mailing + disparo elegíveis / reenvio falhas |

Paginação, contagem, chips de filtro ativos.

### 2.2 Chrome / ações

| Ação | API / efeito |
|---|---|
| Nova busca PAP (online) | histórico PAP / robô PAP |
| Excel filtrado da aba | `historico-pap/exportar/` |
| Enviar selecionados / filtrados | `funil-templates` disparo massa (`IDS` / `FILTROS`) |
| Config disparo (janela + cota/aba) | `funil-templates/config-disparo/` |
| Marcar tratamento | `funil-tratar/` |
| Mailing: disparar lote / elegíveis / reenviar falhas | `/api/crm/mailings/` |
| Assertiva match lote (quando existir) | action dedicada |

### 2.3 Filtros operacionais (inventário mínimo)

Busca, status PAP, PDV, biometria, repescável, datas, chips clear — varia por aba (PAP vs Churn/Bio/Mailing).

### 2.4 Estado Next atual (`/t/[slug]/funil`)

| Item | Estado |
|---|---|
| Abas tipadas (interesse…tentativas) | **parcial** — modelos/nav OK |
| Listas histórico / mailing / tentativas | **parcial** |
| `BarraAcoesFunil` (PAP online, disparo, config, export) | **existe** mas **não ligada** em `page.tsx` |
| Export route | verificar/completar na Etapa 3 |
| Churn/Bio | fallback genérico — **GAP** vs loaders dedicados do legado |
| Seleção em massa + checkboxes | **GAP** |

Contrato Etapa 3 = elevar até 100% do inventário §2 (funções idênticas; visual design system fhub).

---

## 3. APIs / jobs

### 3.1 Paths (já migrados)

- `/api/crm/funil-venda-wpp/` (tentativas, histórico-pap, export)
- `/api/crm/funil-templates/` (config-disparo, disparo)
- `/api/crm/funil-tratar/`
- `/api/crm/mailings/`

### 3.2 Jobs / commands (Etapa 4 — auditar)

| Job | Estado fhub | GAP |
|---|---|---|
| `funil_dispatch_service.processar_lotes_em_disparo` | **já** loop `empresas_ativas_para_job` | — |
| `mailing_dispatch_service.processar_lotes_em_disparo` | **já** loop tenant | — |
| `buscar_historico_pap_funil` (scheduler) | **sem** loop tenant / `--empresa` — Matriz-only de facto | **GAP Etapa 2/4** |
| `enviar_relatorio_historico_pap` | auditar na Etapa 4 | confirmar tenant |

---

## 4. Estado atual no fhub (gap vs legado)

| Camada | Estado |
|---|---|
| Models Funil/Mailing/Histórico | TenantAware + UC por empresa **já OK** |
| `MIGRATED_PATHS` + IsolamentoFunilTests | **já** |
| Dispatch funil/mailing | **já** multi-tenant |
| Command busca histórico PAP | **GAP** multi-tenant |
| Frontend Next | MVP parcial — **Etapa 3** |

---

## 5. Contrato das próximas etapas (sem executar agora)

### Etapa 2 (Backend) — após seu OK
1. `buscar_historico_pap_funil` (+ service) → `empresas_ativas_para_job` + `tenant_context` + `--empresa`.  
2. Auditar `relatorio_historico_pap_service` e credenciais PAP por empresa (não Matriz-only).  
3. Ampliar testes de rotas (export histórico, disparo) se faltarem.  
4. **Não** reintroduzir `numero_pedido` / `ConfigDisparoFunil.aba` unique global.

### Etapa 3 (Frontend) — após OK da 2
Elevar `/t/[slug]/funil` 1:1 com §2: ligar barra de ações, filtros, seleção/disparo, config, export, loaders Churn/Bio/Mailing dedicados.

### Etapa 4 — após OK da 3
Regressão jobs multi-tenant (busca PAP + dispatch); testes isolamento cross-empresa; `manage.py check`; fechar ciclo 1:1.

---

## Anexos — arquivos canônicos site-record

- `core/templates/funil-vendas.html`
- `crm_app/models.py` (classes §1)
- APIs funil / mailing / histórico PAP
- `management/commands/buscar_historico_pap_funil.py`

---

**FIM ETAPA 1 — aguardando aprovação para Etapa 2 (Backend).**
