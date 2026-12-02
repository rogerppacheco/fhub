# B2 — Auditoria — Relatório Etapa 3 (Frontend Next 1:1)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino:** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** UI Next App Router espelhando fluxos canônicos de `auditoria.html`. Sem workers/testes de integração (Etapa 4).

---

## 1. Lib / server actions

| Ação | Endpoint | Notas |
|---|---|---|
| `enviarSemSlot` | `POST /api/crm/auditoria/sem-slot/enviar/` | FormData multipart (print + datas/turno) |
| `enviarPedidoAjudaGc` | `POST /api/crm/pedido-ajuda-gc/enviar/` | FormData; `origem=auditoria` |
| `enviarResumoPlanoWhatsapp` | `POST /api/crm/vendas/{id}/enviar-resumo-plano-whatsapp/` | |
| `iniciarLigacaoComOpcoes` | `POST /api/crm/auditoria/ligacoes/{id}/iniciar/` | destino / ramal / origem |
| `sincronizarLigacaoIndividual` | `POST /api/crm/auditoria/ligacoes/{id}/sincronizar/` | |
| `finalizarAuditoria` | (já existente) | agora envia `data_agendamento` + `periodo_agendamento` em `dados_atualizados` |
| `chamarApi` | — | aceita `FormData` sem forçar `Content-Type: application/json` |

Rotas BFF Next:

- `/t/[slug]/auditoria/exportar` — `lista-excel` | `sem-slot` | `ajuda-gc`
- `/t/[slug]/auditoria/opcoes-ligacao`
- `/t/[slug]/auditoria/contexto-ajuda-gc`

---

## 2. UI entregue (paridade funcional)

### 2.1 Shell / fila (`page.tsx` + `lista-fila-auditoria`)

- 5 abas: lista / inclusão / resumo / tempo / ligações
- Filtros de período: Todos / Hoje / Ontem / 7 dias → `data_inicio` / `data_fim`
- Chips de status + busca local
- Ações por linha: Auditar / Continuar + Ajuda GC (`?ajuda=1`)
- Bio inline (consulta Br Pronto)

### 2.2 Barra de ações

- Sync PAP, sync ligações lote
- Export lista Excel
- Relatório Sem SLOT (modal período)
- Export ajuda GC (modal período + `origem=auditoria`)
- Atualizar + PAP online

### 2.3 Detalhe da venda (`painel-venda-auditoria`)

- Header: Alocar / Liberar / Ligar e gravar / Resumo WhatsApp / Ajuda GC / Sem SLOT (se CADASTRADA)
- Script 6 pills: Identidade · Contato · Endereço · Oferta & Pagto · Finalização · Retorno
- ViaCEP no endereço
- Rodapé legado: Reprovar / Pendenciar / Só auditar / Aprovar e cadastrar (`name=status`)
- Ligações: link **Ouvir** (OneDrive/provedor) ou Sync gravação
- Modais: `ModalLigar`, `ModalSemSlot`, `ModalPedidoAjudaGc` (abre também via `?ajuda=1`)

### 2.4 Histórico de ligações

- Painel com link Ouvir (sem `<audio>` HTML5 — paridade site-record)

---

## 3. Gaps conscientes (fora do escopo desta etapa / Etapa 4+)

- Scripts específicos Cartão / DACC / Boleto (overlays legados)
- Extensão Chrome / overlays de máscara avançados
- Envio WhatsApp real depende de secrets Z-API no Railway (não inventados)
- Workers / beat / testes de isolamento e E2E → **Etapa 4**

---

## 4. Verificação

- `npx tsc --noEmit` (frontend) — OK

---

**FIM ETAPA 3 — aguardando aprovação para Etapa 4 (Workers / testes).**
