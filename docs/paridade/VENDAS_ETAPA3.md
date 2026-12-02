# Vendas — Relatório Etapa 3 (Frontend 1:1)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record` (`crm_vendas.html`)  
**Destino:** `C:\Projeto_Sysr\fhub/frontend`  
**Documento gerado em:** 2026-12-02  
**Escopo:** UI Next App Router `/t/[slug]/vendas` com paridade do inventário Etapa 1 §2. Sem workers/testes (Etapa 4).

---

## 1. Rotas e shell

| Rota | Função |
|---|---|
| `/t/[slug]/vendas` | Lista + abas + pills + filtros + dashboard |
| `/t/[slug]/vendas/nova` | Wizard APP/SEM_APP + formulário completo |
| `/t/[slug]/vendas/[id]` | Detalhe; `?editar=1` abre formulário |
| `/t/[slug]/vendas/exportar` | Proxy Excel (filtro / base completa) |

---

## 2. Inventário UI coberto

### Shell / lista
- [x] 3 abas: Minhas Vendas · Visão de Equipe · Dashboard
- [x] Pills esteira: Todos / Pendentes / Agendados / Instalados / Cancelados
- [x] Filtros: busca, data início/fim
- [x] Tabela (~11 colunas) + ações por linha
- [x] Nova venda, Boas Vindas, Excel filtro, Baixar base
- [x] Classificar CNPJs (MEI) / Corrigir razões (gestão)

### Ações de linha
- [x] Abrir detalhe / editar
- [x] Reemissão (`ModalReemissao` → `/api/crm/duplicar-venda/`)
- [x] Reenviar WPP aprovação
- [x] Excluir venda

### Formulário
- [x] Wizard origem APP / SEM_APP + tem fixo + OS automática
- [x] Campos cliente, endereço, ViaCEP, representante (CNPJ)
- [x] Plano, forma pagamento, status tratamento/esteira, vendedor (gestão)
- [x] Create + update via server actions

### Dashboard / exports
- [x] Aba Dashboard → `PainelDashboardVendas` + `/api/crm/dashboard-resumo/`
- [x] Export Excel via route handler com JWT + `X-Tenant-Slug`
- [x] Modal Boas Vindas

---

## 3. Arquivos principais

| Área | Path |
|---|---|
| Modelos / helpers | `src/lib/vendas-modelos.ts` |
| API server | `src/lib/vendas.ts` |
| Actions | `src/lib/acoes-vendas.ts` |
| Lista | `src/components/vendas/lista-de-vendas.tsx` |
| Form | `src/components/vendas/formulario-de-venda.tsx` |
| Modais | `modal-reemissao.tsx`, `modal-boas-vindas.tsx` |
| Dashboard | `painel-dashboard-vendas.tsx` |
| Detalhe | `detalhe-da-venda.tsx` |

---

## 4. Verificação

- `npx tsc --noEmit` (frontend) — **OK**

---

## 5. Fora desta etapa (Etapa 4)

- Testes de isolamento Cliente / Venda / HistoricoAlteracaoVenda
- Jobs OSAB/PAP por empresa (já tenant-OK na Auditoria; cobrir regressão)
- Gaps conscientes fora do contrato `crm_vendas.html`: Cartão/DACC/Boleto UI dedicada, extensão Chrome, secrets Z-API

---

**FIM ETAPA 3 — aguardando aprovação para Etapa 4 (Workers/testes).**
