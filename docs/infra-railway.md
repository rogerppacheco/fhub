# Infraestrutura do Fhub no Railway (somente via CLI)

Toda a infraestrutura do Fhub vive em um projeto Railway próprio, chamado `fhub`,
com PostgreSQL e Redis exclusivos. Nada é compartilhado com outros projetos da conta.

Comandos em PowerShell, executados com o Railway CLI 5.30.1 em 02/12/2026.

| Recurso           | Valor                                           |
| ----------------- | ----------------------------------------------- |
| Projeto Railway   | `fhub` (`4e5c2362-71dd-4498-8095-2e061b6a4df6`) |
| Ambiente          | `production` (região US West)                   |
| API               | https://fhub-api-production.up.railway.app      |
| Frontend          | https://fhub-web-production.up.railway.app      |

## Serviços

| Serviço       | Origem      | Papel                                   | Variável de papel     |
| ------------- | ----------- | --------------------------------------- | --------------------- |
| `Postgres`    | Railway     | Banco exclusivo do Fhub                 | —                     |
| `Redis`       | Railway     | Broker e result backend do Celery       | —                     |
| `fhub-api`    | `backend/`  | Django + DRF (Gunicorn)                 | `FHUB_PROCESS=web`    |
| `fhub-worker` | `backend/`  | Worker Celery (onboarding, e-mails)     | `FHUB_PROCESS=worker` |
| `fhub-web`    | `frontend/` | Next.js                                 | —                     |

Os serviços do backend usam a mesma imagem (`backend/Dockerfile`) e o mesmo
`backend/railway.toml` (o `fhub-api` usa a variante `backend/railway.api.toml`,
ver seção 5). O papel de cada um é escolhido por `FHUB_PROCESS`
(`web`, `worker`, `beat`, `scheduler`, `pap`, `webhook` — ver `backend/scripts/entrypoint.sh`).

## 1. Criar o projeto isolado

> **Atenção.** `C:\Projeto_Sysr` está ligado ao projeto de produção `banco-de-dados`,
> e o Railway CLI herda o vínculo da pasta pai. Antes do `railway init`, qualquer
> `railway add` ou `railway up` executado dentro de `fhub` atingiria esse projeto.
> Não pule a trava abaixo.

```powershell
cd C:\Projeto_Sysr\fhub
railway login                      # só se `railway whoami` não mostrar sua conta
railway init --name fhub --workspace "rogerppacheco's Projects"

# Trava de segurança: só continue se o diretório estiver ligado ao projeto fhub.
if ((railway status --json | ConvertFrom-Json).name -ne 'fhub') { throw 'PARE: este diretório não está ligado ao projeto fhub.' }
```

Para religar esta pasta ao projeto em outra máquina: `railway link --project fhub`.

## 2. Provisionar banco, Redis e serviços

```powershell
railway add --database postgres
railway add --database redis
railway add --service fhub-api
railway add --service fhub-worker
railway add --service fhub-web
railway status                     # confira: Postgres, Redis, fhub-api, fhub-worker, fhub-web
```

## 3. Domínios públicos

```powershell
railway domain --service fhub-api
railway domain --service fhub-web
```

Domínios customizados do Fhub (02/12/2026):

| Host | Serviço | CNAME |
| ---- | ------- | ----- |
| `fhub.app.br` (apex) | `fhub-web` | `4d0r54r5.up.railway.app` |
| `www.fhub.app.br` | `fhub-web` | `jk2krfzt.up.railway.app` |
| `api.fhub.app.br` | `fhub-api` | `zuqbdxq5.up.railway.app` |

Cada domínio também exige um TXT de verificação `_railway-verify` (ou
`_railway-verify.www` / `_railway-verify.api`) com o token que o
`railway domain status <host> --service ...` mostra. No apex, se o registrador
não aceitar CNAME em `@`, use o registro ALIAS/ANAME equivalente apontando para
o mesmo destino Railway.

