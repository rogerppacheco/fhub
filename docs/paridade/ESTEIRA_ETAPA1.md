# Esteira — Relatório Etapa 1 (Engenharia Reversa 1:1)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino (WRITE só nas etapas seguintes):** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** somente mapeamento; sem código de aplicação, migração, frontend ou workers nesta etapa.  
**Página canônica UI:** `core/templates/esteira.html` (~6220 linhas, JS inline + axios/fetch)  
**Rota página:** Área Interna → Esteira (template Django)  
**API canônica:** prefixo `/api/crm/esteira/` + actions em `VendaViewSet` + `/api/crm/tratamento/` + `/api/crm/pendencia-indevida/`  
**Utils:** `esteira_eventos_utils.py`, `esteira_config_utils.py`

> **Nota de produto:** a UI legada é **lista operacional tabbed + modais Bootstrap**, não kanban. Board/tabelas premium no Next devem preservar as **mesmas funções** (abas, filtros, avanço de status, Nio, sync PAP, churn, lista agendamento).

---

## 1. Models + UniqueConstraint com `empresa`

### 1.1 Núcleo Esteira / Eventos / Jobs

| Model | site-record base | Unicidade site-record | Estado fhub | GAP Etapa 2 |
|---|---|---|---|---|
| `EsteiraVendasConfig` | `models.Model` (singleton de facto) | sem unique formal | **`TenantAwareModel`** + `UniqueConstraint(empresa)` = `uniq_esteira_vendas_config_empresa` | **já OK** |
| `VendaEsteiraEvento` | `models.Model` | índices `(venda, tipo, criado_em)` — sem unique | **`TenantAwareModel`** | **já OK** (sem unique global a reexpressar) |
| `PendenciaIndevidaRegistro` | `models.Model` | — | **`TenantAwareModel`** | **já OK** |
| `PendenciaIndevidaAnexo` | `models.Model` | — | **ainda `models.Model`** (só FK → registro) | **GAP:** tornar `TenantAwareModel` + migração 3 fases (`matriz-fhub`), ou herdar empresa do registro em save — preferência TenantAware |
| `PendenciaClienteMsgEnviada` | `models.Model` | — | **`TenantAwareModel`** | **já OK** |
| `SyncStatusEsteiraExecucao` | `models.Model` | — | **`TenantAwareModel`** | **já OK** |
| `NioReagendamentoExecucao` | `models.Model` | — | **`TenantAwareModel`** | **já OK** |
| `NioReagendamentoItem` | `models.Model` | — | **`TenantAwareModel`** | **já OK** |
| `ListaAgendamentoVendedorEnviado` | `models.Model` | índices data/periodo/vendedor | **`TenantAwareModel`** | **já OK** |
| `ListaAgendamentoVendedorSessao` | `models.Model` | — | **`TenantAwareModel`** | **já OK** |
| `ChurnConsultaDebitoLote` | `models.Model` | — | **`TenantAwareModel`** | **já OK** |
| `ChurnConsultaDebitoNio` | `models.Model` | **`cpf unique=True` (global)** | **`TenantAwareModel`** + `UniqueConstraint(empresa, cpf)` | **já OK** |
| `SessaoTratamento` (módulo `ESTEIRA` / `AUDITORIA`) | `models.Model` | índices compostos | **`TenantAwareModel`** | **já OK** (Auditoria já cobriu) |
| `RelatorioTratamentoConfig` | singleton | — | **`TenantAwareModel`** + unique por empresa (Auditoria) | **já OK** |
| `AnteciparInstalacaoConfig` (+ relatório esteira GC) | singleton | — | **`TenantAwareModel`** | **já OK** (Auditoria/satélite) |
| `GrupoDisparo` (M2M configs WPP) | `models.Model` | — | **ainda `models.Model`** | **GAP adjacente:** TenantAware + unique `(empresa, chat_id)` se a Esteira grava grupos por tenant |
| `CredencialRoboPAP` (`CONSULTA_ESTEIRA`) | `usuarios` | — | **`TenantAwareModel`** + UC `(empresa, funcao, matricula)` | **já OK** |
| Satélites WPP (`LembreteInstalacaoEnviado`, `PossoAntecipar*`, `PossoReagendar*`, `ReagendamentoClienteSessao`) | `models.Model` | — | **`TenantAwareModel`** | **já OK** |

