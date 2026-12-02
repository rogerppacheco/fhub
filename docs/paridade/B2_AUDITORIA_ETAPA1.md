# B2 — Auditoria — Relatório Etapa 1 (Engenharia Reversa 1:1)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Documento gerado em:** 2026-12-02  
**Escopo:** somente mapeamento; sem código de aplicação, migração, frontend ou workers nesta etapa.  
**Página canônica UI:** `core/templates/auditoria.html` (~4976 linhas) + partials + `static/js/painel_tempo_tratamento.js`  
**Rota página:** `core/urls.py` → `/auditoria/` (`AuditoriaView`); também espelhado em `gestao_equipes/urls.py`.

---

## 1. Models + unique → UniqueConstraint com empresa

### 1.1 Inventário site-record (legado single-tenant)

| Model | Arquivo / linhas approx. | Papel | Unicidade no site-record |
|---|---|---|---|
| `AuditoriaLigacao` | `crm_app/models.py` ~5037–5100 | Ligação gravada (Sonax/Zenvia) ligada a `Venda` | Sem unique; índices em `status`, `provider_call_id`, etc. |
| `AuditoriaSemSlotGC` | ~2870–2915 | Histórico envio máscara Sem SLOT | Sem unique |
| `DemandaInclusaoViabilidade` | ~2918–2979 | Fila Inclusão/Viabilidade (WhatsApp → Forms) | `protocolo` **unique global** |
| `SessaoTratamento` | ~5917–5988 | Cronômetro server-side (AUDITORIA/ESTEIRA) | Sem unique; vários indexes |
| `RelatorioTratamentoConfig` | ~5991–6024 | Singleton operacional do relatório WPP | Sem unique (de facto singleton) |
| `PedidoAjudaGc` | ~2649–2704 | Histórico pedido ajuda/socorro GC | Sem unique |
| `EtapaErroAjudaGc` | ~2623–2646 | Catálogo “etapa do erro” | `unique_together = (contexto, nome)` |
| `AnteciparInstalacaoConfig` | ~2539–2620 | Config GC + destinos Sem SLOT / Antecipar | Sem unique (de facto singleton `.first()`) |

**Campos-chave por model (site-record):**

#### `AuditoriaLigacao`
- FKs: `venda`, `auditor`
- `provedor`: `ZENVIA` | `SONAX` (default `ZENVIA` no model; runtime resolve Sonax primeiro)
- `status`: `INICIADA` | `PROCESSANDO` | `FINALIZADA` | `ARQUIVADA` | `ERRO`
- IDs provedor: `provider_call_id`, `provider_recording_id`, `id_contato`
- Números: `numero_origem`, `numero_destino`, `numero_receptivo`
- Status provedor: `status_chamada_provedor`, `status_atendimento`
- Tempo: `duracao_segundos`, `data_inicio_chamada`, `data_fim_chamada`, `finalizado_em`
- Consentimento: `consentimento_declarado`, `consentimento_observacao`
- Gravação: `link_gravacao_provedor`, `link_gravacao_onedrive` (também usado para URL R2), `expira_em`
- Payloads: `payload_inicio`, `payload_webhook`
- `db_table = crm_auditoria_ligacao`

#### `AuditoriaSemSlotGC`
- FKs: `usuario`, `venda`
- `ordem_servico`, `uf`, `endereco_completo`
- Agendamento cadastrado: `data_agendamento_cadastrada`, `turno_agendamento_cadastrado` (`MANHA`/`TARDE`)
- Desejado cliente: `data_desejada_cliente`, `turno_desejado_cliente` (obrigatórios)
- `telefone_contato`, `imagem_anexo` (`auditoria_sem_slot/%Y/%m/`)
- Flags envio: `enviado_gc`, `enviados_diretoria` (JSON telefones), `enviados_grupos` (JSON), `enviado_teams`, `enviado_email`
- `mensagem_enviada`, `erros` (JSON), `criado_em`

#### `DemandaInclusaoViabilidade`
- Status: `PENDENTE` | `EM_ANDAMENTO` | `ENVIADA` | `ERRO` | `CANCELADA`
- `protocolo` unique; FKs `solicitante`, `auditor`
- Snapshots: `dados`, `form_payload`, `arquivos_urls`, `r2_folder`
- `observacoes`, `erro_mensagem`, `criado_em`, `atualizado_em`, `enviado_em`
- Index `(status, -criado_em)`

