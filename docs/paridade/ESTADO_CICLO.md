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
| Auditoria (B2) | `B2_AUDITORIA_ETAPA1…4.md` | Gaps conscientes: Cartão/DACC/Boleto, Chrome, Z-API |
| Vendas | `VENDAS_ETAPA1…4.md` | Idem |
| Esteira (B1) | `ESTEIRA_ETAPA1…4.md` (`a7067d0`) | Lista operacional |
| Funil (B3) | `FUNIL_ETAPA1…4.md` (`d50baa7`) | Bio/Assertiva 0284–0286 |
| Comissão (B4) | `COMISSAO_ETAPA1…4.md` (`3d8978c`) | Extrato/Fechar/Reabrir |
| Qualidade (C1) | `QUALIDADE_ETAPA1…4.md` (`1b4cb17`) | HistoricoBusca/LogFPD 0287–0289; Match Nio; UI tratamento |
| Boas-vindas (C2) | `BOAS_VINDAS_ETAPA1…4.md` | Fila já tenant; UI agendar/enviar/status; job tests |
| Antecipar (C3) | `ANTECIPAR_ETAPA1…4.md` (`04d1d9f`) | Config PATCH; tipos; resposta GC; job relatório GC |
| Performance (C4) | `PERFORMANCE_ETAPA1…4.md` (`3a41113`) | Tabelas/filtros/robô/WPP/atuação; job envio |
| **Controle TTS (C5)** | `CONTROLE_TTS_ETAPA1…4.md` | Banner, toggle, grid mês; sem job (N/A) |

---

## Em andamento / próximo

| Ordem | Módulo | Doc base | Próximo ato |
|---|---|---|---|
| **agora** | **Onda D** | `ONDA_D.md` | Governança, Importações (Etapa 1) |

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
- Não inventar kanban onde o legado é lista/abas/modais  

Atualizar este arquivo a cada módulo fechado.
