# Relatório de Paridade 1:1 — B1 Esteira

Fonte legada (somente leitura): `C:\Projeto_Sysr\site-record`
Destino: `C:\Projeto_Sysr\fhub`

## 1. Modelos / DB

### Já TenantAware (migrações 0254→0256)
| Modelo | Unicidade / notas |
|--------|-------------------|
| `EsteiraVendasConfig` | `uniq_esteira_vendas_config_empresa` |
| `VendaEsteiraEvento` | via venda |
| `PendenciaIndevidaRegistro` | via venda |
| `SyncStatusEsteiraExecucao` | jobs PAP |
| `NioReagendamentoExecucao` / `NioReagendamentoItem` | massa Nio |
| `ListaAgendamentoVendedorEnviado` / `ListaAgendamentoVendedorSessao` | lista diária WPP |
| `ChurnConsultaDebitoLote` / `ChurnConsultaDebitoNio` | `uniq_churn_debito_nio_empresa_cpf` |
| `Venda` / `MotivoPendencia` / `StatusCRM` / `StatusAgendamento` | núcleo fila |

### GAP — ainda sem `empresa` (Etapa 1)
| Modelo | Origem | Backfill |
|--------|--------|----------|
| `PendenciaClienteMsgEnviada` | msg WPP pendência CLIENTE | `venda.empresa` |
| `LembreteInstalacaoEnviado` | lembrete instalação | `venda.empresa` |
| `PossoAnteciparVendedorEnviado` | consulta antecipar vendedor | `venda.empresa` |
| `PossoReagendarConsultorSessao` | fluxo reagendar consultor | `venda.empresa` |
| `ReagendamentoClienteSessao` | reagendar c/ cliente (lote) | `venda.empresa` |

## 2. UI legado (`esteira.html` ~6220 linhas) → Next

### Abas
| Aba legado | Fhub Next (antes) | Ação |
|------------|-------------------|------|
| Todos | parcial | manter + filtros avançados |
| Agendados | parcial | + faixa datas, turno, status agend., painel filtros |
| Pendentes | parcial | + tipo/motivo pendência |
| Instaladas | **AUSENTE** | criar |
| Vendas Totais | **AUSENTE** | criar |
| Gestão (aproveitamento) | **AUSENTE** | criar |
| Churn | **AUSENTE** | criar |
| Tempo | **AUSENTE** | criar |

### Toolbar / ações
- Busca CPF/OS (server-side)
- Sync/Consulta status PAP (iniciar/cancelar/badge)
- Nio reagendamento massa (iniciar/cancelar/badge)
- Reagendar c/ cliente + filtro retorno cliente
- Recarregar
- Menu Opções: filtros lista/colunas, toggle WPP, adiant. sábado lote, exportar hoje, agendados+pendentes, pend. indevidas, acionamentos GC, config WPP BO, pend. cliente WPP, lembrete
- Toggle colunas visíveis
- Paginação (1ª/ant/goto/próx/últ + page size)

### Modais
`editar-venda`, `agendamento`, `status-agendamento`, `instalacao`, `pendencia`, `enviar-wpp-cliente`, `config-esteira`, `relatorio-pend-cliente`, `relatorio-pend-indevidas`, `adiant-sabado-lote`, `marcar-adiant-sabado`, `enviar-lembrete` + partials `pedido_ajuda_gc_*`

### Ações por linha
Alterar status (agendar/pendência/instalada), status agendamento, posso antecipar, posso reagendar, Nio unitário, pedido ajuda GC, adiant. sábado, abrir edição.

### Fhub Next atual (MVP)
- 3 abas, chips status, busca client-side, lista simples, detalhe com PATCH básico.
- **Não é paridade 1:1** — Etapa 4 obrigatória.

## 3. Regras de negócio / jobs

| Job / fluxo | Arquivo | Tenant? |
|-------------|---------|---------|
| Sync status PAP noturno | `sync_status_esteira_pap` + scheduler | parcial (serviço já usa `tenant_context`) |
| Consulta status PAP (manual) | `esteira_consulta_status_pap_*` | API sob `/esteira/` |
| Nio reagendamento | `nio_reagendamento_*` | parcial |
| Relatório esteira GC | `relatorio_esteira_gc_service` | **GAP** — `objects.first()` sem loop empresas |
| Relatório pendência CLIENTE | `relatorio_pendencia_cliente_service` | **GAP** — idem |
| Lista agendamento vendedor | `esteira_lista_agendamento_vendedor_service` | verificar |
| Limpar esteira auditoria | `limpar_esteira_auditoria` | verificar |
| Webhook respostas WPP (lembrete/posso/reagendar) | services + webhook | precisa empresa da venda |

## 4. DRF / MIGRATED_PATHS

Prefixo `/api/crm/esteira/` **já está** em `MIGRATED_PATHS` (middleware tenants).

Endpoints legado (já espelhados no fhub `urls.py`):
- exportar-agendamentos, exportar-agendados-pendentes
- enviar-lembrete-instalacao
- posso-antecipar/<id>, posso-reagendar/<id>
- sync-status-pap/{iniciar,cancelar,status}
- consulta-status-pap/{iniciar,cancelar,status}
- nio-reagendamento/{iniciar,cancelar,status,<id>}
- gestao-aproveitamento, churn-tratamento (+ debitos-nio)
- config/, relatorio-pendencia-cliente/enviar/
- vendas `flow=esteira` + `esteira-contadores`

GAP Etapa 2: garantir `IsTenantMember` + checks de grupo legado em views satélite; criar/ajustar se serializers não expõem campos de retorno cliente / posso_* na fila.

## 5. Veredito Etapa 0

**Paridade atual: ~40% backend estrutural / ~15% UI.**
Não declarar concluído. Preencher satélites TenantAware → workers → UI 1:1 → validação.
