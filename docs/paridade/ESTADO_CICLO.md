# Estado do ciclo de paridade 1:1 (fhub ← site-record)

**Atualizado em:** 2026-12-02  
**Regra de trabalho:** só `fhub` (WRITE). `site-record` = READ-ONLY.  
**Gate:** desligado pelo usuário — executar Etapas 1→4 de cada módulo sem pausar para OK.  
**Anti-alucinação:** inventário sempre a partir de arquivos reais (templates/models/urls/tests); docs `*_ETAPA*.md` são a fonte de verdade do que foi feito.  
**Contexto persistente do agente:** store `paridade-fhub-contexto.md`.

---

## Concluídos (ciclo 1:1 mapa → backend → frontend → workers)

| Módulo | Commits / docs | Notas |
|---|---|---|
| Auditoria (B2) | `B2_AUDITORIA_ETAPA1…4.md` | Gaps conscientes: Cartão/DACC/Boleto, Chrome, Z-API |
| Vendas | `VENDAS_ETAPA1…4.md` | Idem gaps |
| Esteira (B1) | `ESTEIRA_ETAPA1…4.md` (`a7067d0` E4) | Lista operacional, não kanban |
| Funil (B3) | `FUNIL_ETAPA1…4.md` (`d50baa7` E2–4) | Bio/Assertiva tenant 0284–0286 |
| **Comissão (B4)** | `COMISSAO_ETAPA1…4.md` | Extrato+Fechar/Reabrir+detalhe; paths fechar/reabrir migrados; job tests |

---

## Em andamento / próximo

| Ordem | Módulo | Doc base | Próximo ato |
|---|---|---|---|
| **agora** | **Onda C** | `C1_QUALIDADE.md` … `C5_CONTROLE_TTS.md` | Etapa 1 do próximo módulo C |
| depois | Onda D | `ONDA_D.md` | Governança, Importações, etc. |

---

## Padrão de etapas (obrigatório)

1. **Etapa 1** — engenharia reversa: models/UC, UI inventário template legado, APIs, jobs, gaps fhub. Doc `*_ETAPA*.md`. Sem código de app.  
2. **Etapa 2** — TenantAware + migrações 3 fases + `MIGRATED_PATHS` + auditar jobs Matriz-only.  
3. **Etapa 3** — Frontend Next `/t/[slug]/…` 1:1 inventário §2; `npx tsc --noEmit`.  
4. **Etapa 4** — testes jobs/isolamento + `manage.py check` + doc fechar ciclo.

---

## Gaps conscientes (todos os módulos)

- UI dedicada Cartão / DACC / Boleto  
- Extensão Chrome  
- Secrets Z-API multi-tenant  
- Não inventar kanban onde o legado é lista/abas/modais  

---

## Último estado conhecido (ao gravar este arquivo)

- Comissão E1–E4 fechadas neste ciclo (docs + MIGRATED fechar/reabrir + UI Extrato/Fechamento/Histórico Ver + `test_comissao_jobs_isolamento.py`)
- Funil: `d50baa7` / `6f70fd7`
- Esteira E4: `a7067d0`

Atualizar este arquivo a cada módulo fechado.
