# Vendas — Relatório Etapa 1 (Engenharia Reversa 1:1)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino (WRITE só nas etapas seguintes):** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** somente mapeamento; sem código de aplicação, migração, frontend ou workers nesta etapa.  
**Página canônica UI:** `core/templates/crm_vendas.html` (~2840 linhas, JS inline)  
**Rota página:** `core/urls.py` → `/crm-vendas/` (`CrmVendasView`)  
**API canônica:** `crm_app.views.VendaViewSet` + serializers em `crm_app/serializers.py`  
**Cadastros satélite:** `cadastro_venda_pap.py`, `cadastro_venda_whatsapp.py`  
**Validators:** `core/validators.py` (`validar_cpf` / `validar_cnpj` / `validar_cpf_ou_cnpj`)

> **Nota de produto:** a UI legada é **lista DataTables + formulário modal**, não kanban. A menção a “kanban” no briefing deve ser lida como “lista/gestão premium no Next” com as **mesmas funções** do legado.

---

## 1. Models + UniqueConstraint com `empresa`

### 1.1 `Cliente` (site-record vs fhub)

| Campo | site-record | Unicidade site-record | Estado fhub |
|---|---|---|---|
| `nome_razao_social` | Char(255) | — | igual |
| `cpf_cnpj` | Char(18) | **`unique=True` (global)** | `db_index`; **`UniqueConstraint(empresa, cpf_cnpj)`** = `uniq_cliente_empresa_cpf_cnpj` |
| `email` | Email blank/null | — | igual |
| `classificacao_mei` | MEI/NMEI, indexed | — | igual |
| `classificacao_mei_consultada_em` | DateTime null | — | igual |
| Base | `models.Model` | — | **`TenantAwareModel`** |

`db_table='crm_cliente'`. Sem `unique_together` no legado.

### 1.2 `Venda` — inventário por domínio (campos paritários nos dois repos)

**Base:** site-record `models.Model` → fhub **`TenantAwareModel`**.

| Domínio | Campos |
|---|---|
| Identidade / flags | `reemissao`, `ativo`, `vendedor`, `data_criacao`, `editado_por`, `data_ultima_alteracao`, `forma_entrada` (APP/SEM_APP), `tem_fixo`, `observacoes`, `inclusao`, `gerada_os_automatica`, `bloquear_atualizacao_status_osab`, `classificacao_mei` |
| Pessoa | `cliente` FK, `nome_mae`, `data_nascimento`, `mes_nascimento_pap` (1–12), `cpf_representante_legal`, `nome_representante_legal`, `telefone1`, `telefone2`, `nao_perturbe` |
| Endereço | `cep`, `logradouro`, `numero_residencia`, `complemento`, `bairro`, `cidade`, `estado`, `ponto_referencia` |
| Plano / pagamento | `plano`, `forma_pagamento`, DACC (`banco/agencia/conta/digito`), `data_pagamento`, `valor_pago`, `data_pagamento_comissao` |
| Status catálogo | `status_tratamento`, `status_esteira`, `status_comissionamento`, `motivo_pendencia`, `status_agendamento` |
| Esteira / OS / datas | `ordem_servico` (index, **não unique**), `data_abertura`, `data_pedido`, `data_agendamento`, `periodo_agendamento` (MANHA/TARDE), `data_instalacao`, `data_instalacao_fisica`, `antecipou_instalacao`, `auditor_atual` |
| PAP / Nio | `codigo_sa_ba`, **`pedido_pap`**, `valor_plano_pap`, `vendedor_matricula_pap`, `pap_status_*`, `nio_reagendamento_*` |
| Biometria | `biometria_aprovada`, `biometria_consultada_em`, `biometria_data_apta` |
| Auditoria WPP | `cliente_confirmou_auditoria`, `protocolo_confirmacao_auditoria`, `data_confirmacao_auditoria` |
| Esteira WPP | lembrete instalação, posso antecipar, reagendar consultor/cliente, lista agendamento, boas-vindas (flags/datas/textos) |
| Comissão flags | `antecipacao_comissao`, adiantamento CNPJ, desc. boleto/viabilidade/antecipação, adiantamento sábado (*), `desconto_churn_aplicado_em`, `desconto_recompra_aplicado_em` |

