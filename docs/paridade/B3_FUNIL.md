# Relatório de Paridade 1:1 — B3 Funil

Fonte: `site-record/core/templates/funil-vendas.html` (~3407 linhas).

## 1. Modelos / DB
Já TenantAware (0257→0259): FunilVendaWppTentativa/Evento, HistoricoPapPedido/Busca, FunilTemplateEnvio, MailingLote/Contato/Envio, FunilTratamento, ConfigDisparoFunil, FunilDisparoLote.
Unicidades: `uniq_config_disparo_funil_empresa_aba`, `uniq_funil_tratamento_empresa_aba_ref`.
`MIGRATED_PATHS`: funil-venda-wpp, funil-templates, funil-tratar, mailings, historico.

## 2. UI legado → Next
| Aba/ação | Antes | Ação |
|----------|-------|------|
| Interesse / Pré-venda / Venda / Churn / Bio / Mailing | 3 abas genéricas | 6 abas tipadas |
| Nova Busca PAP + Excel período | ausente | reutilizar PapOnline + download |
| Disparo selecionados / filtrados | ausente | server actions |
| Config disparo | ausente | modal config |
| Export filtrado | ausente | export route |
| Tentativas WPP / Mailings lotes | parcial | enriquecer |

## 3. Workers
`funil_dispatch_service` + `mailing_dispatch_service` → loop `empresas_ativas_para_job` (Etapa 3).

## 4. Veredito
Backend tenant OK; UI MVP → expandir para 6 abas + busca/disparo/export.
