# Vendas — Relatório Etapa 4 (Workers / validação)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino:** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** jobs OSAB/PAP/esteira multi-tenant + testes de isolamento Cliente/Venda/Histórico. Sem novas telas.

---

## 1. Jobs / commands — isolamento

| Job / comando | Antes | Depois |
|---|---|---|
| `sync_status_esteira_pap` | já `empresas_ativas_para_job` + `tenant_context` | **já OK** |
| `processar_fila_boas_vindas` | já loop por empresa | **já OK** |
| `importar_osab_bi_pap` (+ scheduler 07:30/13:00/19:00) | Matriz-only (CredencialRoboPAP sem tenant) | **loop por empresa** + `--empresa` + skip sem robô |
| `sincronizar_data_abertura_osab_crm` | `Venda`/`ImportacaoOsab` sem tenant → Matriz | **loop por empresa** + `--empresa` |

Scheduler APScheduler (`crm_app/scheduler.py`) já registra os ids; os wrappers só `call_command` — o isolamento ficou nos commands.

---

## 2. Testes — `crm_app/tests/test_vendas_jobs_isolamento.py`

| Grupo | Casos |
|---|---|
| Models | `HistoricoAlteracaoVenda` ⊂ TenantAware; isolamento Acme/Globex; herda empresa do contexto; Cliente/Venda isolados; MotivoPendencia unique `(empresa, nome)` |
| Rotas UI CRM | paths Etapa 2 (`vendas`, `duplicar-venda`, `dashboard-resumo`, catálogos, lista-vendedores, viacep) → `tenant_required` sem slug; 403 cross-tenant |
| Jobs | ids APScheduler OSAB×3 + sync esteira + boas-vindas; `importar_osab_bi_pap` visita cada empresa / filtra slug; `sync_status_esteira_pap` idem; `sincronizar_data_abertura_osab_crm` atualiza só a empresa pedida |

Resultado: **12/12 OK**.

`python manage.py check` — OK.

---

## 3. Produção

Push em `backend/**` dispara rebuild Railway (`fhub-api` / `fhub-scheduler` / workers). Ver `docs/infra-railway.md`.

---

## 4. Gaps conscientes (fora do ciclo Vendas 1:1)

- UI dedicada Cartão / DACC / Boleto
- Extensão Chrome
- Secrets Z-API para WhatsApp real em todos os tenants

---

**FIM ETAPA 4 — Vendas 1:1 (mapa → backend → frontend → workers/testes) concluída neste ciclo.**
