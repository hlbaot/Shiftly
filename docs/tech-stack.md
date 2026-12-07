# Shiftly — Technology Stack Specification

## 1. Stack Overview

Shiftly uses a unified **TypeScript** stack across frontend and backend inside a **pnpm workspace monorepo**, hosted on **Vercel** (frontend and serverless backend) backed by **Supabase PostgreSQL**. The choices optimize for developer velocity, end-to-end type safety, clean UI ergonomics for mobile restaurant staff, and low operational overhead for a single-restaurant deployment.

---

## 2. Frontend Stack (`apps/web`)

| Technology               | Role in Shiftly                    | Key Usage Notes                                                                                                                                                                                                    |
| :----------------------- | :--------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Next.js (App Router)** | Web application framework          | Route groups separate auth (`/login`, `/change-password`), BO workspace (`/owner/...`), and the 3-tab Employee workspace (`/work`, `/salary`, `/profile`). Middleware / layout guards enforce auth & role routing. |
| **React**                | UI rendering library               | Interactive calendar, forms, dashboards, and responsive mobile navigation.                                                                                                                                         |
| **TypeScript**           | Static typing                      | Strict mode enabled; shares domain enums and API contract types from `packages/shared`.                                                                                                                            |
| **Tailwind CSS**         | Utility-first styling              | Rapid responsive design for both desktop (BO views) and mobile viewports (Employee views).                                                                                                                         |
| **shadcn/ui**            | Accessible UI component primitives | Built on Radix primitives for dialogs, tables, badges, selects, date pickers, drawers, and dropdowns—owned directly in repo for easy customization.                                                                |
| **Lucide React**         | Iconography                        | Consistent icons across BO sidebar, Employee 3-item nav (`Work`, `Salary`, `Profile`), status badges, and actions.                                                                                                 |
| **FullCalendar**         | Interactive calendar UI            | Powers **Employee Work** (Monthly view) and **BO Work Calendar** (Monthly & Weekly views). Configured with `timeZone="Asia/Seoul"` / KST business dates (`workDate`) and locale switching (`en` / `ko`).           |
| **Recharts**             | Data visualization                 | Powers **BO Dashboard** monthly payroll and working-hour trend charts.                                                                                                                                             |
| **TanStack Query**       | Server state management & caching  | Manages API fetching, cache invalidation (e.g., invalidating work logs, calendar, dashboard, and payroll queries after mutations), and optimistic/loading states.                                                  |
| **Axios**                | HTTP client                        | Configured with base URL, request interceptors (auth headers/credentials), and response interceptors for automatic single-flight JWT refresh on `401 Unauthorized` before retrying failed requests.                |
| **React Hook Form**      | Form state & submission handling   | Performant controlled/uncontrolled forms for login, employee creation, wage updates, and work-log entry with live duration/earnings previews.                                                                      |
| **Zod**                  | Client-side schema validation      | Integrated with React Hook Form via `@hookform/resolvers/zod` for immediate localized feedback (e.g., break < shift duration, valid `HH:mm` times, password confirmation).                                         |
| **next-intl**            | Internationalization (`en` / `ko`) | Translates UI copy, validation errors, status labels, and `KRW` currency / KST date formatting across English and Korean.                                                                                          |
| **date-fns**             | Date & time utilities              | Lightweight helpers (`@date-fns/tz` or explicit KST offset utilities) for calendar month/year manipulation, formatting `YYYY-MM-DD` / `HH:mm`, and duration display (`Xh Ym`).                                     |
| **Sonner**               | Toast notifications                | Non-blocking success, warning, and API error feedback across mutations (log saved, approved, payroll finalized).                                                                                                   |

---

## 3. Backend Stack (`apps/api`)

