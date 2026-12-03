# Controle TTS — Relatório Etapa 1

**Fonte:** `site-record/core/templates/controle_tts.html`  
**Destino:** `fhub` · **2026-12-02** · só mapeamento.  
**Doc prévio:** `C5_CONTROLE_TTS.md` (stub).

---

## 1. Models / paths

| Model | Estado | GAP E2 |
|---|---|---|
| `ControleTTDiaTratado` | TenantAware (0266–0268) | **já OK** |
| `ControleTTCreditoUsoDiario` | TenantAware | **já OK** |
| `ControleTTCreditoCursorPap` | TenantAware | **já OK** |

`MIGRATED_PATHS`: `/api/crm/controle-tts/` — **já OK**.  
Isolamento parcial em `IsolamentoOndaCDTests`. **GAP:** `IsolamentoControleTtsTests` dedicado.

APIs: `GET /`, `GET /proximo/`, `GET|POST|DELETE /tratado/`.

---

## 2. UI legado → Next

| Aba | Legado | Next atual | GAP E3 |
|---|---|---|---|
| Controle | tabela 4 cols + HOJE toggle + banner próximo | stub (não lê `itens`) | tabela + toggle + banner |
| Mês | grid TT × dias + tratado | `?visao=mes` inválido | GET `tratado/?mes=` + grid |

---

## 3. Workers

Sem job APScheduler do módulo (uso reativo no webhook PAP).  
**E4:** teste isolamento HTTP + suite dedicada (sem job).

---

## 4. Plano 2→4

1. E2 IsolamentoControleTtsTests.  
2. E3 UI 1:1 (banner, tabela, toggle, grid mês).  
3. E4 check + docs (N/A job).

---

**FIM ETAPA 1.**
