# Relatório de Paridade 1:1 — B2 Auditoria

Fonte: `site-record/core/templates/auditoria.html` (~4743 linhas) + APIs/services.

## 1. Modelos / DB
Já TenantAware: `AuditoriaLigacao`, `AuditoriaSemSlotGC`, `DemandaInclusaoViabilidade`, `SessaoTratamento`, `RelatorioTratamentoConfig`, `PedidoAjudaGc`, `EtapaErroAjudaGc`, `Venda` (fila).
`MIGRATED_PATHS`: `/api/crm/auditoria/`, `/api/crm/tratamento/`, `/api/crm/pedido-ajuda-gc/`.
Workers: `auditoria_gravacao_sync_service` e `relatorio_tratamento_service` já usam `empresas_ativas_para_job` + `tenant_context`.

## 2. UI legado → Next (gaps)

| Elemento | Fhub antes | Ação |
|----------|------------|------|
| Abas lista/inclusão/resumo/tempo/ligações | parcial | manter + enriquecer |
| Filtros data + busca fila | parcial | server-side |
| Sync PAP online + Excel PAP | ausente | toolbar |
| Sync lote ligações / sync vendas PAP | ausente | toolbar |
| Export lista Excel / Sem SLOT / ajuda GC | ausente | toolbar |
| Modal script 6 pills (Identidade→Retorno) | MVP simples | **script completo** |
| Reprovar/pendenciar + Aprovar + Agendar (OS) | parcial finalizar | modais |
| Biometria Br Pronto (checar/listar) | ausente | ações |
| Ligação gravada por venda | parcial histórico | iniciar/sync |
| Pedido ajuda GC | ausente | botão |

## 3. DRF
Endpoints principais já no `urls.py`. Gap: wire no Next + garantir PATCH campos do script (nome_mae, telefones, endereço, biometria flags, etc.).

## 4. Fechamento (pós-gaps)
- Biometria Br Pronto: lista + script (POST `/api/crm/consultar-biometria-brpronto/`) + `MIGRATED_PATHS`
- Exports: lista Excel + Sem SLOT via `/t/[slug]/auditoria/exportar`
- PAP online: Buscar do PAP (importar → poll status → sync → Excel) + config período + tela login MFA
- Sync vendas PAP (cruzar fila) + sync ligações lote

## 5. Veredito
**Paridade B2 Auditoria 1:1 para fluxos operacionais principais** (Etapas 1–4 fechadas em 02/12/2026: mapa → backend tenant → frontend Next → workers/testes). Detalhe restante menor: scripts Cartão/DACC/Boleto, extensão Chrome, secrets Z-API. Relatórios: `B2_AUDITORIA_ETAPA1.md` … `B2_AUDITORIA_ETAPA4.md`.
