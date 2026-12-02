# Relatório de Paridade 1:1 — C1 Qualidade / FPD / M10

Fonte: `qualidade.html`, `bonus_m10.html`, `validacao-fpd.html`, `importar_fpd.html`.

## Modelos
Já TenantAware: `QualidadeFocoTratamento` (0263–0265), `SafraM10`/`ContratoM10`/`FaturaM10` (0266–0268).
`MIGRATED_PATHS`: `/api/qualidade/`, `/api/bonus-m10/`.

## UI legado → Next
| Aba Qualidade | Ação |
|---------------|------|
| Painel / Tratamento / Dashboard FPD / Faltam no CRM / Envios | 5 abas tipadas + KPIs + listas |
| Bônus M-10 / FPD / Análise | abas em `/bonus-m10` |

## Veredito
Backend OK; UI MVP → abas 1:1 com APIs reais.
