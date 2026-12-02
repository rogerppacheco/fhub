# B2 — Auditoria — Relatório Etapa 2 (Backend tenant)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino:** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** models TenantAware + UniqueConstraint(empresa), migrações 3 fases, DRF `IsTenantMember` + `is_member`, `MIGRATED_PATHS`. Sem Frontend (Etapa 3).

---

## 1. Models + UniqueConstraint — já OK

| Model | TenantAware | UniqueConstraint fhub |
|---|---|---|
| `AuditoriaLigacao` | OK | só `empresa` obrigatória |
| `AuditoriaSemSlotGC` | OK | só `empresa` obrigatória |
| `DemandaInclusaoViabilidade` | OK | `uniq_demanda_inclusao_empresa_protocolo` `(empresa, protocolo)` |
| `SessaoTratamento` | OK | só `empresa` obrigatória |
| `RelatorioTratamentoConfig` | OK | `uniq_relatorio_tratamento_config_empresa` `(empresa,)` |
| `PedidoAjudaGc` | OK | só `empresa` obrigatória |
| `EtapaErroAjudaGc` | OK | `uniq_etapa_erro_ajuda_gc_empresa_contexto_nome` `(empresa, contexto, nome)` |
| `AnteciparInstalacaoConfig` | OK | `uniq_antecipar_config_empresa` `(empresa,)` |

Nenhum unique global legado reintroduzido.

## 2. Migrações 3 fases — já OK (sem gaps)

| Faixa | Conteúdo |
|---|---|
| `0248` → `0250` | Núcleo: Ligacao / SemSlot / DemandaInclusao (A null → B matriz → C required + uniq protocolo) |
| `0251` → `0253` | Satélites: AnteciparConfig / EtapaErro / PedidoAjuda / Solicitacao / Sessao / RelatorioConfig |

Aplicado localmente: `[X]` em 0248–0253. Sem novas migrações de auditoria.

## 3. DRF / paths — já OK

- `IsTenantMember`: default em `REST_FRAMEWORK` + enforcement central (`tenants.enforcement.instalar`).
- `is_member` + `PERFIS_AUDITORIA` / grupos nas APIs de auditoria, ligações, sem-slot, sync PAP, inclusão, tempo tratamento e actions do `VendaViewSet`.
- `MIGRATED_PATHS` já contém:
  - `/api/crm/auditoria/`
  - `/api/crm/tratamento/`
  - `/api/crm/pedido-ajuda-gc/`
  - `/api/crm/etapas-erro-ajuda-gc/`
  - `/api/crm/antecipar-instalacao/`

## 4. Alteração nesta etapa

**Drift Sem SLOT e-mail (testes vs utils):** `processar_envio_sem_slot` agora:
- aceita sucesso só com e-mail do GC (`sem_slot_email_gc_ativo` + `email_gc`);
- chama `pedido_ajuda_gc_service.enviar_email_gc` com print em anexo;
- grava `enviado_email`;
- mensagem de falha sem destino menciona e-mail do GC.

Teste: `crm_app.tests.test_auditoria_sem_slot` — OK.

---

**FIM ETAPA 2 — aguardando aprovação para Etapa 3 (Frontend).**
