# Governança — Relatório Etapa 1

**Fonte:** `site-record/core/templates/governanca.html`  
**Destino:** `fhub` · **2026-12-02** · só mapeamento.  
**Doc prévio:** `ONDA_D.md` D1.

---

## 1. Models / paths

| Domínio | Estado | GAP E2 |
|---|---|---|
| `CredencialRoboPAP` | TenantAware + MIGRATED | **já OK** |
| Usuários / Perfis / Grupos | Isolados na view (`ISOLATED_LEGACY`) | **já OK** (plataforma) |
| Motivos / Dias não úteis | TenantAware + `/api/presenca/` | **já OK** |
| Catálogos CRM + comissão | TenantAware + MIGRATED | **já OK** (páginas próprias) |
| `ConfigIsencaoBoletoVolume` | TenantAware; path **fora** MIGRATED | **incluir path** |
| `WhatsAppIaConfig`, `RegraAutomacao`, `PapBoEmUso`, `Campanha*`, `DiaFiscal` | **não** TenantAware | **gap consciente** Matriz / documentar |

Isolamento parcial OndaCD/Usuarios/PAP. **GAP:** `IsolamentoGovernancaTests`.

---

## 2. UI legado → Next

| Seção | Legado | Next | GAP E3 |
|---|---|---|---|
| Hub 11 seções | sidebar | stub PAP + atalhos | seções no hub |
| Robôs PAP | CRUD | lista RO | CRUD |
| Motivos / Feriados | na governança | só em presença parcial | listas + CRUD leve |
| Usuários / Cadastros / Comissão | embutidos | páginas separadas | atalhos OK; elevar MVP depois |
| Automação WPP / Logins PAP / IA / Relatórios | embutidos | ausente | gap consciente se model global |

---

## 3. Workers

Jobs PAP/OSAB já loop tenant (consomem contas).  
**GAP E4:** teste formal `importar_osab_bi_pap` / histórico PAP com credencial por empresa (ou documentar cobertura existente).

---

## 4. Plano 2→4

1. E2 path isenção + IsolamentoGovernancaTests; gaps conscientes models globais.  
2. E3 hub seções + PAP CRUD + motivos/feriados.  
3. E4 check + teste job PAP se faltar.

---

**FIM ETAPA 1.**
