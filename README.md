# Fhub

Plataforma SaaS multiempresa (multi-tenant) de gestão comercial.

## Estrutura

```
fhub/
├── backend/    Django + Django REST Framework + Celery (PostgreSQL, Redis)
├── frontend/   Next.js (App Router, TypeScript, Tailwind CSS)
└── docs/
    ├── infra-railway.md   Provisionamento e deploy via Railway CLI
    └── legado/            Documentação herdada do sistema de origem
```

## Backend (`backend/`)

- Projeto Django: `gestao_equipes` (settings, urls, health checks).
- Apps: `usuarios`, `core`, `presenca`, `relatorios`, `osab`, `crm_app`.
- Celery: `core_config`.
- Configuração por variáveis de ambiente: copie `.env.example` para `.env`.
  Sem `DATABASE_URL`, o Django usa SQLite local.

```powershell
cd backend
python manage.py migrate
python manage.py runserver
```

## Frontend (`frontend/`)

```powershell
cd frontend
npm install
npm run dev
```

## Infraestrutura

O Fhub roda em um projeto Railway próprio, com banco e Redis exclusivos.
O passo a passo está em [`docs/infra-railway.md`](docs/infra-railway.md).