#### `SessaoTratamento`
- Módulo: `AUDITORIA` | `ESTEIRA`
- Motivos fim: `APROVADO`, `CADASTRADO`, `REPROVADO`, `SALVO`, `LIBERADO`, `ABANDONO`, `TIMEOUT`
- `MOTIVOS_PRODUTIVOS` = APROVADO/CADASTRADO/REPROVADO/SALVO
- Campos: `venda`, `usuario`, `modulo`, `iniciado_em`, `ultimo_ping`, `finalizado_em`, `duracao_segundos`, `motivo_fim`, `status_resultado`
- `db_table = crm_sessao_tratamento`

#### `RelatorioTratamentoConfig`
- `ativo`, `destino_telefone`, `horario_envio`
- `incluir_auditoria`, `incluir_esteira`
- `limite_outlier_minutos` (default 15), `timeout_ociosidade_minutos` (default 10)
- `controle_disparos` JSON, `atualizado_em`
- `db_table = crm_relatorio_tratamento_config`

#### `PedidoAjudaGc`
- Tipo: `abrir_chamado_ti`; Origem: `auditoria` | `esteira`
- Snapshot GC: `nome_gc`, `email_gc`, `telefone_gc`, `pdv` (default `1068561`)
- Campos máscara: `login_bo`, `login_vendedor`, `cpf_cnpj_cliente`, `numero_pedido`, `contato`, `etapa_erro`, `detalhe_cenario`, `numero_registro`
- `evidencia` FileField; `mensagem_enviada`; `enviado_email` / `enviado_whatsapp`; `erros` JSON
- `db_table = crm_pedido_ajuda_gc`

#### `EtapaErroAjudaGc`
- `contexto` (`auditoria`/`esteira`), `nome`, `ordem`, `ativo`
- `unique_together (contexto, nome)` → no fhub vira `UniqueConstraint(empresa, contexto, nome)`
- `db_table = crm_etapa_erro_ajuda_gc`

#### `AnteciparInstalacaoConfig` (satélite compartilhado Antecipar + Sem SLOT)
- GC: `nome_gc`, `telefone_gc`, `email_gc`
- Destinos: `grupo` (legado), `grupos_destino` M2M, `telefones_destino` JSON
- Relatório esteira GC: `relatorio_esteira_gc_ativo`, horários legados + `relatorio_esteira_horarios` JSON + `relatorio_esteira_controle_disparos`
- `sem_slot_email_gc_ativo` (default True)
- `teams_notificacao_ativo`
- `atualizado_em`, `atualizado_por`

### 1.2 Mapeamento Unique → UniqueConstraint com `empresa` (alvo fhub / já parcialmente aplicado)

No fhub os models já são `TenantAwareModel`. Migrations `0248–0250` (núcleo) e `0251–0253` (satélites) materializam:

| Model | Unique site-record | UniqueConstraint fhub (empresa) |
|---|---|---|
| `DemandaInclusaoViabilidade` | `protocolo` unique global | `uniq_demanda_inclusao_empresa_protocolo` → `(empresa, protocolo)` |
| `EtapaErroAjudaGc` | `unique_together (contexto, nome)` | `uniq_etapa_erro_ajuda_gc_empresa_contexto_nome` → `(empresa, contexto, nome)` |
| `AnteciparInstalacaoConfig` | singleton implícito | `uniq_antecipar_config_empresa` → `(empresa,)` |
| `RelatorioTratamentoConfig` | singleton implícito | `uniq_relatorio_tratamento_config_empresa` → `(empresa,)` |
| `AuditoriaLigacao` | — | `empresa` FK obrigatória; **sem** unique extra de negócio |
| `AuditoriaSemSlotGC` | — | `empresa` FK obrigatória; sem unique extra |
| `PedidoAjudaGc` | — | `empresa` FK obrigatória; sem unique extra |
| `SessaoTratamento` | — | `empresa` FK obrigatória; sem unique extra |

**Regra de paridade Etapa 2:** todo unique legado global/de-facto-singleton deve ser reexpresso como `UniqueConstraint(fields=['empresa', …])`. Nunca reintroduzir unique global em `protocolo` / configs.