**Permissions Meta (iguais):** `pode_reverter_status`, `can_view_auditoria`, `can_view_esteira`, etc.

### 1.3 Unicidade `Venda`

| | site-record | fhub |
|---|---|---|
| `pedido_pap` | **`unique=True` (global)** | **`UniqueConstraint(empresa, pedido_pap)`** = `uniq_venda_empresa_pedido_pap` |
| `ordem_servico` / `codigo_sa_ba` / protocolos | index / opcional | **sem** unique global (manter assim) |

### 1.4 Catálogos FK usados pela UI Vendas

| Model | Unique legado | UniqueConstraint fhub |
|---|---|---|
| `FormaPagamento` | `nome unique` | `(empresa, nome)` — já |
| `StatusCRM` | `unique_together(nome, tipo)` | `(empresa, nome, tipo)` — já |
| `StatusAgendamento` | `nome unique` | `(empresa, nome)` — já |
| `Operadora` (via Plano) | `nome` / `cnpj` unique | `(empresa, …)` — já |
| `Plano` | — | — |
| `MotivoPendencia` | — | sem constraint (opcional `(empresa, nome)` na Etapa 2 se desejado) |

### 1.5 Satélite crítico: `HistoricoAlteracaoVenda`

| | site-record | fhub |
|---|---|---|
| Base | `models.Model` | **ainda `models.Model`** (sem `empresa`) |
| Campos | `venda` SET_NULL, `usuario` SET_NULL, `data_alteracao`, `alteracoes` JSON | igual |

**Gap Etapa 2:** tornar `TenantAwareModel` + migração 3 fases (isolamento via `empresa`, não só FK venda).

Outros satélites (esteira eventos, boas-vindas, etc.) já são TenantAware no fhub, mas **fora do contrato mínimo da página `crm_vendas.html`** (ver §2) — entram como APIs auxiliares / módulos vizinhos.

### 1.6 Lista explícita Unique → UniqueConstraint

| Model | De global → `(empresa, …)` | Status fhub |
|---|---|---|
| Cliente.`cpf_cnpj` | `(empresa, cpf_cnpj)` | **já** |
| Venda.`pedido_pap` | `(empresa, pedido_pap)` | **já** |
| FormaPagamento.`nome` | `(empresa, nome)` | **já** |
| StatusCRM `(nome, tipo)` | `(empresa, nome, tipo)` | **já** |
| StatusAgendamento.`nome` | `(empresa, nome)` | **já** |
| Operadora nome/cnpj | `(empresa, …)` | **já** |
| HistoricoAlteracaoVenda | N/A (sem unique); **precisa TenantAware** | **GAP** |

---

## 2. UI/UX 100% — inventário `crm_vendas.html`

### 2.1 Shell

- Título: “Vendas” / “Gerencie vendas e acompanhe o status.”
- **3 abas:** Minhas Vendas · Visão de Equipe (Supervisor/Diretoria/BackOffice/Admin) · Dashboard
- **5 pills esteira:** Todos · Pendentes (`PENDENC`) · Agendados · Instalados · Cancelados (+ contadores)
- **Filtros:** busca (CPF/nome/O.S./tel), data início/fim, vendedor (equipe), ativos/inativos (gestão), toggle silenciar WhatsApp (Dir/Admin)
- **Toolbar:** Nova Venda · Boas Vindas · Excel filtro · Baixar Base · Classificar CNPJs · Corrigir razões CNPJ (por perfil)
- **Lista:** DataTables `#tabela-vendas`, pageLength 25, FixedHeader + filtro por coluna
- **Sem kanban** nesta página