## 4. Variáveis

Use aspas simples nas referências `${{...}}`: com aspas duplas o PowerShell tenta expandi-las.

```powershell
$secret = python -c "import secrets; print(secrets.token_urlsafe(64))"

railway variable set --service fhub-api --skip-deploys `
  "SECRET_KEY=$secret" `
  'DEBUG=False' `
  'FHUB_PROCESS=web' `
  'DATABASE_URL=${{Postgres.DATABASE_URL}}' `
  'REDIS_URL=${{Redis.REDIS_URL}}' `
  'SITE_URL=https://${{RAILWAY_PUBLIC_DOMAIN}}' `
  'FRONTEND_ORIGINS=https://${{fhub-web.RAILWAY_PUBLIC_DOMAIN}}'

railway variable set --service fhub-worker --skip-deploys `
  'SECRET_KEY=${{fhub-api.SECRET_KEY}}' `
  'DEBUG=False' `
  'FHUB_PROCESS=worker' `
  'DATABASE_URL=${{Postgres.DATABASE_URL}}' `
  'REDIS_URL=${{Redis.REDIS_URL}}'

railway variable set --service fhub-web --skip-deploys `
  'NEXT_PUBLIC_API_URL=https://${{fhub-api.RAILWAY_PUBLIC_DOMAIN}}'