### 1.3 Dependências em `Venda` (fora da lista mas críticas)

Fila e ações usam campos/relações de `Venda`:
- `status_tratamento`, `status_esteira`, `auditor_atual`, `editado_por`
- Dados de script: cliente, telefones, endereço, plano, forma_pagamento, `tem_fixo`, agendamento, `ordem_servico`, `pedido_pap`, `observacoes`, `nome_mae`, `data_nascimento`, `mes_nascimento_pap`
- Confirmação cliente: `cliente_confirmou_auditoria`, `data_confirmacao_auditoria` (+ `PapConfirmacaoCliente`)
- Biometria: `biometria_aprovada`, `biometria_data_apta`

---

## 2. UI/UX 100% — inventário real de `auditoria.html`

### 2.1 Shell / chrome da página

- Overlay global `#loadingOverlay` + `#loadingOverlayMsg`
- Badge aba ativa `#auditoria-aba-ativa-label`
- Radios ocultos abas principais (`#aba-principal-auditoria`):
  - `lista` | `inclusao` | `resumo` | `tempo_tratamento` | `historico_ligacoes`
- Classe modo: `auditoria-modo-lista` / troca ao abrir modal

### 2.2 Toolbar da lista

| Controle | ID / ação | Função |
|---|---|---|
| Pesquisa | `#filtro-pesquisa` + botão search → `aplicarFiltrosAuditoria()` | CPF, nome ou consultor |
| Período | `#abas-data-auditoria`: Todos / Hoje / Ontem / 7d | Filtra `data_inicio`/`data_fim` na API |
| Status tratamento | `#filtro-status-tratamento` (visualmente hidden; alimentado pelas chips) | Filtra `status_tratamento_id` |
| Chips status | `#abas-status-auditoria` | Preenchidas por `contagem_status` do endpoint |
| Próximo TT | `#proximo-tt-dropdown-wrap` | Matrícula `#proximo-tt-matricula`; botões Deu certo / Não deu; link `/controle-tts/` |
| Buscar do PAP | `#btn-sync-pap` → `iniciarBuscaPapOnline()` | Import histórico PAP online |
| Excel PAP | `#btn-excel-pap` → `baixarExcelPapOnline()` | Download Excel da última busca |
| Menu Opções | `#menu-opcoes-auditoria` | Navegação + jobs + exports |

**Itens do menu Opções:**
1. Navegação: Lista / Inclusão / Resumo / Tempo tratamento / Histórico ligações
2. Sincronizar Lote PAP (`sincronizarLotePapMenu` → POST ligacoes/sincronizar-lote)
3. Sincronizar vendas com o PAP (`sincronizarVendasPapMenu`)
4. Toggle Auto Buscar PAP 5 min (`#toggle-auto-buscar-pap`)
5. Exportar Excel (lista auditoria)
6. Relatório Sem SLOT
7. Acionamentos ajuda GC (export)
8. Config. Busca PAP
9. Atualizar lista

### 2.3 Painéis (abas)

#### A) Lista (`#painel-lista` + `#painel-lista-tabela`)
Colunas: ID (+ pedido_pap), Data Venda, Cliente/CPF, Vendedor, Produto, Status Tratamento, Última Edição, Auditor, Bio, Ações.

Ações por linha (JS render):
- **Auditar** / **Continuar** (`tentarAuditoria` / `retomarAuditoria` → alocar)
- Badge **Em uso** + botão desbloquear (`forcarLiberacao`) se outro auditor
- **Pedido ajuda GC** (ícone life-preserver → `abrirPedidoAjudaGc(id, 'auditoria')`)
- **Bio** (`btn-bio-pendente|aprovada|reprovada` → `consultarBiometriaNaLista` → POST `consultar-biometria-brpronto`)

#### B) Inclusão (`#painel-inclusao`)
- Badge extensão `#inclusao-ext-status`
- Filtro `#filtro-inclusao-status`: Pendentes+andamento / Pendente / Em andamento / Enviadas / Erro / Todas
- Tabela: ID, Protocolo, Criado, Endereço, Solicitante, Status, Auditor, Arq., Ações
- Ação principal: **Abrir no Forms** (ponte Chrome extension `content_auditoria.js` / flag `__RECORD_INCLUSAO_EXT__`)