### 1.2 `Venda` — campos/domínio consumidos pela Esteira (já TenantAware no fhub)

Domínios usados pela página (não lista exaustiva de todos os campos):

| Domínio | Campos / flags |
|---|---|
| Status | `status_esteira`, `motivo_pendencia`, `status_agendamento` |
| Agenda | `data_agendamento`, `periodo_agendamento` (MANHA/TARDE), `data_instalacao`, `data_instalacao_fisica`, `antecipou_instalacao` |
| OS / PAP | `ordem_servico`, `pedido_pap`, flags bloqueio OSAB |
| WPP esteira | lembrete instalação, posso antecipar, posso reagendar consultor/cliente, lista agendamento (`vendedor_lista_*`, `data_envio_lista_agendamento`, …) |
| Nio | `nio_reagendamento_*` |
| Comissão flags na esteira | adiantamento sábado / CNPJ (ações lote) |
| Permissions Meta | `can_view_esteira`, `can_view_gestao_esteira`, `can_export_agendados_pendentes_esteira`, `pode_reverter_status`, … |

Unicidades `Venda`/`Cliente` relevantes: já `(empresa, pedido_pap)` / `(empresa, cpf_cnpj)` no fhub (módulo Vendas).

### 1.3 Lista explícita Unique → UniqueConstraint

| Model / campo | De global → `(empresa, …)` | Status fhub |
|---|---|---|
| `ChurnConsultaDebitoNio.cpf` | `(empresa, cpf)` | **já** |
| `EsteiraVendasConfig` singleton | `(empresa)` | **já** |
| Demais models da §1.1 | N/A (sem unique global) | TenantAware **já** (exceto anexo / GrupoDisparo) |
| `PendenciaIndevidaAnexo` | N/A; **precisa TenantAware** | **GAP** |
| `GrupoDisparo` | N/A; **precisa TenantAware** se isolamento WPP por empresa | **GAP adjacente** |

### 1.4 Isolamento já testado no fhub

`tenants.tests.IsolamentoEsteiraTests` cobre models da esteira + rotas:
`/api/crm/esteira/config/`, `sync-status-pap/status/`, `nio-reagendamento/status/`, `churn-tratamento/`, `gestao-aproveitamento/`.

`MIGRATED_PATHS` já inclui prefixo `/api/crm/esteira/`.

---

## 2. UI/UX 100% — inventário `esteira.html`

### 2.1 Shell / abas

| Aba (`data-tab`) | Função |
|---|---|
| `TODOS` | Lista geral com filtro de status esteira |
| `AGENDADO` | Agendados + faixa de datas + turno + status agendamento |
| `PENDEN` | Pendentes + tipo/motivo pendência |
| `INSTALADAS` | Instaladas + painel filtros + antecipação + Excel + CNPJ semana |
| `VENDAS_TOTAIS` | Visão ampla + filtros + Excel (perfil gestão) |
| `GESTAO_APROVEITAMENTO` | Indicadores de aproveitamento (gestão) |
| `CHURN_TRATAMENTO` | Lista churn + ranking consultores + débitos Nio |
| `TEMPO_TRATAMENTO` | Cronômetro / relatório tempo (módulo ESTEIRA) |

Paginação chrome: primeira/ant/próx/última, input página, page size.

### 2.2 Filtros operacionais

| Filtro | Onde |
|---|---|
| Busca CPF / OS (`#filtro-busca`) | chrome global |
| Faixa datas agendamento (`#abas-esteira-datas`) | aba AGENDADO |
| Turno MANHA/TARDE | contextual AGENDADO |
| Status agendamento | select contextual |
| Tipo pendência CLIENTE/TECNICA + motivo | painel avançado PENDEN |
| Status esteira (composição TODOS) | select avançado |
| Retorno cliente (reagendar) | select chrome |
| Filtros por coluna (cabeçalho) | menu Mais ações |
| Painéis Instaladas / Agendados / Vendas Totais | vendedor + intervalo datas |
| Churn: mês, situação débito Nio, sub-abas lista/ranking | aba Churn |

