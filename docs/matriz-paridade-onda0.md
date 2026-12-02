# Matriz de paridade — Onda 0 (site-record → Fhub)

Fonte de verdade do progresso multi-tenant. Atualizar a cada módulo concluído.

| Módulo | Fase | Backend tenant | Jobs tenant | UI Next | Testes isolamento | Deploy | Notas |
|--------|------|----------------|-------------|---------|-------------------|--------|-------|
| Cadastros | A | OK | — | OK | OK | OK | Catálogos |
| Clientes | A | OK | — | OK | OK | OK | |
| Vendas | A | OK | — | OK (MVP) | OK | OK | Fechar campos/gatilhos legado |
| Usuários / Gestão acessos | A/D | OK (isolado) | — | OK (MVP) | OK | OK | Governança fecha PAP |
| WhatsApp inbox | A | OK | parcial | OK (MVP) | OK | OK | Templates/mídia/kanban pendentes |
| WhatsApp config | A | parcial | — | pendente | — | — | |
| Hub Área Interna | A | — | — | OK | — | OK | Cards visão geral + nav |
| Workers Railway (beat/pap/webhook) | A | — | infra | — | — | **blocker** | Só api/worker/web no ar; ver `docs/infra-railway.md` |
| Esteira | B1 | OK | OK (sync PAP) | OK | OK | OK | 0254–0256 |
| Auditoria + satélites | B2 | OK | OK | OK | OK | OK | 0248–0253 |
| Funil de vendas | B3 | OK | parcial | OK (MVP) | OK | OK | 0257–0259 |
| Comissão | B4 | OK | OK | OK (1:1) | OK | OK | 0260–0262 + 0272–0274 PagamentoComissao* |
| Qualidade / FPD / M10 | C1 | OK | parcial | OK (MVP) | OK | OK | 0263–0265 + 0266–0268 M10 |
| Boas Vindas | C2 | OK | parcial | OK (MVP) | parcial | OK | 0263–0265 |
| Antecipar Inst. | C3 | OK (satélite Aud) | parcial | parcial | OK | OK | UI dedicada pendente |
| Performance | C4 | OK | OK | OK (MVP) | OK | OK | 0266–0268; job com tenant_context |
| Controle de TT's | C5 | OK | — | OK (MVP) | OK | OK | 0266–0268 |
| Governança | D1 | OK (PAP) | — | OK (MVP) | OK | OK | CredencialRoboPAP 0039–0041 |
| Central Importações | D2 | OK | parcial | OK (MVP) | OK | OK | 0266–0268 |
| Presença / Painel Segunda | D3 | OK | parcial | OK (MVP) | OK | OK | UI Next; Painel Segunda pendente |
| Vertical / CDOI | D4 | OK | parcial | OK (MVP) | OK | OK | 0266–0268 |
| Apoia / Conhecimento IA / Informa | D5 | OK | — | OK (MVP) | OK | OK | 0266–0268 |

## Padrão por módulo

1. Models → `TenantAwareModel` + migração 3 fases (A opcional → B Matriz/venda → C obrigatória)
2. Paths → `MIGRATED_PATHS`
3. Jobs → `empresas_ativas_para_job` + `tenant_context`
4. UI → `/t/[slug]/…` + nav
5. `Isolamento*Tests` + `scripts/deploy.ps1`

## Fora de escopo

- site-record permanece projeto separado (sem cutover/desligamento neste plano).