#### C) Resumo (`#painel-resumo`)
- KPIs: `#resumo-total-vendas`, `#resumo-total-envios`, `#resumo-total-confirmacoes`
- Tabela por BO `#resumo-lista-por-bo` (tratou / enviou / confirmaram)
- Sub-abas Bootstrap: vendas do mês / com envio / que confirmaram
- Botão Atualizar → `carregarResumoAuditoria()` → GET `resumo_auditoria/`

#### D) Tempo tratamento (`#painel-tempo-tratamento` + `painel_tempo_tratamento.js`)
- Date `#tt-data`, Atualizar `#tt-btn-atualizar`, Enviar WPP `#tt-btn-enviar-zap` (condicional `pode_enviar_whatsapp`)
- KPIs: tratadas / média / mediana / outliers
- Charts Chart.js: `#tt-chart-qtd`, `#tt-chart-media`
- Tabela por pessoa `#tt-tbody`
- Init: `PainelTempoTratamento.init({ modulo: 'AUDITORIA', … })`

#### E) Histórico ligações (`#painel-historico-ligacoes`)
Filtros: texto, data início/fim, status tratamento, status esteira  
Ações: Atualizar, Mês atual, Sincronizar lote  
Colunas: Data, Cliente, Pedidos (CPF), Status tratamento/esteira/ligação/provedor, Atendimento, Origem, Destino, Duração, **Gravação**  
Paginação `#historico-ligacoes-paginacao`  
Player: botão **Ouvir** = link externo (`link_gravacao_onedrive` || `link_gravacao_provedor`) — **não há `<audio>` embutido**

### 2.4 Modal principal fullscreen `#modalAuditoria`

**Header:** Venda #, vendedor, badge protocolo confirmação cliente  
**Barra pills (6 etapas):**
1. Identidade — script saudação; nome/CPF; nome mãe; data nasc; mês PAP; idade; bloco representante CNPJ; checkbox biometria + Checar/Listar Br Pronto
2. Contato — tel1 (WhatsApp), tel2, e-mail; script confirmação SIM
3. Endereço — checks fibra/viabilidade; CEP/número/UF/logradouro/complemento/bairro/cidade/ref; Copiar endereço completo
4. Oferta & Pagto — selects plano/pagamento/fixo; scripts dinâmicos Cartão/DACC/Boleto; fidelidade/valor fixo
5. Finalização — data/turno agendamento; check maioridade; recados App/Modem/Outras; observações
6. Retorno Auditoria — status confirmação cliente; Atualizar; Marcar como não confirmado; protocolo

**Footer sticky:**
- REPROVAR / PENDENCIAR
- Indicador token PAP (`#token-indicator-modal` → renovar)
- Ligar e gravar
- Enviar resumo ao Cliente (WhatsApp)
- Sair (libera alocação)
- SÓ AUDITAR
- APROVAR E CADASTRAR

Botões “Próximo” em cada aba + botões copiar campo (`btn-copy` / `copiarCampo`).

### 2.5 Modais satélites

| Modal ID | Conteúdo |
|---|---|
| `#modal-reprovacao` | Select novo status; campos OS/data/turno se AGUARDANDO PAGAMENTO; obs; Confirmar |
| `#modal-aprovacao` | Textarea mensagem WhatsApp + Copiar |
| `#modal-agendamento` | OS + data + turno + obs; painel Sem SLOT (`#painel-sem-slot`) |
| `#painel-sem-slot` / `#campos-sem-slot` | Check “Agenda disponível não atende”; data/turno desejados; upload print; **Capturar tela inteira do PAP** |
| `#modal-biometria-lista` | Tabela resultado Br Pronto |
| `#modal-ligacoes-auditoria` | Botões telefones venda; destino; **Ramal Sonax** ou origem Zenvia; Iniciar ligação; tabela gravações da venda; Ouvir |
| `#modal-pedido-ajuda-gc` (partial) | Máscara TI: login BO/vendedor, CPF, pedido, contato, etapa, detalhe, nº registro, evidência |
| `#modal-export-ajuda-gc` (partial) | Período + origem; Baixar Excel |
| `#modal-resultado-sync-vendas-pap` | Resultado cruzamento PAP |
| `#modal-config-pap` | Período busca (hoje/ontem/semana/mês/personalizado ≤93 dias) |
| `#modal-tela-login-pap` (criado em JS) | Screenshot aprovação Authenticator durante Buscar PAP |
| `#modal-relatorio-sem-slot` | data início/fim → Baixar Excel |

