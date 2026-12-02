# Relatório de Paridade 1:1 — B4 Comissão

Fonte: `site-record/core/templates/comissionamento.html` (~1285 linhas).
Destino: `fhub` — `/t/[slug]/comissao`.

## 1. Modelos / DB

### Já TenantAware (0260→0262)
| Modelo | Unicidade / notas |
|--------|-------------------|
| `PlanoValoresComissao` | por empresa |
| `RegraComissao` | `uniq_regra_comissao_empresa_consultor_plano_tipos` |
| `ComissaoOperadora` | por empresa |
| `RegraComissaoFaixa` / `RegraComissaoFaixaPlano` | por empresa |
| `ConfigComissaoVendedor` / `PlanoValoresComissaoVendedor` | por empresa |
| `ConfigIsencaoBoletoVolume` | `uniq_config_isencao_boleto_empresa` |

### GAP — Etapa 1
| Modelo | Origem | Backfill |
|--------|--------|----------|
| `PagamentoComissao` | fechamento mensal | Matriz (sem venda FK) |
| `PagamentoComissaoItem` | itens do fechamento | `pagamento.empresa` |

Unicidade alvo: `uniq_pagamento_comissao_empresa_ano_mes`.

## 2. UI legado → Next

| Aba/ação | Antes (Fhub) | Ação |
|----------|--------------|------|
| Folha (formato Excel) | lista MVP flat | card por vendedor + planos/descontos/líquido |
| Seletor mês/ano + vendedor | ausente | filtro + select |
| WhatsApp folha+extrato | ausente | server action |
| Exportar PDF / Excel Resumo / Excel Extrato | ausente | route `/comissao/exportar` |
| Adiantamentos (esteira) | ausente | comissão + CNPJ + legado |
| Histórico de Pagamentos | ausente | tabela mês/totais/status |

## 3. Workers / cache

| Job | Gap | Correção |
|-----|-----|----------|
| `preaquecer_cache_folha_comissionamento` | sem loop tenant | `empresas_ativas_para_job` + `tenant_context` |
| chaves cache folha | sem empresa | incluir `empresa_id` / slug |

## 4. DRF / MIGRATED_PATHS

`/api/crm/comissionamento/` e `/api/crm/regras-comissao*` já em `MIGRATED_PATHS`.

Endpoints: `folha/`, `adiantamentos-esteira/`, `enviar-folha-extrato-whatsapp/`, `exportar-folha-extrato-pdf/`, `exportar-resumo-excel/`, `exportar-extrato-excel/`, `historico-detalhe/`, fechar/reabrir.

## 5. Veredito

Backend regras/folha OK; gaps: `PagamentoComissao*` tenant, cache/job por empresa, UI 3 abas + exports.