```

As demais variáveis (e-mail, R2, WhatsApp etc.) estão descritas em `backend/.env.example`.

### Como o `fhub-web` fala com a API

O navegador nunca chama o `fhub-api`: quem chama é o servidor do Next.js, que guarda
os tokens de acesso em cookies `httpOnly` no domínio do frontend. Por isso:

- `NEXT_PUBLIC_API_URL` é lida no **build** do `fhub-web`. Se o endereço da API mudar,
  é preciso publicar o `fhub-web` de novo.
- `FHUB_API_URL` (opcional) tem prioridade sobre ela e serve para apontar o servidor do
  Next.js para outro endereço da API sem mexer na variável pública.
- A renovação do token é coordenada em memória, por processo. O `fhub-web` deve rodar
  com **uma única instância**; com mais de uma, duas instâncias podem tentar renovar o
  mesmo token ao mesmo tempo e derrubar a sessão do usuário.
- Telas novas que dependam de rotas novas da API exigem publicar o `fhub-api` antes do
  `fhub-web`.

## 5. Healthcheck da API

O healthcheck HTTP (`/health/`, timeout de 600 s) está declarado só para o `fhub-api`,
em `backend/railway.api.toml`; os workers não expõem porta e por isso o
`backend/railway.toml` compartilhado não tem healthcheck. O deploy do `fhub-api`
envia o `railway.api.toml` no lugar do `railway.toml` (ver seção 6).

> **Estado em 02/12/2026: o healthcheck está declarado, mas não é aplicado.**
>
> - `railway environment edit --service-config fhub-api deploy.healthcheckPath ...`
>   (CLI 5.30.1) responde `No changes to apply` e não grava nada — testado com
>   `deploy.healthcheckPath`, `deploy.healthcheckTimeout` e `configFile`, por nome
>   e por ID do serviço.
> - O arquivo é lido pelo Railway (`deploy.healthcheckPath` aparece em
>   `meta.propertyFileMapping` do deployment), mas um deploy de teste com um
>   caminho que devolve 404 terminou em `SUCCESS`. Os deployments rodam no runtime
>   `vm` com `meta.vmHealthcheck = false`.
>
> Consequência: a cada deploy do `fhub-api` o tráfego é virado para o container novo
> assim que ele inicia, antes de `migrate`/`collectstatic` terminarem, e a API pode
> responder erro por cerca de um minuto. Para conferir se a verificação passou a valer:
>
> ```powershell
> (railway deployment list --service fhub-api --json | ConvertFrom-Json)[0].meta |
>   Select-Object deployRuntime, vmHealthcheck, healthcheckType
> ```

## 6. Deploy

### Auto-deploy GitHub → production (padrão)

Desde 02/12/2026 os serviços `fhub-*` (exceto Postgres/Redis) estão ligados ao
repositório público [`rogerppacheco/fhub`](https://github.com/rogerppacheco/fhub),
branch `main`. Push em `main` dispara build/deploy no Railway.

| Serviço | Root directory | Config file | Watch paths |
| ------- | -------------- | ----------- | ----------- |
| `fhub-web` | `/frontend` | `/frontend/railway.toml` | `/frontend/**` |
| `fhub-api` | `/backend` | `/backend/railway.api.toml` | `/backend/**` |
| `fhub-worker` / `beat` / `scheduler` / `pap` / `webhook` | `/backend` | `/backend/railway.toml` | `/backend/**` |

Conferir / religar (CLI):

```powershell
cd C:\Projeto_Sysr\fhub
railway service list --json   # source.repo deve ser rogerppacheco/fhub
railway service source connect --repo rogerppacheco/fhub --branch main --service fhub-web
railway redeploy --service fhub-web --from-source --yes   # força último commit da branch
```

Requisito: a conta Railway precisa ter o GitHub App com acesso a `rogerppacheco/fhub`
(owner/contributor). Sem isso o auto-deploy fica desabilitado.

### Deploy manual via CLI (fallback)

Use `scripts/deploy.ps1` se precisar publicar sem passar pelo GitHub (hotfix local).
Ele recusa o deploy se a pasta não estiver ligada ao projeto `fhub` (nome e ID):

```powershell
cd C:\Projeto_Sysr\fhub
.\scripts\deploy.ps1 -Servico fhub-api    -Mensagem "descrição do deploy"
.\scripts\deploy.ps1 -Servico fhub-worker
.\scripts\deploy.ps1 -Servico fhub-web
```

Na primeira subida, publique o `fhub-api` antes do `fhub-worker`: é ele que aplica as
migrations no banco.

O que o script executa, para referência:

```powershell
railway up backend  --path-as-root --service fhub-api    --environment production --detach   # com railway.api.toml
railway up backend  --path-as-root --service fhub-worker --environment production --detach
railway up frontend --path-as-root --service fhub-web    --environment production --detach
```

Acompanhamento:

```powershell
railway service list
railway deployment list --service fhub-api --json
railway logs --service fhub-api --lines 100
railway logs --service fhub-api --build --lines 100
```

## 7. Cadastros padrão da Empresa Matriz

Toda empresa nova nasce com cópia dos status, formas de pagamento e motivos de pendência
da Matriz. A lista mínima que as automações procuram pelo nome fica em
`backend/crm_app/services/catalogos_padrao.py` e é gravada por um comando que só cria o
que falta — não altera nem apaga o que já existe:

```powershell
# Simula (não grava) e, conferida a saída, grava.
railway ssh --service fhub-api --environment production -- python /app/manage.py semear_catalogos_matriz
railway ssh --service fhub-api --environment production -- python /app/manage.py semear_catalogos_matriz --aplicar
```

O que for cadastrado na Matriz depois disso vale só para as empresas criadas a partir de
então; as que já existem não são atualizadas.

## Serviços legados opcionais (beat / scheduler / pap / webhook)

Agendador, Celery beat, automação PAP e webhook de WhatsApp vieram do sistema de origem
e **não** estão provisionados por padrão no projeto `fhub` (só `fhub-api`, `fhub-worker`,
`fhub-web`). O papel é escolhido por `FHUB_PROCESS` no mesmo Dockerfile do backend
(`web` | `worker` | `beat` | `scheduler` | `pap` | `webhook` — ver `backend/scripts/entrypoint.sh`).

Bloqueio atual: esses serviços precisam ser criados na conta Railway com as variáveis
abaixo (e secrets externos quando o módulo exigir). Sem eles, jobs agendados (Performance,
OSAB BI, fallback Sonax, disparos PAP, webhook WA) não rodam em produção multi-tenant —
o código já percorre empresas com `tenant_context` / `empresas_ativas_para_job`.

### Pré-requisitos comuns (todos os serviços)

```powershell
cd C:\Projeto_Sysr\fhub
if ((railway status --json | ConvertFrom-Json).name -ne 'fhub') { throw 'PARE: diretório não ligado ao projeto fhub.' }
```

Variáveis base (iguais ao worker), mais o papel:

| Variável | Valor |
| -------- | ----- |
| `SECRET_KEY` | `${{fhub-api.SECRET_KEY}}` |
| `DEBUG` | `False` |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `REDIS_URL` | `${{Redis.REDIS_URL}}` |
| `FHUB_PROCESS` | `beat` / `scheduler` / `pap` / `webhook` |

Secrets adicionais (já usados pela API; copie as mesmas do `fhub-api` quando o módulo precisar):
`WHATSAPP_*` / `ZAPI_*` / `EVOLUTION_*`, R2 (`CLOUDFLARE_R2_*`), `GEMINI_API_KEY` / `GROQ_API_KEY`,
credenciais Sonax/VTOP se aplicável. Contas PAP por empresa ficam no banco (`CredencialRoboPAP`).

### Celery beat

```powershell
railway add --service fhub-beat
railway variable set --service fhub-beat --skip-deploys `
  'FHUB_PROCESS=beat' 'SECRET_KEY=${{fhub-api.SECRET_KEY}}' 'DEBUG=False' `
  'DATABASE_URL=${{Postgres.DATABASE_URL}}' 'REDIS_URL=${{Redis.REDIS_URL}}'
.\scripts\deploy.ps1 -Servico fhub-beat -Mensagem "provisiona celery beat"
```

### Scheduler (APScheduler legado)

```powershell
railway add --service fhub-scheduler
railway variable set --service fhub-scheduler --skip-deploys `
  'FHUB_PROCESS=scheduler' 'SECRET_KEY=${{fhub-api.SECRET_KEY}}' 'DEBUG=False' `
  'DATABASE_URL=${{Postgres.DATABASE_URL}}' 'REDIS_URL=${{Redis.REDIS_URL}}'
.\scripts\deploy.ps1 -Servico fhub-scheduler -Mensagem "provisiona scheduler"
```

### PAP (Playwright) — volume de sessões obrigatório

```powershell
railway add --service fhub-pap
railway variable set --service fhub-pap --skip-deploys `
  'FHUB_PROCESS=pap' 'SECRET_KEY=${{fhub-api.SECRET_KEY}}' 'DEBUG=False' `
  'DATABASE_URL=${{Postgres.DATABASE_URL}}' 'REDIS_URL=${{Redis.REDIS_URL}}' `
  'PAP_SESSIONS_DIR=/data/pap_sessions'
railway volume add --service fhub-pap --mount-path /data/pap_sessions
.\scripts\deploy.ps1 -Servico fhub-pap -Mensagem "provisiona worker PAP"
```

### Webhook WhatsApp

```powershell
railway add --service fhub-webhook
railway variable set --service fhub-webhook --skip-deploys `
  'FHUB_PROCESS=webhook' 'SECRET_KEY=${{fhub-api.SECRET_KEY}}' 'DEBUG=False' `
  'DATABASE_URL=${{Postgres.DATABASE_URL}}' 'REDIS_URL=${{Redis.REDIS_URL}}'
# Copiar também as vars do provedor WA do fhub-api (ZAPI/Evolution).
.\scripts\deploy.ps1 -Servico fhub-webhook -Mensagem "provisiona webhook WA"
```

Se `deploy.ps1` ainda não listar `fhub-beat`/`fhub-pap`/`fhub-webhook`/`fhub-scheduler`, use
`railway up backend --path-as-root --service <nome> --environment production --detach`
com a pasta ligada ao projeto `fhub`.