### 2.6 Player de áudio / gravação

- **Não existe player HTML5 in-page.**  
- UI: `<a href="…" target="_blank" class="btn …"><i class="bi bi-play-fill"></i> Ouvir</a>`  
- Preferência de URL: `link_gravacao_onedrive` (R2/OneDrive) senão `link_gravacao_provedor`  
- Em histórico da venda: botão sync individual quando Sonax + sem gravação + status INICIADA/PROCESSANDO

### 2.7 Overlays / bloqueios

- `#loadingOverlay` durante fetch/finalização
- CSS `#overlay-captura-pap` + JS de contagem 5s para captura Sem SLOT — **atenção:** IDs `#overlay-captura-pap` / `#captura-pap-contagem` / `#captura-pap-mensagem` são referenciados no JS/CSS, mas **não há markup HTML estático** no template (fallback: sleep sem overlay). Paridade Etapa 3 deve incluir o overlay completo.

### 2.8 APIs chamadas pelo frontend (constantes)

```
API_BASE = '/api/crm/vendas'
API_AUX  = '/api/crm'
```

Também: `/api/crm/funil-venda-wpp/historico-pap/*`, `/api/crm/historico/importar-vendas/`, `/api/crm/controle-tts/*`, `/api/crm/status/`, `/api/crm/planos/`, `/api/crm/formas-pagamento/`, `/api/crm/preco-plano-gdp/`, ViaCEP proxy, etc.

---

## 3. Regras de negócio

### 3.1 Fila pendentes / alocar / liberar / finalizar

**Fila (`_queryset_pendentes_auditoria`):**
- `flow=auditoria`, `view=geral`
- `status_tratamento` preenchido, `status_esteira` nulo
- Exclui tratamento `estado=FECHADO`
- Filtros opcionais: período `data_criacao`, `status_tratamento_id`
- Resposta paginada + `contagem_status`

**Alocar (`POST …/alocar-auditoria/`):**
- Grupos: Diretoria, Admin, BackOffice, Supervisor, Auditoria, Qualidade
- 409 se outro `auditor_atual`
- Seta `auditor_atual`; inicia `SessaoTratamento` MODULO_AUDITORIA
- Retorna serializer + `sessao_tratamento_id`

**Liberar (`POST …/liberar-auditoria/`):**
- Auditor atual **ou** Diretoria/Admin/Supervisor
- Limpa `auditor_atual`; encerra sessões com `MOTIVO_LIBERADO`

**Finalizar (`POST …/finalizar_auditoria/`):**
- Status por id ou nome (APROVAD→AUDITADA); tipo Tratamento
- Valida e-mail; OS formato `8 dígitos` ou `X-12dígitos`; OS obrigatória se CADASTRADA; bloqueia OS já CADASTRADA em outra venda
- Aplica `dados_atualizados` (cliente, endereço, plano, etc.)
- Se CADASTRADA: `data_abertura=now`, se sem esteira → status esteira **AGENDADO**
- Limpa `auditor_atual`; histórico; encerra sessão (APROVADO/CADASTRADO/REPROVADO)
- Reprovação: WhatsApp ao vendedor com resumo

**Export Excel:** mesmos filtros da fila; `PERFIS_AUDITORIA`; service `montar_xlsx_pendentes_auditoria`.

**Resumo mês:** totais vendas / envios (`PapConfirmacaoCliente`) / confirmações; listas; agregação por BO.

### 3.2 Sem SLOT

1. Só após venda **CADASTRADA**
2. Endereço completo obrigatório (CEP, logradouro, número, bairro, cidade, UF)
3. Data + turno desejados (`MANHA`/`TARDE`); UF; ≥1 telefone; **imagem print PAP** (JPG/PNG/WEBP ≤6MB)
4. Anti-duplicata: registro nos últimos 5 min **ou** lock cache 120s
5. Envio WhatsApp (telefones + grupos de `AnteciparInstalacaoConfig`) com legenda (ou texto separado se >1024)
6. Notificação Teams opcional
7. Campos/config `sem_slot_email_gc_ativo` + `email_gc` + flag `enviado_email` + testes unitários existem; **no `processar_envio_sem_slot` lido em site-record/fhub o bloco de e-mail não aparece** (possível drift vs testes — validar na Etapa 2)
8. Relatório Excel GET por período

