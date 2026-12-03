# Estado do ciclo de paridade 1:1 (fhub ← site-record)

**Atualizado em:** 2026-12-02  
**Regra de trabalho:** só `fhub` (WRITE). `site-record` = READ-ONLY.  
**Gate:** desligado pelo usuário — executar Etapas 1→4 de cada módulo sem pausar para OK.  
**Anti-alucinação:** inventário sempre a partir de arquivos reais; docs `*_ETAPA*.md` = fonte de verdade.  
**Contexto persistente:** store `paridade-fhub-contexto.md`.

---

## Concluídos (ciclo 1:1 mapa → backend → frontend → workers)

| Módulo | Commits / docs | Notas |
|---|---|---|
| Onda B | ESTEIRA…COMISSAO | Gaps permanentes Cartão/DACC/Boleto, Chrome, Z-API |
| Onda C | QUALIDADE…CONTROLE_TTS | C3–C5 fechados |
| **Governança (D1)** | `GOVERNANCA_ETAPA1…4.md` | 11 seções; gaps UI comissionamento (ex. “Bônus e Descontos”) |
| **Importações (D2)** | `IMPORTACOES_ETAPA1…4.md` | tenant 0293–0295; hub upload 11 tipos |
| **Presença (D3)** | `PRESENCA_ETAPA1…4.md` | Painel Segunda API correta |
| **Vertical (D4)** | `VERTICAL_ETAPA1…4.md` | 5 abas CDOI |
| **Apoia/IA/Informa (D5)** | `APOIA_IA_INFORMA_ETAPA1…4.md` | upload/CRUD + dashboard bot |

---

## Em andamento / próximo

| Ordem | Módulo | Doc base | Próximo ato |
|---|---|---|---|
| **agora** | **Pós-Onda D** | raio-x | WhatsApp config/inbox; polish Governança Comissionamento; hub Antecipar |

---

## Padrão de etapas (obrigatório)

1. **Etapa 1** — engenharia reversa → `*_ETAPA1.md`  
2. **Etapa 2** — TenantAware + migrações 3 fases + paths/jobs  
3. **Etapa 3** — Frontend Next 1:1 + `tsc`  
4. **Etapa 4** — testes jobs/isolamento + check + fechar ciclo  

---

## Gaps conscientes (todos os módulos)

- UI dedicada Cartão / DACC / Boleto  
- Extensão Chrome  
- Secrets Z-API multi-tenant  
- NIO Terceiros = Matriz-only  
- Não inventar kanban onde o legado é lista/abas/modais  
- Governança Comissionamento: aba legado “Bônus e Descontos” ainda simplificada como “Lançamentos”  
- WhatsApp config + inbox rico pendentes  

Atualizar este arquivo a cada módulo fechado.
