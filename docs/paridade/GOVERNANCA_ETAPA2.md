# Governança — Etapa 2 (100%)

**2026-12-02.**

## Migrações

- crm_app `0290–0292`: CidadeOfertaEspecial, Campanha, LancamentoFinanceiro, PapBoEmUso, HistoricoConsultaAutomacaoPAP, WhatsAppIaConfig, WhatsAppTelefoneSemIa
- core `0004–0006`: DiaFiscal, RegraAutomacao (cópia calendário Matriz → empresas)

## MIGRATED_PATHS

cidades-oferta-especial, campanhas, lancamentos-financeiros, liberar-pap-bo, historico-consultas-pap-bo, whatsapp-ia-config, whatsapp-telefones-sem-ia, regras-automacao, dias-fiscais.

`/api/regras-automacao/` removido de `LEGACY_UNSCOPED_PATHS`.

## Testes

`IsolamentoGovernancaTests` ampliado (12 models + rotas).

**FIM ETAPA 2.**