### 3.3 Sonax / Zenvia / gravações / R2

**Resolver provedor (`AUDITORIA_VOICE_PROVIDER`):**
- `sonax` | `zenvia` | auto → Sonax se token; senão Zenvia se source number; default sonax

**Iniciar ligação:**
- Sonax: ramal SIP obrigatório (`SONAX_RAMAIS`, default 101,102,103); click2call
- Zenvia: `source_number` opcional / default settings; UI mostra campo origem

**Webhook** `/auditoria/ligacoes/webhook/` — atualiza status/duração/URL gravação; tenta archive R2

**Sync individual / lote:** força mesmo fluxo do fallback (status + gravação)

**Fallback scheduler:** a cada N minutos (`SONAX_AUDITORIA_FALLBACK_INTERVAL_MINUTES`, default 2) → `processar_fallback_auditoria_ligacoes_sonax`

**R2 (`auditoria_gravacao_sync_service`):**
1. Baixar URL provedor
2. Sonax `pega_gravacao` (+ unpack zip)
3. Migrar OneDrive/SharePoint
- Command `sincronizar_gravacoes_auditoria_r2` processa lotes até esgotar

### 3.4 Permissões `is_member` / `PERFIS_AUDITORIA`

```python
# crm_app/utils.py
def is_member(user, groups):
    # superuser → True
    # Group.name in groups OR Perfil.nome in groups
```

| Conjunto | Grupos |
|---|---|
| `PERFIS_AUDITORIA` | Diretoria, Admin, BackOffice, Supervisor, Auditoria, Qualidade, **Gerente de Contas** |
| Ligações (`_auditoria_grupos`) | Idem **sem** Gerente de Contas |
| Alocar/Finalizar views | Diretoria, Admin, BackOffice, Supervisor, Auditoria, Qualidade |
| Liberar forçado | Diretoria, Admin, Supervisor (+ dono da alocação) |
| `GRUPOS_TRATAMENTO` | = PERFIS_AUDITORIA |
| `GRUPOS_RELATORIO` (enviar WPP tempo) | Diretoria, Admin, Supervisor |
| Sync vendas PAP | Diretoria, Admin, BackOffice, Supervisor, Auditoria, Qualidade |

`is_somente_leitura` bloqueia iniciar/ping/encerrar sessão.

### 3.5 Inclusão / Viabilidade

- Lista filtrável; Iniciar → `EM_ANDAMENTO` + auditor; Concluir → `ENVIADA`; Erro → `ERRO`
- Extensão Chrome preenche Google Forms com `form_payload` + anexos R2
- Permissão: `PERFIS_AUDITORIA`

### 3.6 Pedido ajuda GC

- Contexto GET carrega etapas + dados venda + GC config
- Enviar multipart → e-mail + WhatsApp GC
- Export Excel por período/origem

### 3.7 Tempo tratamento

- Sessão aberta no alocar; ping periódico; encerrar no sair/finalizar
- Timeout ociosidade via scheduler (a cada 3 min) usando `timeout_ociosidade_minutos`
- Relatório diário WPP via `RelatorioTratamentoConfig` (job a cada 1 min checa horário)

### 3.8 Sync vendas × PAP

`AuditoriaSincronizarVendasPapView`: cruza fila com `HistoricoPapPedido`
- PEDIDO_GERADO + OS → esteira (AGENDADO se agenda completa; senão PENDENCIADA 7030)
- VENDA_NAO_CONFIRMADA → reprova por status secundário
- ANALISE_BO + CPF com OS na esteira → DUPLICIDADE
- Command `cruzar_auditoria_pap` (dry-run / `--confirmar`) faz cruzamento semelhante offline

---

## 4. Inventário endpoints DRF + jobs/cron + satélites

### 4.1 VendaViewSet (prefixo `/api/crm/vendas/`)