### 2.3 Ações de chrome / menu “Mais”

| Ação | API / efeito |
|---|---|
| Consultar status PAP (aba) | `/api/crm/esteira/consulta-status-pap/*` |
| Cancelar consulta PAP | idem cancelar |
| Nio reagendamento massa | `/api/crm/esteira/nio-reagendamento/iniciar/` |
| Cancelar Nio | `.../cancelar/` |
| Reagendar cliente (WPP lote filtros) | action vendas / serviço reagendar cliente |
| Toggle envio WhatsApp ao mudar status | flag UI local + backend no save |
| Adiantamento sábado em lote | modal + API comissão/esteira |
| Export agendamentos do dia | `/api/crm/esteira/exportar-agendamentos/?data=` |
| Export Agendados+Pendentes | `/api/crm/esteira/exportar-agendados-pendentes/` (+ perm) |
| Relatório pendências indevidas | modal + export |
| Export pedidos ajuda GC | modal compartilhado Auditoria |
| Config WhatsApp BackOffice | `/api/crm/esteira/config/` |
| Config relatório pend. CLIENTE | config + `/esteira/relatorio-pendencia-cliente/enviar/` |
| Enviar lembrete instalação | `/api/crm/esteira/enviar-lembrete-instalacao/` |
| Excel Instaladas / Agendados / Totais | `/api/crm/vendas/exportar-excel/?flow=esteira_*` |

### 2.4 Modais (contrato Next = 100%)

| Modal id | Campos / ações |
|---|---|
| `modal-editar-venda` | edição completa + `edit-status-esteira` (avanço) → `salvarEdicaoVenda` |
| `modal-agendamento` | OS* + data + período → `salvarAgendamento` (→ AGENDADO) |
| `modal-status-agendamento` | substatus do dia → `salvarStatusAgendamentoEsteira` |
| `modal-instalacao` | data instalação + antecipou + boas-vindas WPP → `salvarInstalacao` |
| `modal-pendencia` | motivo + obs + painel pendência indevida (anexos) + WPP cliente → `salvarPendencia` |
| `modal-enviar-wpp-cliente` | confirmação envio WPP ao marcar pendência CLIENTE |
| `modal-config-esteira` | WhatsApp BackOffice |
| `modal-relatorio-pend-cliente` | ativo, horários, grupos Z-API, teste envio |
| `modal-relatorio-pend-indevidas` | período → Excel |
| `modal-adiant-sabado-lote` | data sábado → prévia / marcar |
| `modal-marcar-adiant-sabado` | unitário |
| `modal-enviar-lembrete` | data/turno → envio WPP lembrete |
| `modal-pedido-ajuda-gc` (partial) | contexto esteira → `/pedido-ajuda-gc/` |
| `modal-export-ajuda-gc` (partial) | export acionamentos GC |

**Nio:** **não há modal Bootstrap** — só `confirm()` + badge `#nio-reagendamento-badge` + poll status.

### 2.5 Ações por linha (status / Nio / lista vendedor)

Grid `montarGridAcoesEsteira`: copiar endereço/telefone · Posso reagendar? (PENDEN) · Posso antecipar? (AGENDADO futuro) · Nio unitário (7029 + CLIENTE + CPF) · Editar · Ajuda GC.

Avanço via `<select class="status-select">` → modais por destino (AGENDADO / INSTALADA / PENDEN|CANCEL) ou PATCH direto.

- Coluna **lista agendamento vendedor**: **somente leitura** (Ciente / Reagendar / Aguardando). Disparo = scheduler diário, **sem botão “enviar lista” nesta página**.
- Sessão tempo: `/api/crm/tratamento/{iniciar,ping,encerrar}/` + aba Tempo (`painel_tempo_tratamento.js`).
- Antecipação na aba Instaladas (painel inline por venda).
- Filtros de coluna (`fc-*`): client-side; Nio/PAP/reagendar-cliente **não** enviam `fc-*` (avisam no confirm).

