# Relatório de Paridade 1:1 — C3 Antecipar Instalação

Fonte: `antecipar-instalacao.html`.

## Modelos / paths
`AnteciparInstalacaoConfig`/`Solicitacao` já TenantAware; `MIGRATED_PATHS` `/api/crm/antecipar-instalacao/`.

## UI
| Aba | API |
|-----|-----|
| Solicitar | buscar + solicitar |
| Configuração | GET/PUT config |
| Histórico | historico + export |

Página Next dedicada `/t/[slug]/antecipar-instalacao` (antes ausente).
