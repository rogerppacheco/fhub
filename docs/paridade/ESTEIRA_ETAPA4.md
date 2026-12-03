# Esteira — Relatório Etapa 4 (Workers / validação)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino:** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** regressão jobs multi-tenant + testes isolamento mudança de status esteira. Sem novas telas.

---

## 1. Jobs / scheduler — isolamento

Agendamento canônico = **APScheduler** em `crm_app/scheduler.py`.

| Job (id) | Serviço / comando | Isolamento |
|---|---|---|
| `sync_status_esteira_pap_noturno` | `sync_status_esteira_pap` | **já** `empresas_ativas_para_job` + `tenant_context` (+ `--empresa`) |
| `lista_agendamento_vendedor_diario` | `processar_disparo_lista_agendamento` | **já** loop tenant; command `enviar_lista_agendamento_vendedor` ganhou `--empresa` |
| `processar_relatorio_esteira_gc` | `relatorio_esteira_gc_service` | **já** loop tenant |
| `processar_relatorio_pendencia_cliente` | `relatorio_pendencia_cliente_service` | **já** loop tenant |
| `encerrar_sessoes_tratamento_ociosas` | timeout ESTEIRA/AUDITORIA | **já** (Auditoria E4) |

Nenhuma orquestração Matriz-only silenciosa encontrada nesta etapa.

---

## 2. Testes

### 2.1 Novo — `crm_app/tests/test_esteira_jobs_isolamento.py`

| Caso | Verifica |
|---|---|
| Jobs registrados no APScheduler | sync PAP, lista agendamento, GC, pend. cliente, timeout sessões |
| `sync_status_esteira_pap` | visita cada empresa / filtra `--empresa` |
| Lista agendamento | loop multi-tenant; com tenant no contexto fica só nela |
| Relatório esteira GC | visita cada empresa em dia útil |
| Relatório pendência cliente | visita cada empresa em dia útil |
| PATCH `status_esteira` | Acme não altera venda Globex; Acme atualiza só a própria |

Resultado: **9/9 OK**.

### 2.2 Ampliado — `tenants.tests.IsolamentoEsteiraTests`

`ROTAS_MIGRADAS` + exports `exportar-agendamentos/` e `exportar-agendados-pendentes/`.

Resultado: **10/10 OK**.

### 2.3 Check

`python manage.py check` — OK.

---

## 3. Produção

Push em `backend/**` dispara rebuild Railway (`fhub-api` / `fhub-scheduler` / workers). Ver `docs/infra-railway.md`.

---

## 4. Gaps conscientes (fora do ciclo Esteira 1:1)

- Modais satélite opcionais do legado (adiantamento sábado lote, pedido ajuda GC dedicado na esteira)
- UI Cartão / DACC / Boleto, extensão Chrome, secrets Z-API

---

**FIM ETAPA 4 — Esteira 1:1 (mapa → backend → frontend → workers/testes) concluída neste ciclo.**