### 2.6 Estado atual Next (`fhub/frontend`)

| Artefato | Cobertura |
|---|---|
| `/t/[slug]/esteira` | **ausente em `src/`** (só artefatos `.next` residuais) |
| Componentes `components/esteira/*` | **inexistentes** |

Contrato Etapa 3 = criar do zero a paridade §2 (não inventar kanban).

---

## 3. Regras de negócio, services e permissões

### 3.1 Services / APIs (site-record → papel)

| Artefato | Papel | Efeitos / risco tenant |
|---|---|---|
| `esteira_sync_status_pap_service` + command `sync_status_esteira_pap` | Job noturno/manual: consulta PAP STATUS em AGENDADO/PENDENCIADA; atualiza status/eventos | **fhub command já** itera `empresas_ativas_para_job` + `tenant_context` (Vendas E4); validar service não vazar BO/credencial cross-tenant |
| `esteira_consulta_status_pap_*` | Consulta PAP **da aba atual** com matrícula do usuário | request-scoped; grupos Dir/BO/Admin (Supervisor só status) |
| `esteira_nio_reagendamento_api` + service Nio WPP | Unitário/massa bot 7029 CLIENTE; execuções + itens | Dir/BO/Admin; Supervisor lê status |
| `esteira_pendencia_cliente_service` | Ao marcar pendência tipo CLIENTE → WPP cliente + botão BackOffice (`EsteiraVendasConfig`) | precisa config **da empresa** |
| `esteira_lista_agendamento_vendedor_service` | Job diário: imagem + botões ciência/reagendar; sessões WhatsApp | **fhub** já tem loop tenant no scheduler path |
| `esteira_posso_antecipar_service` / `esteira_posso_reagendar_service` | WPP vendedor/consultor opções de data | por venda/tenant |
| `esteira_churn_tratamento_api` | Lista churn × OS CRM + ranking; lotes débito Nio | Dir/BO/Admin (+ `pode_acessar_recurso_funil`); **cpf único por empresa** |
| `esteira_gestao_aproveitamento_api` | Indicadores aproveitamento | Dir/BO/Admin; Supervisor escopo reduzido |
| `esteira_eventos_utils` | Timeline `VendaEsteiraEvento` (status, pendência, agenda, instalação, msg) | grava sob tenant da venda |
| `services/relatorio_esteira_gc_service` | Relatório volume esteira → GC | **já** `empresas_ativas_para_job` no fhub |
| `services/relatorio_pendencia_cliente_service` | Relatório WPP pend. CLIENTE por vendedor | **já** loop tenant no fhub |
| `tempo_tratamento_service` / rotas `/tratamento/` | Sessões `SessaoTratamento` módulo ESTEIRA | já isolado (Auditoria) |

### 3.2 Rotas `/api/crm/esteira/` (espelho urls)

```
exportar-agendamentos/
exportar-agendados-pendentes/
enviar-lembrete-instalacao/
posso-antecipar/<venda_id>/
posso-reagendar/<venda_id>/
sync-status-pap/{iniciar,cancelar,status}/
consulta-status-pap/{iniciar,cancelar,status}/
nio-reagendamento/{iniciar,cancelar,status}/
nio-reagendamento/<venda_id>/
gestao-aproveitamento/
churn-tratamento/
churn-tratamento/debitos-nio/
churn-tratamento/debitos-nio/<pk>/cancelar/
config/
relatorio-pendencia-cliente/enviar/
```

Satélites: `/api/crm/pendencia-indevida/registrar/`, `/api/crm/tratamento/*`, exports `VendaViewSet`, adiantamentos comissão.

### 3.3 Permissões (`is_member` / Meta)

