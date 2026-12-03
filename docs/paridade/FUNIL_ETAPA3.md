# Funil — Relatório Etapa 3 (Frontend 1:1)

**Fonte (READ-ONLY):** `site-record/core/templates/funil-vendas.html`  
**Destino:** `C:\Projeto_Sysr\fhub/frontend`  
**Documento gerado em:** 2026-12-02  
**Escopo:** UI Next `/t/[slug]/funil` com paridade do inventário Etapa 1 §2.

---

## 1. Rotas e shell

| Rota | Função |
|---|---|
| `/t/[slug]/funil` | 7 abas + listas + barra/disparo |
| `/t/[slug]/funil/exportar` | Proxy Excel histórico PAP |

---

## 2. Inventário coberto

- [x] Abas Interesse / Pré-venda / Venda / Churn / Bio / Mailing / Tentativas WPP
- [x] Barra de ações (PAP online, enviar filtrados/selecionados, Match Assertiva, Excel, config disparo)
- [x] Seleção em massa + filtros client-side (histórico)
- [x] Churn → `/api/crm/esteira/churn-tratamento/`
- [x] Bio → `/api/crm/repescagem-bio/`
- [x] Mailing → lotes + disparar lote / elegíveis / reenviar falhas
- [x] Export route JWT + `X-Tenant-Slug`

---

## 3. Arquivos

| Área | Path |
|---|---|
| Page | `app/t/[slug]/funil/page.tsx` |
| Listas | `components/funil/lista-funil.tsx` |
| Barra | `components/funil/barra-acoes.tsx` |
| Lib/actions | `lib/funil.ts`, `lib/acoes-funil.ts`, `lib/funil-modelos.ts` |

---

## 4. Verificação

- `npx tsc --noEmit` — **OK**

---

**FIM ETAPA 3 — Workers/testes em seguida (sem gate).**
