# Shiftly

Internal work-hour tracking and payroll management web application for a single restaurant in South Korea.

## Repository Structure

```text
shiftly/
├── apps/
│   ├── web/            # Next.js App Router frontend (port 3000)
│   └── api/            # NestJS Modular Monolith backend + Prisma ORM (port 3001)
├── packages/
│   └── shared/         # Shared TypeScript enums, constants, and DTO types
├── docs/               # Requirements, business rules, architecture, flows, tech stack
├── .github/workflows/  # CI verification workflow
├── package.json
└── pnpm-workspace.yaml
```

## Documentation

- [Software Requirements](docs/requirements.md)
- [Business Rules & Domain Logic](docs/business-rules.md)
- [System Architecture](docs/architecture.md)
- [User Flows & State Machines](docs/user-flows.md)
- [Technology Stack](docs/tech-stack.md)

## Prerequisites

- **Node.js** `>= 20.0.0`
- **pnpm** `>= 10.0.0`
- **Supabase PostgreSQL** (for runtime database & Prisma migrations)

## Environment Setup

Copy the example environment templates before running with a live database (never commit `.env` files):

```bash
cp apps/web/.env.example apps/web/.env.local
cp apps/api/.env.example apps/api/.env
```

- `apps/web/.env.local` sets `NEXT_PUBLIC_API_URL=/api/v1` and the NestJS destination `API_ORIGIN=http://localhost:3001`.
- `apps/api/.env` holds backend secrets (`DATABASE_URL`, `DIRECT_URL`, `JWT_ACCESS_SECRET`, seed credentials). Set a stable, random `JWT_ACCESS_SECRET` in production to sign the access tokens issued by the API. If it is blank in development, NestJS uses a random key for the lifetime of the process. The API generates random refresh tokens per session and stores their hashes in PostgreSQL.

Next.js forwards `/api/v1/*` to NestJS. With this setup, the browser uses the frontend origin for API requests and session cookies. Use `FRONTEND_ORIGINS=http://localhost:3000` and `COOKIE_SECURE=false` for local HTTP. Use the same hostname throughout a local session.

For an HTTPS deployment, set `API_ORIGIN` to the deployed NestJS origin when building Next.js. In NestJS, set `FRONTEND_ORIGINS` to the exact frontend HTTPS origin, `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=lax`. If the browser connects directly to a separate API origin via an absolute `NEXT_PUBLIC_API_URL`, use `COOKIE_SAME_SITE=none` for cross-site cookies. That setup depends on the browser allowing cross-site cookies.

## Install & Generate Prisma Client

```bash
pnpm install
pnpm --filter @shiftly/api prisma:generate
```

## Root Commands

| Command             | Description                                                                                    |
| :------------------ | :--------------------------------------------------------------------------------------------- |
| `pnpm dev`          | Build `@shiftly/shared` and start both `web` (port `3000`) and `api` (port `3001`) in parallel |
| `pnpm dev:web`      | Build `@shiftly/shared` and start only the Next.js frontend on port `3000`                     |
| `pnpm dev:api`      | Build `@shiftly/shared` and start only the NestJS backend on port `3001`                       |
| `pnpm build`        | Build `@shiftly/shared`, `@shiftly/api`, and `@shiftly/web`                                    |
| `pnpm lint`         | Run ESLint across all workspace packages and apps                                              |
| `pnpm typecheck`    | Run TypeScript type checking (`tsc --noEmit`) across all workspaces                            |
| `pnpm test`         | Run tests across `@shiftly/shared`, `@shiftly/api`, and `@shiftly/web`                         |
| `pnpm format`       | Format workspace files with Prettier                                                           |
| `pnpm format:check` | Check Prettier formatting without modifying files                                              |

## Database Commands (`@shiftly/api`)

| Command                                      | Description                                                   |
| :------------------------------------------- | :------------------------------------------------------------ |
| `pnpm --filter @shiftly/api prisma:generate` | Generate Prisma Client from `apps/api/prisma/schema.prisma`   |
| `pnpm --filter @shiftly/api prisma:migrate`  | Create/apply development migrations using `DIRECT_URL`        |
| `pnpm --filter @shiftly/api prisma:deploy`   | Apply pending migrations in production                        |
| `pnpm --filter @shiftly/api prisma:seed`     | Seed initial restaurant settings and `BUSINESS_OWNER` account |
| `pnpm --filter @shiftly/api test:e2e`        | Run NestJS end-to-end health check test                       |

### Initialize an empty database

Set `DATABASE_URL` and `DIRECT_URL` in `apps/api/.env` for the target database. Apply the checked-in migrations, then seed the owner account and restaurant settings with the configured seed values.

```bash
pnpm --filter @shiftly/api prisma:deploy
pnpm --filter @shiftly/api prisma:seed
```

### Adopt migrations in a database with existing Shiftly tables

If the database was initialized before Prisma Migrate, first compare its schema against the checked-in Prisma schema.

```bash
pnpm --filter @shiftly/api exec prisma migrate diff \
  --from-schema-datasource prisma/schema.prisma \
  --to-schema-datamodel prisma/schema.prisma \
  --exit-code
```

If the diff is empty and the database has no existing Prisma migration history, record `0_init` as applied, then use the deployment command for subsequent migrations. Review and reconcile any schema differences before marking the baseline. See the [Prisma v6 baselining guide](https://www.prisma.io/docs/orm/v6/prisma-migrate/getting-started#adding-prisma-migrate-to-an-existing-project).

```bash
pnpm --filter @shiftly/api exec prisma migrate resolve --applied 0_init
pnpm --filter @shiftly/api prisma:deploy
```

## Local Endpoints

- **Frontend:** `http://localhost:3000` (`http://localhost:3000/en/login`, `http://localhost:3000/ko/login`)
- **Backend REST API:** `http://localhost:3001/api/v1` (`GET /api/v1/health`)
- **Swagger UI:** `http://localhost:3001/docs`
