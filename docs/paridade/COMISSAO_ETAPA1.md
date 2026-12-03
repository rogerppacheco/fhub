# Comissão — Relatório Etapa 1 (Engenharia Reversa 1:1)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino (WRITE só nas etapas seguintes):** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** somente mapeamento; sem código de aplicação nesta etapa.  
**Página canônica UI:** `core/templates/comissionamento.html` (~1285 linhas, JS inline)  
**Rota página:** Área Interna → Comissionamento  
**API canônica:** `/api/crm/comissionamento/*` + `/api/crm/fechar-pagamento/` + `/api/crm/reabrir-pagamento/` + regras/faixas/matriz  
**Docs prévios:** `docs/paridade/B4_COMISSAO.md` (**parcialmente desatualizado** — ver §5)

> **Nota de produto:** UI legada = **3 abas** (Folha Excel + Extrato inline, Adiantamentos esteira, Histórico) + exports/WPP + Fechar/Reabrir mês. Não inventar kanban.

---

## 1. Models + UniqueConstraint com `empresa`

| Model | site-record | Estado fhub (verificado em código) | GAP Etapa 2 |
|---|---|---|---|
| `PlanoValoresComissao` | Model | **TenantAware** (0260→0262) | **já OK** |
| `RegraComissao` | Model | **TenantAware** + `uniq_regra_comissao_empresa_consultor_plano_tipos` | **já OK** |
| `ComissaoOperadora` | Model | **TenantAware** | **já OK** |
| `RegraComissaoFaixa` / `RegraComissaoFaixaPlano` | Model | **TenantAware** | **já OK** |
| `ConfigComissaoVendedor` / `PlanoValoresComissaoVendedor` | Model | **TenantAware** | **já OK** |
| `ConfigIsencaoBoletoVolume` | Model | **TenantAware** + UC empresa | **já OK** |
| `PagamentoComissao` | Model | **TenantAware** (0272→0274) + `uniq_pagamento_comissao_empresa_ano_mes` | **já OK** (B4 listava como GAP — **stale**) |
| `PagamentoComissaoItem` | Model | **TenantAware** + `uniq_pagamento_comissao_item_pagamento_vendedor` | **já OK** |

### Isolamento já testado

`tenants.tests.IsolamentoComissaoTests` cobre: `RegraComissao`, `RegraComissaoFaixa`, `ComissaoOperadora`, `ConfigComissaoVendedor` + rotas regras/folha/comissionamento.

**GAP testes:** `PagamentoComissao` / `PagamentoComissaoItem` e rotas `fechar-pagamento` / `reabrir-pagamento` **não** estão no `MODELOS`/`ROTAS` dessa classe.

---

## 2. UI/UX 100% — inventário `comissionamento.html`

### 2.1 Abas

| Aba | Função |
|---|---|
| Folha (formato Excel) | Card por vendedor: planos, descontos, líquido, **tabela Extrato** (blocos INSTALADAS / CHURN / CANCELADAS / DEMAIS) + filtros colunas |
| Adiantamentos (esteira) | Tabelas: adiantamento comissão, adiantamento CNPJ, marcações CNPJ legado |
| Histórico de Pagamentos | Tabela mês/totais/status + botão **Ver** → `historico-detalhe/` |

### 2.2 Chrome / ações Folha

| Ação | API (fhub urls.py) |
|---|---|
| Atualizar folha | `GET /api/crm/comissionamento/folha/?ano=&mes=` |
| Seletor vendedor + lote | client-side |
| WhatsApp PDF folha+extrato | `POST …/enviar-folha-extrato-whatsapp/` |
| Exportar PDF | `POST …/exportar-folha-extrato-pdf/` |
| Excel Resumo | `POST …/exportar-resumo-excel/` |
| Excel Extrato | `POST …/exportar-extrato-excel/` |
| Fechar Pagamento | `POST /api/crm/fechar-pagamento/` (`ano`, `mes`, `total_pago`) |
| Reabrir Mês | `POST /api/crm/reabrir-pagamento/` (`ano`, `mes`) |

> **Nota legado HTML:** o template chama `${apiUrl}fechar/` / `reabrir/` sob `/comissionamento/`, mas **urls.py** (site-record e fhub) expõem `/fechar-pagamento/` e `/reabrir-pagamento/`. Next deve usar os paths reais do `urls.py`.

### 2.3 Estado Next atual (`/t/[slug]/comissao`)

| Item | Estado |
|---|---|
| 3 abas + filtro mês/ano | **OK** |
| Card folha planos/descontos/líquido | **OK** |
| WhatsApp + export PDF/Excel resumo/extrato | **OK** (`exportar/route.ts`) |
| Adiantamentos 3 blocos | **OK** |
| Histórico tabela status | **OK** |
| **Tabela Extrato** na folha (`vendedor.extrato`) | **GAP** |
| **Fechar / Reabrir mês** | **GAP** |
| **Histórico → Ver detalhe** | **GAP** |
| Modal e-mail extrato (legado) | **fora de escopo** (secundário; WPP/PDF cobrem envio) |

---

## 3. Workers / cache

| Job / peça | Estado fhub (código) | GAP |
|---|---|---|
| `preaquecer_cache_folha_comissionamento` (06:00 + 12:00) | **loop** `empresas_ativas_para_job` + `tenant_context` | **já OK** (B4 stale) |
| Chaves cache folha | `folha_comissao:{empresa}:…` via `_empresa_cache_key()` | **já OK** |
| Teste isolamento job | ausente | **GAP E4:** `test_comissao_jobs_isolamento.py` |

---

## 4. DRF / MIGRATED_PATHS

| Path | Em `MIGRATED_PATHS`? |
|---|---|
| `/api/crm/comissionamento/` | **sim** |
| `/api/crm/regras-comissao/` (+ faixa, matriz, config, comissoes-operadora) | **sim** |
| `/api/crm/fechar-pagamento/` | **não** → **GAP E2** (incluir) |
| `/api/crm/reabrir-pagamento/` | **não** → **GAP E2** (incluir) |

Middleware: paths não-migrados sob `/api/crm/` ainda `exige_tenant=True` se não forem `LEGACY_UNSCOPED`; incluir em `MIGRATED_PATHS` documenta e alinha testes `IsolamentoComissaoTests`.

---

## 5. Correção vs `B4_COMISSAO.md`

| Afirmação B4 | Realidade 2026-12-02 |
|---|---|
| GAP `PagamentoComissao*` tenant | **já TenantAware** 0272–0274 |
| Job/cache sem empresa | **já** loop + chave por empresa |
| UI 3 abas / exports ausentes | **já** no Next (faltam Extrato UI + Fechar/Reabrir + Ver detalhe) |

---

## 6. Plano Etapas 2→4 (somente gaps reais)

1. **E2:** `MIGRATED_PATHS` fechar/reabrir; expandir `IsolamentoComissaoTests` (Pagamento* + rotas); doc.  
2. **E3:** Extrato na folha; Fechar/Reabrir; Histórico detalhe; `tsc --noEmit`.  
3. **E4:** testes job `preaquecer_cache_folha*`; `manage.py check`; fechar ciclo + `ESTADO_CICLO.md`.

Gaps conscientes permanentes: Cartão/DACC/Boleto UI, Chrome, Z-API secrets.

---

**FIM ETAPA 1 — Backend tenant/gaps em seguida (sem gate).**