| Capacidade | Quem |
|---|---|
| Ver esteira | `can_view_esteira` / perfil operacional |
| Gestão / Vendas Totais / indicadores | `can_view_gestao_esteira` ou grupos Diretoria/BackOffice/Admin (+ Supervisor parcial) |
| Sync PAP iniciar/cancelar | Diretoria, BackOffice, Admin |
| Sync/consulta status (ler) | + Supervisor |
| Nio iniciar/cancelar/unitário | Diretoria, BackOffice, Admin |
| Nio status | + Supervisor |
| Churn tratamento | Diretoria, BackOffice, Admin |
| Export Agendados+Pendentes | `can_export_agendados_pendentes_esteira` |
| Reverter status | `pode_reverter_status` |
| Config WPP / relatório pend. cliente | gestão (Dir/BO/Admin) |

No fhub: enforcement global `IsTenantMember` + grupos; Etapa 2 deve **auditar** cada view vs tabela acima (não reabrir Matriz-only).

### 3.4 Jobs / commands (Etapa 4)

| Job | Papel | Estado fhub |
|---|---|---|
| `sync_status_esteira_pap` (scheduler 22h) | Sync PAP noturno | command **já** multi-tenant |
| Lista agendamento vendedor | disparo periódico | service com loop tenant |
| Relatório esteira GC | WhatsApp GC | **já** loop |
| Relatório pendência cliente | WhatsApp grupos | **já** loop |
| Encerrar sessões tratamento ociosas | timeout ESTEIRA/AUDITORIA | **já** (Auditoria E4) |

---

## 4. Estado atual no fhub (gap vs legado)

| Camada | Estado |
|---|---|
| Models Esteira (maioria) | TenantAware + constraints principais **já OK** |
| `PendenciaIndevidaAnexo` / `GrupoDisparo` | **ainda sem TenantAware** |
| Services/APIs `esteira_*.py` | **já portados** no fhub (sync/consulta PAP, Nio, churn, gestão, WPP) — Etapa 2 = auditar `get_esteira_vendas_config()` / `.first()` e permissões |
| Commands/jobs (sync PAP, lista agend., relatórios) | loop `empresas_ativas_para_job` **já** em vários caminhos; regressão na Etapa 4 |
| `MIGRATED_PATHS` `/api/crm/esteira/` | **já** |
| Testes isolamento models/rotas chave | `IsolamentoEsteiraTests` **já** |
| Frontend Next `/t/[slug]/esteira` | **ausente em `src/`** — Etapa 3 |

---

## 5. Contrato das próximas etapas (sem executar agora)

### Etapa 2 (Backend) — após seu OK
1. `PendenciaIndevidaAnexo` → TenantAware + migração 3 fases (`matriz-fhub`).  
2. Avaliar `GrupoDisparo` TenantAware (afeta configs WPP da esteira).  
3. Auditar ViewSets/APIViews esteira vs §3 (`IsTenantMember` + `is_member` grupos) e `esteira_config_utils` por empresa.  
4. Ampliar testes de rotas satélite (`pendencia-indevida`, exports) se faltarem.  
5. Confirmar services sync/consulta PAP sem Matriz-only silenciosa.  
6. **Não** reintroduzir `cpf unique` global em churn.

### Etapa 3 (Frontend) — após OK da 2
Recriar `/t/[slug]/esteira` 1:1 com §2 (8 abas, filtros, 12 modais, Nio, sync PAP, churn, lista agendamento, tempo). Tailwind + design system fhub; funções idênticas.

### Etapa 4 — após OK da 3
Regressão jobs multi-tenant; testes isolamento mudança de status esteira cross-empresa; `manage.py check`; fechar ciclo 1:1.

---

## Anexos — arquivos canônicos site-record

- `core/templates/esteira.html`
- `crm_app/models.py` (classes §1)
- `crm_app/esteira_*_{api,service}.py`, `esteira_eventos_utils.py`, `esteira_config_utils.py`
- `crm_app/services/relatorio_esteira_gc_service.py`, `relatorio_pendencia_cliente_service.py`, `nio_reagendamento_whatsapp_service.py`
- `crm_app/management/commands/sync_status_esteira_pap.py`
- `crm_app/urls.py` (bloco esteira)

---

**FIM ETAPA 1 — aguardando aprovação para Etapa 2 (Backend).**
