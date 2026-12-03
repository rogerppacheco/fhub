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
| Auditoria → Comissão (B*) | docs B* / VENDAS / ESTEIRA / FUNIL / COMISSAO | Gaps: Cartão/DACC/Boleto, Chrome, Z-API |
| Qualidade → TTS (C*) | QUALIDADE, BOAS_VINDAS, ANTECIPAR, PERFORMANCE, CONTROLE_TTS | C3–C5: `04d1d9f`…`3feb40e` |
| **Governança (D1)** | `GOVERNANCA_ETAPA1…4.md` | PAP/motivos/feriados/isenção; gaps WPP/IA/campanhas Matriz |

---

## Em andamento / próximo

| Ordem | Módulo | Doc base | Próximo ato |
|---|---|---|---|
| **agora** | **Importações (D2)** | `ONDA_D.md` | Etapa 1 mapa factual |
| depois | D3 Presença → D4 CDOI → D5 Apoia/IA/Informa | ONDA_D | após D2 |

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
- Models Matriz: WhatsAppIa / RegraAutomacao / Campanha / DiaFiscal  
- Não inventar kanban onde o legado é lista/abas/modais  

Atualizar este arquivo a cada módulo fechado.
