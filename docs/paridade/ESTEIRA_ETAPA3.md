# Esteira — Relatório Etapa 3 (Frontend 1:1)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record` (`esteira.html`)  
**Destino:** `C:\Projeto_Sysr\fhub/frontend`  
**Documento gerado em:** 2026-12-02  
**Escopo:** UI Next App Router `/t/[slug]/esteira` com paridade do inventário Etapa 1 §2. Sem workers/testes (Etapa 4).

---

## 1. Rotas e shell

| Rota | Função |
|---|---|
| `/t/[slug]/esteira` | 8 abas + filtros + tabela + toolbar + painéis gestão/churn/tempo |
| `/t/[slug]/esteira/exportar` | Proxy Excel (agendados+pendentes, agendamentos do dia, filtro flow, pend. indevidas) |

Nav: item **Esteira** já em `navegacao-da-empresa.tsx`.

---

## 2. Inventário UI coberto (Etapa 1 §2)

### Shell / abas
- [x] `TODOS` · `AGENDADO` · `PENDEN` · `INSTALADAS` · `VENDAS_TOTAIS` (gestão) · `GESTAO_APROVEITAMENTO` · `CHURN_TRATAMENTO` · `TEMPO_TRATAMENTO`
- [x] Paginação primeira/ant/próx/última + page size 50/100/200/500
- [x] Contadores nas abas Todos / Agendados / Pendentes (quando API devolve)

### Filtros
- [x] Busca CPF / O.S.
- [x] Turno MANHA/TARDE (contextual Agendado/Todos)
- [x] Tipo pendência CLIENTE/TECNICA (contextual Pendentes/Todos)

### Chrome / ações
- [x] Consultar / cancelar PAP
- [x] Nio massa / cancelar Nio
- [x] Reagendar cliente (lote)
- [x] Toggle WPP ao mudar status
- [x] Config WPP BackOffice + relatório pend. cliente (modal)
- [x] Lembrete instalação
- [x] Exports: Agend.+Pend. · Excel filtro · Agend. do dia · Pend. indevidas

### Modais
- [x] Agendamento (OS + data + período)
- [x] Instalação (data + antecipou + boas-vindas)
- [x] Pendência (motivo + obs + WPP cliente)
- [x] Editar venda (status / OS / agenda / obs)
- [x] Config esteira
- [x] Lembrete
- [x] Nio: confirm via action (sem modal Bootstrap) — paridade inventário

### Linha
- [x] Select status → modais condicionais ou PATCH direto
- [x] Editar · Reagendar? · Antecipar? · Nio unitário (7029/CLIENTE/CPF11)
- [x] Copiar endereço / telefone
- [x] Coluna lista agendamento (display-only)

### Painéis
- [x] Gestão aproveitamento (KPIs + por vendedor)
- [x] Churn tratamento (lista + ranking)
- [x] Tempo tratamento (módulo ESTEIRA)

---

## 3. Arquivos principais

| Área | Path |
|---|---|
| Modelos / helpers | `src/lib/esteira-modelos.ts` |
| API server | `src/lib/esteira.ts` |
| Actions | `src/lib/acoes-esteira.ts` |
| Shell + tabela | `src/components/esteira/painel-esteira.tsx` |
| Modais | `src/components/esteira/modais-esteira.tsx` |
| Painéis aux. | `src/components/esteira/paineis-auxiliares.tsx` |
| Page | `src/app/t/[slug]/esteira/page.tsx` |
| Export | `src/app/t/[slug]/esteira/exportar/route.ts` |

---

## 4. Verificação

- `npx tsc --noEmit` (frontend) — **OK**

---

## 5. Fora desta etapa (Etapa 4)

- Workers / jobs sync PAP, lista agendamento, relatórios + testes isolamento cross-empresa
- Modais satélite opcionais do legado (adiantamento sábado lote, pedido ajuda GC, status agendamento do dia dedicado) — podem ser ampliados na regressão
- Gaps conscientes: Cartão/DACC/Boleto UI, extensão Chrome, secrets Z-API

---

**FIM ETAPA 3 — aguardando aprovação para Etapa 4 (Workers/testes).**
