# Qualidade — Relatório Etapa 4 (Workers / validação)

**Fonte (READ-ONLY):** `C:\Projeto_Sysr\site-record`  
**Destino:** `C:\Projeto_Sysr\fhub`  
**Documento gerado em:** 2026-12-02  
**Escopo:** regressão jobs Match Nio multi-tenant + testes isolamento.

---

## 1. Jobs

| Job | Isolamento |
|---|---|
| `buscar_faturas_diario` | loop tenant + `processar_lote_match_noturno` |
| `finalizar_match_nio_noturno` | loop tenant |
| Lock cache | por `empresa_id` |

---

## 2. Testes

- `crm_app/tests/test_qualidade_jobs_isolamento.py`
- `tenants.tests.IsolamentoQualidadeTests`
- `manage.py check` / `tsc --noEmit`

---

## 3. Gaps conscientes

- UI completa faturas/Nio/PDF do legado Qualidade (parcial E3)
- `validacao-fpd` / `importar_fpd` → hub Importações (Onda D)
- Cartão/DACC/Boleto, Chrome, Z-API

---

**FIM ETAPA 4 — Qualidade 1:1 (mapa → backend → frontend → workers) concluída neste ciclo.**
