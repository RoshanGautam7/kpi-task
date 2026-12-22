# WorkFlow CRM

Multi-tenant project, task, personal to-do and performance management. *Working name, configurable.*

**Current state:** accounts and sessions work locally (Phase 3, partly complete). There are no workspace, project or task features yet. See [implementation status](docs/IMPLEMENTATION_STATUS.md).

## Requirements

- Node.js 24.15 or later
- Docker with Compose (for PostgreSQL)

## Quick start

See [DEVELOPMENT](docs/DEVELOPMENT.md) for the first-time setup of the two `.env` files, then:

```sh
npm run setup          # install backend and frontend dependencies
npm run db:up          # start PostgreSQL on 127.0.0.1:5433
npm run db:setup       # database roles and migrations
npm run user -- create # the first account; members add the rest in the app
npm run dev:backend    # API on http://127.0.0.1:4000
npm run dev:frontend   # app on http://localhost:5173 (second terminal)
```

## Documentation

| Document | Contents |
|---|---|
| [DEVELOPMENT](docs/DEVELOPMENT.md) | Setup, commands, troubleshooting |
| [MASTER_SPECIFICATION](docs/MASTER_SPECIFICATION.md) | Requirements |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | System design and API map |
| [DESIGN](docs/DESIGN.md) | Visual direction, tokens and layout |
| [DATABASE](docs/DATABASE.md) | Schema and isolation design |
| [DATABASE_SECURITY](docs/DATABASE_SECURITY.md) | Roles, RLS, triggers, constraints, verification |
| [BUSINESS_RULES](docs/BUSINESS_RULES.md) | Behaviour rules |
| [SECURITY](docs/SECURITY.md) | Security and permissions |
| [AUTHENTICATION](docs/AUTHENTICATION.md) | Accounts, sessions and email as built |
| [IMPLEMENTATION_ROADMAP](docs/IMPLEMENTATION_ROADMAP.md) | Phases and status |