### 2.2 Colunas da tabela (11)

ID · Data · Cliente (nome+doc) · Vendedor · Plano · O.S. · Agendamento (data+turno) · Auditoria (tratamento) · Status Esteira · Motivo Pendência · Ações

### 2.3 Wizard origem (`#modal-origem-venda`)

1. Via **APP** / **Sem APP** → seta `forma_entrada`  
2. Tem fixo? → `tem_fixo`  
3. (opcional, flag JWT) Gerada O.S. automática? → `gerada_os_automatica`

### 2.4 Formulário create/edit (`#form-nova-venda`) — campos obrigatórios no Next

| Grupo | `name` / campos | Notas |
|---|---|---|
| Meta | `forma_entrada`, `tem_fixo`, `gerada_os_automatica`, id edição | hiddens |
| Cliente | `cliente_cpf_cnpj`, `cliente_nome_razao_social`, `nome_mae`, `data_nascimento`, `cliente_email` | APP esconde mãe/nasc/email; Sem APP email obrig. |
| Contato | `telefone1`, `telefone2` | máscara BR; 11 dígitos; tel1≠tel2 |
| Representante CNPJ | `cpf_representante_legal`, `nome_representante_legal` | área condicional |
| Plano/status | `plano`, `forma_pagamento`, `status_tratamento`, `status_esteira`, `ordem_servico`, `vendedor`, `data_criacao`, `data_abertura` | plano/pagamento ocultos no create APP; OS/status em edição/gestão |
| Endereço | `cep`, `logradouro`, `numero_residencia`, `complemento`, `bairro`, `cidade`, `estado`, `ponto_referencia` | **oculto no fluxo APP**; ViaCEP |
| Flags | `reemissao`, checkbox enviar WhatsApp (payload `enviar_whatsapp`) | edição |
| Obs | `observacoes` | UPPER |

**Agendamento no create/edit:** **não existe** no form principal — só no modal de reemissão.

### 2.5 Ações por linha

| Ação | Endpoint / comportamento |
|---|---|
| Editar | carrega modal PUT `/api/crm/vendas/{id}/` |
| Excluir | DELETE soft (`ativo=False`) + confirm |
| Reenviar aprovação WhatsApp | `POST …/reenviar-whatsapp-aprovacao/` |
| Reemissão | modal → `POST /api/crm/duplicar-venda/` (OS + data + turno + obs + WPP) |

**Ausentes nesta página (não inventar na Etapa 3 como se fossem do crm_vendas):** botão biometria, aprovar auditoria, kanban.

### 2.6 Modais (8) — contrato Next

1. Origem venda (APP/SEM_APP/fixo/OS auto)  
2. Registrar/Editar venda (form §2.4)  
3. Cliente recorrente (aviso qtd vendas)  
4. Boas Vindas (data → enviar WPP instalados)  
5. Reemissão (OS, data, turno MANHA/TARDE, obs, WPP)  
6. CEP não encontrado / sessão  
7. Detalhe dashboard  
8. Mix (velocidade + pagamento)

### 2.7 Validações / máscaras / APIs auxiliares da UI

- CPF/CNPJ: `static/js/validators.js` + feedback; CNPJ → consultar Receita/BrasilAPI + MEI  
- Cliente existente: busca → modal recorrente  
- ViaCEP: `GET /api/crm/viacep/{cep}/`  
- WhatsApp número: `/crm/verificar-zap/{tel}/` (aviso, **não bloqueia**)  
- Email: regex + `/crm/verificar-email/{email}/`  
- OS: `^(\d{8}|\d-\d{12})$`; obrigatória se INSTALADA/CADASTRADA  
- UPPER em textos (exceto email)

### 2.8 Dashboard

Cards: Registradas · Instaladas · Comissão · Receita operadora (real/proj) → drill-down / Mix.

---

## 3. Regras de negócio + permissões + jobs

### 3.1 Create (`VendaCreateSerializer` + `perform_create`)

