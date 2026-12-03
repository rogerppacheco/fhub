# Importações — Etapa 1 (mapa 1:1)

**Fonte:** `site-record/core/templates/importacoes.html` + `importar_*.html` / `validacao-*.html`  
**Destino:** `fhub` · **2026-12-02**

## Abas legado
Processos de Importação (11 cards) · Validações e Monitoramento (7).

## Models a tenantizar (E2)
CicloPagamento, AreaVenda, LogImportacao{OSAB,Legado,Agendamento,Churn,DFV,GdpPreco,Recompra,EstabelecimentoCNPJ}, GdpPrecoMunicipio.

## Já TenantAware
ImportacaoOsab/Churn/Agendamento/Recompra/FPD/CNPJ, LogImportacaoFPD.

## Jobs
`importar_osab_bi_pap` 07:30/13:00/19:00 (já com loop tenant).

**FIM ETAPA 1.**
