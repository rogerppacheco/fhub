# Qualidade / FPD / M10 — Relatório Etapa 1 (Engenharia Reversa 1:1)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino (WRITE só nas etapas seguintes):** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** somente mapeamento; sem código de aplicação nesta etapa.  
**Páginas canônicas UI:**  
- `core/templates/qualidade.html` (~216kB)  
- `core/templates/bonus_m10.html` (~83kB)  
- `core/templates/validacao-fpd.html`, `importar_fpd.html` (importação FPD)  
**APIs:** `gestao_equipes/urls.py` → `/api/qualidade/*`, `/api/bonus-m10/*`  
**Docs prévios:** `C1_QUALIDADE.md` (resumo; incompleto vs inventário abaixo)

> UI legada = **abas + tratamento operacional + dashboards**, não kanban.

---

## 1. Models + UniqueConstraint

| Model | Estado fhub | GAP Etapa 2 |
|---|---|---|
| `QualidadeFocoTratamento` | **TenantAware** + `uniq_qualidade_foco_empresa_usuario` (0263–0265) | **já OK** |
| `SafraM10` | **TenantAware** (0266–0268) | **já OK** (sem UC empresa+mês explícito — verificar se necessário) |
| `ContratoM10` | **TenantAware** | **já OK** |
| `FaturaM10` | **TenantAware** | **já OK** |
| `ImportacaoFPD` | **TenantAware** | **já OK** (índices; sem UC global problemática) |
| `LogImportacaoFPD` | **`models.Model`** (sem `empresa`) | **GAP:** TenantAware + migração 3 fases (backfill matriz / usuário.empresa) |
| `HistoricoBuscaFatura` | verificar TenantAware | **GAP se sem empresa** — usado no match Nio noturno |

Isolamento: `IsolamentoOndaCDTests` cobre `SafraM10`/`ContratoM10` + `/api/bonus-m10/safras/`.  
**GAP testes:** `QualidadeFocoTratamento`, `ImportacaoFPD`, `FaturaM10`, `LogImportacaoFPD`, rotas `/api/qualidade/*` dedicadas.

`MIGRATED_PATHS`: `/api/qualidade/`, `/api/bonus-m10/` — **já OK**.

---

## 2. UI legado — Qualidade (`qualidade.html`)

### 2.1 Abas principais

| Aba (id) | Função |
|---|---|
| `tratamento` | Carteira FPD/SPD/TPD: foco, filtros, status tratamento, contato, ligação, envio cobrança, faturas 1–10, buscar/aplicar Nio |
| `painel` | Dashboard KPIs + lista contratos (lente vencimento/instalação) |
| `dash_nio` | Dashboard FPD Nio agregados |
| `faltam` | Faltam no CRM (+ sync faltantes / órfãos) |
| `envios` | Gestão envios cobrança (preview, listar, enviar atrasados) |

### 2.2 APIs consumidas (amostra inventário)

`/api/qualidade/periodos|dashboard|exportar|foco-tratamento|sincronizar-faltantes|orfaos|faltam-no-crm|dashboard-fpd-nio|status-tratamento|busca-nio|match-nio/ultimo|cobranca/*`  
`/api/qualidade/contratos/<id>/{contato,historico-contato,registrar-ligacao,enviar,faturas,buscar-nio,aplicar-nio,status-tratamento}`  
`/api/qualidade/faturas/<id>/{pdf,upload-pdf,limpar-conferencia-fpd}`  
`/api/bonus-m10/buscar-faturas-safra/` (atalho na tela)

### 2.3 Estado Next `/t/[slug]/qualidade`

| Item | Estado |
|---|---|
| 5 abas + seletor mês + Excel export | **OK (shell)** |
| KPIs + `ListaGenerica` por aba | **MVP** — sem ações de tratamento |
| Foco tratamento / filtros ricos / status / contato / ligação / envio / faturas / Nio | **GAP E3** |
| Sync faltantes, cobranca enviar-atrasados, match-nio último | **GAP E3** |

---

## 3. UI legado — Bônus M10 / FPD

| Aba | Função |
|---|---|
| Bônus M-10 | Safras / dashboard M10 / contratos |
| FPD (Primeira Fatura) | Dashboard FPD |
| Análise de Buscas | Logs/buscas Nio |

Next `/t/[slug]/bonus-m10`: 3 abas + listas MVP — **GAP E3** elevar a tabelas/ações reais (criar safra, detalhe contrato, export).

Páginas `validacao-fpd` / `importar_fpd`: APIs sob `/api/bonus-m10/importar-fpd/`, `logs-fpd/` — no Next costumam cair em **Importações** (Onda D) ou embutir em bonus-m10; **não inventar** rota se já houver hub de importações.

---

## 4. Workers / jobs

| Job scheduler | Comando / serviço | Isolamento |
|---|---|---|
| `buscar_faturas_diario` (22h–7h /20min) | `call_command('buscar_faturas_nio_automatico')` | **GAP:** sem loop `empresas_ativas_para_job` + `tenant_context`; usa `ContratoM10.objects` sem tenant |
| `finalizar_match_nio_noturno` (07:00) | `finalizar_janela_noturna()` | **GAP:** sem loop tenant; `HistoricoBuscaFatura` + cache lock global `match_nio_noturno_lock` |
| `match_faturas_nio_noturno` (comando) | `processar_lote_match_noturno` | **GAP:** lock/cache e histórico sem chave por empresa; scheduler **não** chama este comando (chama o automatico legado) |

---

## 5. Plano Etapas 2→4

1. **E2:** `LogImportacaoFPD` (+ `HistoricoBuscaFatura` se aplicável) TenantAware 3 fases; tenantizar jobs Nio (loop + lock por empresa); IsolamentoQualidadeTests.  
2. **E3:** elevar Qualidade (tratamento + ações críticas) e Bonus-M10 além do MVP; `tsc`.  
3. **E4:** `test_qualidade_jobs_isolamento.py`; check; fechar ciclo.

Gaps conscientes permanentes: Cartão/DACC/Boleto, Chrome, Z-API.

---

**FIM ETAPA 1 — Backend tenant/gaps em seguida (sem gate).**