| Método | Path | Ação |
|---|---|---|
| GET | `pendentes_auditoria/` | Fila + contagem_status |
| GET | `resumo_auditoria/` | KPIs mês |
| GET | `exportar-auditoria-excel/` | XLSX fila |
| POST | `{id}/alocar-auditoria/` | Alocar + sessão |
| POST | `{id}/liberar-auditoria/` | Liberar |
| POST | `{id}/finalizar_auditoria/` | Finalizar |
| GET | `verificar-os-cadastrada/` | Checagem OS |
| POST | `{id}/enviar-resumo-plano-whatsapp/` | Resumo ao cliente (usado no modal) |
| GET/PATCH | `{id}/` | Detail / rascunho script |

### 4.2 Rotas dedicadas (`crm_app/urls.py`)

| Path | View |
|---|---|
| `auditoria/sincronizar-vendas-pap/` | `AuditoriaSincronizarVendasPapView` |
| `auditoria/sem-slot/enviar/` | `AuditoriaSemSlotEnviarView` |
| `auditoria/sem-slot/relatorio/` | `AuditoriaSemSlotRelatorioView` |
| `auditoria/inclusao-viabilidade/` | list |
| `auditoria/inclusao-viabilidade/<pk>/` | detail |
| `…/iniciar/` `…/concluir/` `…/erro/` | workflow inclusão |
| `auditoria/ligacoes/opcoes/` | provider + ramais |
| `auditoria/ligacoes/historico/` | painel histórico |
| `auditoria/ligacoes/<venda_id>/iniciar/` | start call |
| `auditoria/ligacoes/<venda_id>/` | list por venda |
| `auditoria/ligacoes/<ligacao_id>/sincronizar/` | sync 1 |
| `auditoria/ligacoes/sincronizar-lote/` | sync lote |
| `auditoria/ligacoes/webhook/` | webhook Sonax/Zenvia |
| `tratamento/iniciar\|ping\|encerrar/` | sessão |
| `tratamento/relatorio/` | métricas |
| `tratamento/enviar-relatorio/` | WPP manual |
| `pedido-ajuda-gc/contexto\|enviar\|exportar/` | ajuda GC |
| `etapas-erro-ajuda-gc/` CRUD | catálogo etapas |
| `antecipar-instalacao/config/` | config GC/destinos (compartilhada) |

### 4.3 Management commands

| Command | Função |
|---|---|
| `sincronizar_gravacoes_auditoria_r2` | Archive gravações → R2 (`--lote`, `--max-lotes`, `--pausa`) |
| `cruzar_auditoria_pap` | Dry-run/confirma cruzamento OS PAP → esteira |
| `limpar_esteira_auditoria` | Reset filas (não apaga INSTALADA); limpa satélites; opcional histórico PAP |
| `debug_auditoria` | Diagnóstico (satélite) |

### 4.4 Scheduler / jobs (`crm_app/scheduler.py`)

| Job | Trigger | Função |
|---|---|---|
| `processar_fallback_sonax_auditoria` | Interval ~2 min | Status + gravação Sonax |
| `processar_relatorio_tratamento` | Interval 1 min | Relatório tempo WPP no horário config |
| `encerrar_sessoes_tratamento_ociosas` | Interval 3 min | TIMEOUT sessões |
| `processar_relatorio_esteira_gc` | Interval (horários config) | Relatório volume esteira/auditoria ao GC |

Command R2 **não** está no scheduler por padrão — execução manual/cron externo.

### 4.5 Services / satélites

| Artefato | Papel |
|---|---|
| `auditoria_gravacao_sync_service.py` | R2 sync |
| `auditoria_export_service.py` | Excel fila |
| `auditoria_sem_slot_utils.py` | Mensagem + envio Sem SLOT |
| `tempo_tratamento_service.py` | Sessões |
| `relatorio_tratamento_service.py` | Métricas + envio |
| `pedido_ajuda_gc_service.py` | E-mail/WPP pedido ajuda (+ helper e-mail reutilizado) |
| `destinos_operacionais_service.py` | Resolve telefones/grupos config |
| `teams_notification_service.py` | Cópia Teams |
| `sonax_voice_service.py` / `zenvia_voice_service.py` | Provedores voz |
| `cloudflare_r2_service.py` | Storage |
| `chrome_extension_inclusao_forms/` | Extensão Forms |
| Partials `pedido_ajuda_gc_*.html` | Modais compartilhados Auditoria/Esteira |
| `static/js/painel_tempo_tratamento.js` | Charts/KPIs |

---

