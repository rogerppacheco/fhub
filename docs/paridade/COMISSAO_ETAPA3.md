# Comissão — Relatório Etapa 3 (Frontend 1:1)

**Fonte (READ-ONLY):** `site-record/core/templates/comissionamento.html`  
**Destino:** `C:\Projeto_Sysr\fhub/frontend`  
**Documento gerado em:** 2026-12-02  
**Escopo:** UI Next `/t/[slug]/comissao` com gaps do inventário Etapa 1 §2.3.

---

## 1. Rotas

| Rota | Função |
|---|---|
| `/t/[slug]/comissao` | 3 abas + filtro período |
| `/t/[slug]/comissao/exportar` | Proxy PDF / Excel resumo / Excel extrato |
| `/t/[slug]/comissao/historico-detalhe` | Proxy `historico-detalhe/` (JWT + slug) |

---

## 2. Inventário coberto nesta etapa

- [x] Tabela **Extrato** sob o card da folha (`vendedor.extrato`) + filtros + blocos status
- [x] **Fechar pagamento** → `POST /api/crm/fechar-pagamento/`
- [x] **Reabrir mês** → `POST /api/crm/reabrir-pagamento/`
- [x] Histórico **Ver** detalhe por vendedor
- [x] (já existia) abas, WPP, exports, adiantamentos, card planos

Fora de escopo consciente: modal e-mail extrato (WPP/PDF cobrem envio).

---

## 3. Arquivos

| Área | Path |
|---|---|
| Extrato | `components/comissao/tabela-extrato.tsx` |
| Fechamento | `components/comissao/fechamento-mes.tsx` |
| Histórico | `components/comissao/lista-historico.tsx` (client + Ver) |
| Actions | `lib/acoes-comissao.ts` (`fecharPagamentoMes`, `reabrirPagamentoMes`) |
| Lib | `lib/comissao.ts`, `lib/comissao-modelos.ts` |

---

## 4. Verificação

- `npx tsc --noEmit` — a rodar na Etapa 4 / imediatamente após.

---

**FIM ETAPA 3 — Workers/testes em seguida (sem gate).**