1. Valida CPF/CNPJ (`validar_cpf_ou_cnpj`); limpa dígitos.  
2. `Cliente.get_or_create(cpf_cnpj)` — se existe, atualiza nome/e-mail; CNPJ tenta razão BrasilAPI + MEI.  
3. Representante: `validar_cpf` se enviado.  
4. Email obrigatório se `SEM_APP`.  
5. Telefones: 11 dígitos + DDD BR.  
6. Plano inativo bloqueado; Sem APP exige plano; escopo operadora do usuário.  
7. Strings → UPPER (exceto email/obs/mãe conforme serializer).  
8. Status inicial tratamento: **`SEM TRATAMENTO`**.  
9. Vendedor default = user; só Dir/Admin/BackOffice/Supervisor setam outro.  
10. Side effect: WhatsApp “venda recebida” ao vendedor.

### 3.2 Update / destroy

- Somente leitura: **Gerente de Contas**.  
- Bloqueio se `auditor_atual` ≠ user (exceto gestão).  
- OS formato + obrigatória se INSTALADA/CADASTRADA.  
- Campos sensíveis por grupo (`data_criacao`, `data_abertura`, `data_instalacao_fisica`, `antecipacao_comissao`, `bloquear_atualizacao_status_osab`).  
- Automações: CADASTRADA sem esteira → AGENDADO; `reemissao` → AGENDADO; INSTALADA sem comissionamento → PENDENTE; limpa motivo/agenda ao sair de estados.  
- Destroy: soft-delete + histórico.  
- Histórico **não** é signal genérico: hooks explícitos em update/destroy/finalizar/importações.

### 3.3 Signals relevantes

| Signal | Efeito |
|---|---|
| `pre_save` | snapshot; reemissão → AGENDADO |
| `post_save` | quita adiant. sábado se INSTALADA; WPP “cadastrada”; invalida cache comissão; M-10 se INSTALADA+OS+data |

### 3.4 Cadastros satélite (fora do form web, mas regras de gravação)

| Fonte | Status inicial | Extras |
|---|---|---|
| `cadastro_venda_whatsapp` | SEM TRATAMENTO | ViaCEP, MEI; sem WPP na criação |
| `cadastro_venda_pap` | Esteira **AGENDADO** + OS | ViaCEP, DACC, agendamento; **pula auditoria** |

### 3.5 Permissões (`VendaPermission` + grupos)

| Capacidade | Quem |
|---|---|
| Create/read autenticado | autenticados |
| Update object | dono **ou** perms/grupos gestão/auditoria/esteira |
| Delete | `delete_venda` / gestão |
| List `minhas_vendas` | próprio vendedor |
| List `geral` / equipe | Dir/Admin/BO/Auditoria/Qualidade/GC; Supervisor=liderados |
| Recorte mês | Vendedor/Supervisor: mês atual/anterior (busca ≥2 chars ignora período) |
| Export Excel / MEI / corrigir CNPJ | Dir/Admin (+ BO no export) |
| Adiantamentos comissão/CNPJ/sábado | Dir/Admin/(BO no sábado) |

### 3.6 `@action` do `VendaViewSet` (API a espelhar / já parcialmente usadas)

Inclui (não exaustivo de paths auxiliares fora do ViewSet):  
`reenviar_whatsapp_aprovacao`, `enviar_resumo_plano_whatsapp`, `esteira_contadores`, `reagendar_cliente_lote`, `pendentes_auditoria`, `exportar_auditoria_excel`, `resumo_auditoria`, `alocar/liberar/finalizar_auditoria`, `verificar_os_cadastrada`, `classificar_mei_historico`, `consultar_cnpj`, `corrigir_razao_social_cnpj`, `exportar_excel`, toggles/marcar adiantamentos CNPJ/comissão/sábado.

Paths auxiliares da UI: `duplicar-venda`, `enviar-boas-vindas`, `viacep`, `verificar-zap`, `verificar-email`, dashboard-resumo.

