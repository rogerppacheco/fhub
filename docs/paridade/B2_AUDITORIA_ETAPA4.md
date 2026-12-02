# B2 — Auditoria — Relatório Etapa 4 (Workers / validação)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino:** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** jobs/scheduler multi-tenant + testes de isolamento. Sem novas telas (Etapa 3).

---

## 1. Jobs / scheduler — já tenant-OK

Agendamento canônico = **APScheduler** em `crm_app/scheduler.py` (não Celery beat para Auditoria).

| Job (id) | Serviço | Isolamento |
|---|---|---|
| `processar_fallback_sonax_auditoria` | `tasks.processar_fallback_auditoria_ligacoes_sonax` | `empresas_ativas_para_job` + `tenant_context` |
| `processar_relatorio_tratamento` | `relatorio_tratamento_service.processar_envio_relatorio` | idem |
| `encerrar_sessoes_tratamento_ociosas` | loop no scheduler → `encerrar_sessoes_ociosas` | idem (timeout por config da empresa) |
| `processar_relatorio_esteira_gc` | `relatorio_esteira_gc_service` (satélite) | idem |
| Command `sincronizar_gravacoes_auditoria_r2` | `auditoria_gravacao_sync_service.sincronizar_todas_gravacoes_r2` | `--empresa` ou todas ativas com `tenant_context` |

`PedidoAjudaGc` não tem job de background (só request-time sob tenant da API).

Nenhuma reescrita de orquestração foi necessária nesta etapa — os loops Matriz-only do site-record já tinham sido portados.

---

## 2. Testes

### 2.1 Novos — `crm_app/tests/test_auditoria_jobs_isolamento.py`

| Caso | Verifica |
|---|---|
| Jobs registrados no APScheduler | ids Sonax / relatório / timeout / esteira GC |
| `encerrar_sessoes_ociosas` sob tenant | TIMEOUT só na empresa corrente |
| Scheduler `encerrar_sessoes_tratamento_ociosas` | Acme ociosa fecha; Globex fresca permanece |
| `processar_envio_relatorio` | visita cada empresa com `tenant_context` |
| `processar_fallback_auditoria_ligacoes_sonax` | percorre empresas; com tenant no contexto fica só nela |
| `sincronizar_todas_gravacoes_r2` | percorre empresas; filtro `empresa_slug` |

Resultado: **8/8 OK**.

### 2.2 Ampliado — `tenants.tests.IsolamentoAuditoriaTests`

`ROTAS_MIGRADAS` passou a incluir sync lote, Sem SLOT relatório, sincronizar vendas PAP, tratamento/relatorio, pedido-ajuda exportar (além das rotas já cobertas).

Resultado anterior desta classe (models + rotas + webhook): **OK** (junto com a suíte de jobs na corrida combinada, após correção do shutdown do APScheduler no teste de registro).

### 2.3 Check

`python manage.py check` — OK.

---

## 3. Produção (contexto)

Serviços Railway `fhub-scheduler` / `fhub-beat` / `fhub-worker` / `fhub-api` / `fhub-web` ligados a GitHub auto-deploy (`rogerppacheco/fhub@main`). Push com mudança em `backend/**` dispara rebuild dos serviços backend.

---

## 4. Gaps conscientes (fora desta etapa)

- Scripts Cartão/DACC/Boleto e extensão Chrome (UI avançada)
- Secrets Z-API para envio WhatsApp real
- Healthcheck HTTP do `fhub-api` ainda não enforced pela plataforma (ver `docs/infra-railway.md`)

---

**FIM ETAPA 4 — Auditoria 1:1 (mapa → backend → frontend → workers/testes) concluída neste ciclo.**
