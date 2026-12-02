# Relatório de Paridade 1:1 — C2 Boas Vindas

Fonte: `boas-vindas.html`.

## Modelos
Já TenantAware: StatusBoasVindas, BoasVindasEnviado, MensagemClienteBoasVindas.
GAP: `FilaEnvioBoasVindas` → 0275–0277 TenantAware via venda.

## UI
| Aba | API |
|-----|-----|
| Instalações | `/api/crm/boas-vindas/instalacoes/` |
| Retornos | `/api/crm/boas-vindas/retornos/` |

## Workers
`processar_fila_boas_vindas` → loop `empresas_ativas_para_job` + `tenant_context`.