### 3.7 Jobs / comandos (Etapa 4)

| Job | Papel | Risco tenant |
|---|---|---|
| Import OSAB BI PAP (scheduler) | atualiza status/vendas | deve iterar `empresa` + credenciais por tenant |
| Sync status esteira PAP | noturno | idem |
| `sincronizar_data_abertura_osab_crm` | alinhamento datas | idem |
| Correções OSAB / workers PAP Celery | fila | nunca Matriz-only silenciosa |

### 3.8 Estado atual no fhub (gap vs legado)

| Camada | Estado |
|---|---|
| Models Cliente/Venda | TenantAware + UniqueConstraints principais **já OK** |
| `HistoricoAlteracaoVenda` | **ainda sem TenantAware** |
| `MIGRATED_PATHS` | `/api/crm/vendas/` e `/api/crm/clientes/` **já migrados** |
| Frontend Next `/t/[slug]/vendas` | **MVP parcial** — ver tabela abaixo |
| Auditoria | consome subset da API de vendas (não substitui CRM Vendas) |

**MVP Next já existente (não é 1:1):**

| Artefato | Cobertura |
|---|---|
| `vendas/page.tsx` + `lista-de-vendas.tsx` | lista simples + link Nova; **sem** abas Minhas/Equipe/Dashboard, pills esteira, filtros data/vendedor, exports, Boas Vindas |
| `vendas/nova/page.tsx` + `formulario-de-venda.tsx` | create enxuto (CPF/nome/email/tels/plano/pagamento); **sem** wizard APP/SEM_APP, endereço ViaCEP, representante, status, OS, reemissão, WPP |
| `vendas/[id]/page.tsx` + `detalhe-da-venda.tsx` | detalhe leitura; **sem** editar modal completo, ações linha reemitir/excluir/reenviar WPP |
| `lib/vendas.ts` + `acoes-vendas.ts` | listar + **só** `criarVenda` |

Contrato Etapa 3 = elevar esse MVP até 100% do inventário §2.

---

## 4. Contrato das próximas etapas (sem executar agora)

### Etapa 2 (Backend) — após seu OK
1. `HistoricoAlteracaoVenda` → TenantAware + migração 3 fases (`matriz-fhub`).  
2. Auditar serializers/ViewSet fhub vs regras §3 (validators, OS, status, permissões).  
3. Confirmar catálogos/MotivoPendencia se faltar UniqueConstraint desejada.  
4. Garantir actions usadas pela UI (`duplicar-venda`, export, MEI, boas-vindas, viacep) com `IsTenantMember`.  
5. **Não** reintroduzir unique global em CPF/`pedido_pap`.

### Etapa 3 (Frontend) — após OK da 2
Recriar `/t/[slug]/vendas` 1:1 com §2 (abas, pills, filtros, tabela, 8 modais, form APP/SEM_APP, dashboard). Tailwind + componentes do design system fhub; funções idênticas (lista, não inventar kanban).

### Etapa 4 — após OK da 3
Jobs OSAB/PAP/esteira com `empresas_ativas_para_job` + `tenant_context`; testes isolamento Cliente/Venda/Histórico; `manage.py check`.

---

## Anexos — arquivos canônicos site-record

- `core/templates/crm_vendas.html`
- `static/js/validators.js`, `static/js/auth.js`
- `crm_app/models.py` (`Cliente`, `Venda`, `HistoricoAlteracaoVenda`)
- `crm_app/views.py` (`VendaViewSet`)
- `crm_app/serializers.py` (Create/Update/Detail/List)
- `crm_app/cadastro_venda_pap.py`, `cadastro_venda_whatsapp.py`
- `core/validators.py`
- `crm_app/scheduler.py` / management commands OSAB/PAP (jobs)

---

**FIM ETAPA 1 — aguardando aprovação para Etapa 2 (Backend).**
