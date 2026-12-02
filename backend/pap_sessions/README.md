# Sessões PAP (storage state Playwright)

Este diretório guarda os arquivos `pap_session_<MATRICULA>.json` com cookies e tokens
de sessão do portal PAP Nio / V.tal.

## Segurança

- **Nunca** commite arquivos `*.json` desta pasta — eles contêm JWT e cookies ativos.
- O `.gitignore` bloqueia `pap_sessions/*.json`.
- Se um token já foi exposto no Git, invalide a sessão no PAP (novo login) ou remova o arquivo localmente.

## Desenvolvimento local

Por padrão as sessões ficam em `pap_sessions/` na raiz do projeto (`PAP_SESSIONS_DIR` não definido).

## Produção (Railway — serviço PAP)

O serviço `fhub-pap` (imagem do backend com `FHUB_PROCESS=pap`) usa um volume montado em
`/data/pap_sessions`. Configuração única, via Railway CLI, a partir de `backend/`:

```powershell
railway volume add --service fhub-pap --mount-path /data/pap_sessions
railway variable set PAP_SESSIONS_DIR=/data/pap_sessions --service fhub-pap
```

As sessões sobrevivem a redeploys sem precisar relogar a cada deploy.