## 5. Gap vs fhub atual (informativo)

### 5.1 Backend fhub — já avançado

- Models Auditoria + satélites já `TenantAwareModel` com migrations `0248–0253` e UniqueConstraints com `empresa`
- Arquivos API/services/commands/testes espelhados sob `fhub/backend/crm_app/`
- URLs auditoria/tratamento/pedido-ajuda presentes em `fhub/backend/crm_app/urls.py`

### 5.2 Frontend fhub — esqueleto parcial (não 1:1)

Existe rota `/t/[slug]/auditoria` e componentes:

| Componente fhub | Cobertura vs site-record |
|---|---|
| `navegacao-abas.tsx` | 5 abas (lista/inclusao/resumo/tempo/ligacoes) — espelha navegação |
| `lista-fila-auditoria.tsx` | Fila básica |
| `barra-acoes.tsx` | Export lista + Sem SLOT (parcial vs menu Opções completo) |
| `painel-resumo / inclusao / tempo / ligacoes` | Painéis de leitura |
| `painel-venda-auditoria.tsx` (~406 linhas) | Script 6 abas **simplificado**; alocar/liberar/finalizar/ligar/bio |
| `pap-online.tsx` | Busca PAP parcial |
| `lib/auditoria.ts` + `acoes-auditoria.ts` | Client API subset |

**Gaps relevantes para paridade UI (Etapa 3+):**
1. Script de auditoria incompleto vs `auditoria.html` (textos/checklists/scripts Cartão-DACC-Boleto, representante CNPJ, ViaCEP, copiar campos, token PAP)
2. Fluxo **Sem SLOT** (captura tela + modal agendamento + POST enviar) ausente no painel venda
3. Modal **pedido ajuda GC** + export acionamentos
4. Menu completo: auto-buscar PAP 5 min, sync lote ligações, sync vendas PAP, config período PAP, TT banner
5. Biometria lista + modal lista Br Pronto
6. Reprovação rica (status dinâmicos + AGUARDANDO PAGAMENTO)
7. Enviar resumo WhatsApp ao cliente + aba Retorno completa
8. Player/gravação: hoje link “Ouvir”; manter comportamento (sem `<audio>` nativo) ou decidir melhoria consciente
9. Extensão Chrome Inclusão: verificar empacotamento/ponte no tenant fhub
10. Overlay captura PAP markup faltante no legado — corrigir na portagem
11. Drift possível **e-mail Sem SLOT** (testes vs utils) — reconciliar na Etapa 2

### 5.3 Conclusão gap

- **Dados/tenant (models + constraints):** prontos no fhub.  
- **APIs:** majoritariamente portadas; Etapa 2 deve auditar tenant-scoping (`filtrar_por_empresa`), permissões `is_member`/PERFIS e drift Sem SLOT e-mail.  
- **UI 1:1:** **não concluída** — frontend atual é MVP; inventário da seção 2 é o contrato da Etapa 3.

---

## Anexos rápidos

### A. Constantes de perfil (copiar na Etapa 2)

```
PERFIS_AUDITORIA = [
  'Diretoria', 'Admin', 'BackOffice', 'Supervisor',
  'Auditoria', 'Qualidade', 'Gerente de Contas',
]
```

### B. Formato OS

```
^(\d{8}|\d-\d{12})$
```

### C. Arquivos canônicos site-record

- `core/templates/auditoria.html`
- `core/templates/partials/pedido_ajuda_gc_modal.html`
- `core/templates/partials/pedido_ajuda_gc_export_modal.html`
- `static/js/painel_tempo_tratamento.js`
- `crm_app/auditoria_*.py`, `tempo_tratamento_api.py`, `pedido_ajuda_gc_api.py`
- `crm_app/views.py` (actions auditoria no `VendaViewSet`)
- `crm_app/services/auditoria_*`, `tempo_tratamento_service`, `pedido_ajuda_gc_service`
- `crm_app/management/commands/{sincronizar_gravacoes_auditoria_r2,cruzar_auditoria_pap,limpar_esteira_auditoria}.py`
- `crm_app/scheduler.py` (jobs Sonax/tratamento/esteira GC)
- `chrome_extension_inclusao_forms/content_auditoria.js`

---

**FIM ETAPA 1 — aguardando aprovação para Etapa 2 (Backend).**