| Technology                      | Role in Shiftly                      | Key Usage Notes                                                                                                                                                                               |
| :------------------------------ | :----------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **NestJS**                      | Backend application framework        | Provides structured **Modular Monolith** DI architecture (`AuthModule`, `EmployeesModule`, `WorkLogsModule`, `PayrollModule`, `DashboardModule`, `SettingsModule`).                           |
| **TypeScript**                  | Static typing                        | Strict mode enabled; aligns DTOs and domain enums with frontend contracts.                                                                                                                    |
| **REST API**                    | Client-server communication protocol | Versioned JSON REST endpoints (`/api/v1/...`) with consistent HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`) and structured error codes for localized frontend handling. |
| **Prisma ORM**                  | Database access & migrations         | Type-safe PostgreSQL queries, schema migrations (`prisma migrate`), and `$transaction` support for atomic payroll finalization and audit logging.                                             |
| **PostgreSQL**                  | Primary relational database          | Enforces referential integrity, unique period/item constraints, `DATE` for `workDate`, `TIMESTAMPTZ` for instants, `INTEGER` for minutes/KRW, and `JSONB` for audit snapshots.                |
| **JWT Access & Refresh Tokens** | Stateless + revocable authentication | Short-lived Access Token + DB-backed hashed Refresh Token with rotation, supporting immediate revocation on logout, password reset, or account deactivation.                                  |
| **RBAC (Guards & Decorators)**  | Authorization enforcement            | Custom `@Roles('BUSINESS_OWNER' \| 'EMPLOYEE')`, `JwtAuthGuard`, `PasswordChangeGuard`, and `RolesGuard` enforce strict route and ownership access.                                           |
| **class-validator**             | DTO & request payload validation     | Global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`) rejects malformed inputs at the API boundary.                                                    |
| **Swagger (`@nestjs/swagger`)** | Interactive API documentation        | Auto-generates OpenAPI spec and Swagger UI (`/docs`) from NestJS controllers and DTO decorators for streamlined frontend integration and QA.                                                  |

---

## 4. Infrastructure & DevOps Stack

| Component               | Technology                     | Purpose & Configuration                                                                                                                                                                               |
| :---------------------- | :----------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Repository Strategy** | Monorepo + **pnpm Workspaces** | Single repository housing `apps/web`, `apps/api`, and `packages/shared` for atomic cross-stack PRs and unified dependency management.                                                                 |
| **Backend Style**       | **Modular Monolith**           | Clear domain module boundaries inside one deployable NestJS service—avoids distributed-system complexity inappropriate for a single restaurant.                                                       |
| **Version Control**     | **Git & GitHub**               | Feature branches, PR reviews, CI checks (lint, typecheck, unit/integration tests, Prisma schema check).                                                                                               |
| **Database Hosting**    | **Supabase PostgreSQL**        | Managed PostgreSQL with automated backups, PgBouncer transaction pooling (`DATABASE_URL` port `6543`) for serverless runtime, and direct connection (`DIRECT_URL` port `5432`) for Prisma migrations. |
| **Frontend Hosting**    | **Vercel**                     | Zero-config Next.js App Router hosting with preview deployments per PR and HTTPS edge delivery.                                                                                                       |
| **Backend Hosting**     | **Vercel**                     | NestJS deployed as a Vercel Serverless Function entrypoint (`api/index.ts`), caching the initialized Nest app instance across warm invocations.                                                       |

---

## 5. Key Technical Integration Notes

1. **Vercel Serverless + Supabase Connection Pooling:**
   - Because Vercel backend functions scale ephemerally, Prisma must connect via Supabase's **PgBouncer Transaction Pooler** (`?pgbouncer=true&connection_limit=1` or appropriate pool setting) to prevent `too many connections` errors, while `DIRECT_URL` is reserved for `prisma migrate`.
2. **FullCalendar & `Asia/Seoul` Alignment:**
   - FullCalendar must never reinterpret `workDate` (`YYYY-MM-DD`) in the user's browser local timezone (e.g., if the owner checks Shiftly while traveling outside Korea). Calendar events are anchored to explicit KST dates/times (`Asia/Seoul`) returned by the API.
   - Overnight shifts (e.g. `22:00–03:00`) are displayed clearly with start/end times and attributed to their start `workDate` badge so daily totals match monthly payroll totals.
3. **Money & Duration Serialization:**
   - All durations cross the API boundary as integer `workingMinutes` (`number`), and all KRW amounts (`hourlyWage`, `hourlyWageSnapshot`, `estimatedBaseWage`, `baseWageAmount`) cross as integer `KRW` (`number`), eliminating floating-point rounding discrepancies between NestJS and React.
4. **Bilingual Error Messaging (`en` / `ko`):**
   - Backend returns stable machine-readable error codes (e.g., `WORK_LOG_OVERLAP`, `PAYROLL_PERIOD_LOCKED`, `PASSWORD_CHANGE_REQUIRED`, `ACCOUNT_DEACTIVATED`), which `next-intl` maps to clean English or Korean messages in the UI.
