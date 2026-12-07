# Shiftly — System Architecture

## 1. Architectural Principles

Shiftly is designed for **one restaurant** with a small-to-medium user base (1 owner + ~5–50 employees). The architecture prioritizes:

1. **Simplicity & Maintainability:** A single Modular Monolith backend (`apps/api`) and a single Next.js App Router frontend (`apps/web`) in a `pnpm` workspace monorepo. No microservices, message brokers, or multi-tenant abstractions.
2. **Strict Server-Side Authority:** All wage calculations, overlap checks, state transitions, RBAC enforcement, and payroll locks are validated and persisted by the NestJS backend. Frontend previews are purely UX aids.
3. **Immutable Financial History:** Wage snapshots on work logs and frozen `PayrollItem` snapshots on finalized payroll periods guarantee historical accuracy even when wages or employee status change.
4. **Timezone & Numeric Precision:** UTC timestamps in PostgreSQL paired with explicit `Asia/Seoul` business dates, integer minutes, and exact integer/decimal `KRW` math.

---

## 2. High-Level System Architecture

```mermaid
flowchart LR
    subgraph Client["User Devices (Mobile & Desktop Browsers)"]
        BO_UI["Business Owner UI (Next.js App Router)"]
        EMP_UI["Employee UI (Work / Salary / Profile)"]
    end

    subgraph Vercel_FE["Vercel Frontend"]
        NextJS["Next.js App Router + next-intl (en / ko)"]
    end

    subgraph Vercel_BE["Vercel Backend (Serverless NestJS)"]
        API["NestJS Modular Monolith REST API"]
        AuthGuard["JWT + RBAC + MustChangePassword Guards"]
        Swagger["Swagger / OpenAPI (/docs)"]
    end

    subgraph Supabase["Supabase Infrastructure"]
        Pooler["PgBouncer Transaction Pooler"]
        PG[("PostgreSQL Database")]
    end

    BO_UI --> NextJS
    EMP_UI --> NextJS
    NextJS -->|"HTTPS REST + HttpOnly session cookies"| API
    API --> AuthGuard
    AuthGuard --> API
    API -->|"Prisma ORM"| Pooler
    Pooler --> PG
```

---

## 3. Monorepo Workspace Structure

Using `pnpm` workspaces, the repository is organized cleanly without over-engineering:

```text
shiftly/
├── apps/
│   ├── web/                  # Next.js App Router frontend (deployed to Vercel)
│   │   ├── src/
│   │   │   ├── app/[locale]/ # App Router layouts and pages for auth, owner, and employee
│   │   │   ├── components/   # Shared UI and navigation shells
│   │   │   ├── features/     # Domain views and API services
│   │   │   ├── lib/          # Shared Axios client, KST helpers, and formatters
│   │   │   ├── i18n/         # next-intl configuration
│   │   │   └── proxy.ts      # Locale routing
│   │   └── messages/         # English and Korean catalogs
│   └── api/                  # NestJS Modular Monolith REST API (deployed to Vercel)
│       ├── prisma/
│       │   ├── migrations/   # Versioned PostgreSQL migrations
│       │   ├── schema.prisma # Prisma models for PostgreSQL
│       │   └── seed.ts       # Initial single-restaurant & BUSINESS_OWNER bootstrap
│       ├── src/
│       │   ├── common/       # Guards, decorators, filters, interceptors, KST/money utils
│       │   ├── config/       # Environment validation and shared HTTP setup
│       │   ├── database/     # PrismaModule & PrismaService
│       │   ├── modules/      # Health and domain modules with controllers, services, and DTOs
│       │   └── main.ts       # NestJS HTTP entry point
│       ├── api/index.ts      # Vercel function entry point
│       └── test/             # End-to-end tests
├── packages/
│   └── shared/               # Optional lightweight shared enums, constants & DTO types
├── docs/                     # Architecture, requirements, business rules, flows, stack
├── pnpm-workspace.yaml
└── package.json
```

> [!NOTE]
> Keeping `packages/shared` limited to pure TypeScript types, role/status enums, and calculation constants avoids tight runtime coupling between Next.js and NestJS build toolchains while keeping frontend previews and backend validation aligned.

---

## 4. Backend Modular Monolith Architecture (`apps/api`)

Inside NestJS, business logic is partitioned into cohesive domain modules communicating through explicit service interfaces (never reaching directly across another module's business invariants):

```mermaid
flowchart TD
    App["AppModule"]
    Prisma["PrismaModule (Global DB Access)"]
    Auth["AuthModule (Login, Refresh, Password, Guards)"]
    Employees["EmployeesModule (Accounts, Wages, Status, Resets)"]
    WorkLogs["WorkLogsModule (CRUD, Overlap, Review, History)"]
    Payroll["PayrollModule (Calc, Finalize/Lock, Mark Paid)"]
    Dashboard["DashboardModule (BO KPIs & Monthly Stats)"]
    Settings["SettingsModule (Restaurant Info, Owner Profile, Locale)"]

    App --> Prisma
    App --> Auth
    App --> Employees
    App --> WorkLogs
    App --> Payroll
    App --> Dashboard
    App --> Settings

    Auth --> Prisma
    Employees --> Prisma
    WorkLogs --> Prisma
    WorkLogs -->|"Check period lock"| Payroll
    Payroll -->|"Aggregate approved logs"| WorkLogs
    Dashboard --> WorkLogs
    Dashboard --> Employees
    Dashboard --> Payroll
    Settings --> Prisma
```

### Module Responsibilities

| Module                | Primary Responsibilities                                                                                                                                                                                                         | Key Endpoints (REST `/api/v1/...`)                                                                                                                                                                                                                     |
| :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`AuthModule`**      | Credential verification, JWT Access & Refresh token issuance/rotation, logout revocation, forced temp-password change, `JwtAuthGuard`, `RolesGuard`, `PasswordChangeGuard`                                                       | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/change-password`, `GET /auth/me`                                                                                                                                            |
| **`EmployeesModule`** | BO-only employee CRUD, temporary password assignment & password reset, account activation/deactivation, hourly wage updates                                                                                                      | `GET /employees`, `POST /employees`, `GET /employees/:id`, `PATCH /employees/:id`, `PATCH /employees/:id/wage`, `PATCH /employees/:id/status`, `POST /employees/:id/reset-password`                                                                    |
| **`WorkLogsModule`**  | Manual work-log creation, KST date/UTC interval derivation, cross-day overlap detection, duration & estimated base wage calculation, BO review (`approve`, `request-correction`, `correct`), audit history, calendar query feeds | `GET /work-logs`, `POST /work-logs`, `PATCH /work-logs/:id`, `DELETE /work-logs/:id`, `POST /work-logs/:id/approve`, `POST /work-logs/:id/request-correction`, `PATCH /work-logs/:id/correct`, `GET /work-logs/:id/history`, `GET /work-logs/calendar` |
| **`PayrollModule`**   | Monthly payroll computation (`YYYY-MM` KST), pre-finalization pending check, transactional period finalization & lock, mark as `PAID`, employee self-service salary summary & history                                            | `GET /payroll/periods`, `GET /payroll/periods/:yearMonth`, `POST /payroll/periods/:yearMonth/finalize`, `POST /payroll/periods/:yearMonth/pay`, `GET /payroll/my-salary`, `GET /payroll/my-salary/:yearMonth`                                          |
| **`DashboardModule`** | BO KPI aggregations (active employees, monthly hours, estimated payroll, pending review count, monthly trend series)                                                                                                             | `GET /dashboard/summary`, `GET /dashboard/monthly-stats`                                                                                                                                                                                               |
| **`SettingsModule`**  | Single-restaurant metadata, owner account info, user language preference (`en`/`ko`)                                                                                                                                             | `GET /settings/restaurant`, `PATCH /settings/restaurant`, `PATCH /settings/preferences`                                                                                                                                                                |

---

## 5. Conceptual Data Model (Entity-Relationship)

```mermaid
erDiagram
    RestaurantSetting ||--o{ User : "single restaurant"
    User ||--o{ RefreshToken : "owns sessions"
    User ||--o{ WorkLog : "records hours"
    User ||--o{ WageChangeLog : "has wage history"
    WorkLog ||--o{ WorkLogHistory : "tracks revisions"
    PayrollPeriod ||--o{ PayrollItem : "contains snapshots"
    User ||--o{ PayrollItem : "receives payroll"

    RestaurantSetting {
        int id PK
        string name
        string address
        string phone
        string timezone "Asia/Seoul"
        string currency "KRW"
        string defaultLocale "en | ko"
        datetime updatedAt
    }

    User {
        uuid id PK
        string email UK
        string fullName
        string phone
        string passwordHash
        enum role "BUSINESS_OWNER | EMPLOYEE"
        int hourlyWage "KRW integer (nullable for BO)"
        boolean isActive
        boolean mustChangePassword
        string locale "en | ko"
        datetime createdAt
        datetime updatedAt
    }

    RefreshToken {
        uuid id PK
        uuid userId FK
        string tokenHash
        datetime expiresAt
        datetime revokedAt
        datetime createdAt
    }

    WageChangeLog {
        uuid id PK
        uuid userId FK
        uuid changedById FK
        int previousWage
        int newWage
        datetime effectiveFrom
        datetime createdAt
    }

    WorkLog {
        uuid id PK
        uuid userId FK
        date workDate "Asia/Seoul business date"
        datetime startAt "UTC instant"
        datetime endAt "UTC instant"
        int unpaidBreakMinutes
        int workingMinutes "Derived integer minutes"
        int hourlyWageSnapshot "KRW integer at work log capture"
        enum status "PENDING | CORRECTION_REQUESTED | APPROVED"
        string employeeNote
        string reviewerNote
        uuid reviewedById FK
        datetime reviewedAt
        datetime createdAt
        datetime updatedAt
    }

    WorkLogHistory {
        uuid id PK
        uuid workLogId FK
        uuid actorId FK
        enum action "CREATED | EDITED | CORRECTED | APPROVED | CORRECTION_REQUESTED"
        jsonb previousData
        jsonb newData
        string note
        datetime createdAt
    }

    PayrollPeriod {
        uuid id PK
        int year
        int month
        enum status "OPEN | FINALIZED | PAID"
        uuid finalizedById FK
        datetime finalizedAt
        uuid paidById FK
        datetime paidAt
        string paymentNote
        datetime createdAt
        datetime updatedAt
    }

    PayrollItem {
        uuid id PK
        uuid payrollPeriodId FK
        uuid userId FK
        int totalWorkingMinutes
        int totalWorkingDays
        int baseWageAmount "Exact rounded KRW"
        jsonb rateBreakdown "Snapshot of minutes per wage rate"
        enum paymentStatus "FINALIZED | PAID"
        datetime paidAt
        datetime createdAt
    }
```

### Key Indexing & Integrity Constraints

- **`WorkLog` Indexes:** Composite index on `(userId, workDate)` and `(userId, startAt, endAt)` for fast overlap detection and calendar rendering; index on `(workDate, status)` for BO pending-review queries.
- **`PayrollPeriod` Unique Constraint:** `UNIQUE(year, month)` guarantees one canonical payroll period per KST calendar month.
- **`PayrollItem` Unique Constraint:** `UNIQUE(payrollPeriodId, userId)` guarantees one frozen summary record per employee per finalized period.
- **No Cascading Deletes on Financial Records:** Employees are deactivated (`isActive = false`), never hard-deleted, preserving referential integrity across `WorkLog`, `WorkLogHistory`, and `PayrollItem`.

---

## 6. Authentication, RBAC & Session Architecture

1. **Token Strategy:**
   - **Access Token (JWT):** Short-lived (e.g., `15 minutes`), signed with HS256/RS256 secret, carrying `sub` (`userId`), `role`, `mustChangePassword`, and `tokenVersion` (or active check).
   - **Refresh Token:** Opaque cryptographically random token or signed JWT stored as a **SHA-256 hash** in `RefreshToken` table (`7–30 days`), rotated on every `/auth/refresh` call. Reuse of a revoked token invalidates the token family.
   - **Transport:** NestJS issues both authentication tokens in `HttpOnly` cookies. Production uses `Secure`, with `SameSite=Lax` when using the Next.js rewrite or same-site domains and `SameSite=None` for a direct cross-site API connection. Cookie-authenticated writes also require a CSRF header.
2. **Global Guard Pipeline (NestJS):**
   - `JwtAuthGuard`: Validates token signature and checks `user.isActive === true`.
   - `PasswordChangeGuard`: If `user.mustChangePassword === true`, blocks all endpoints except `POST /auth/change-password`, `POST /auth/logout`, and `GET /auth/me` with `403 FORBIDDEN` (`PASSWORD_CHANGE_REQUIRED`).
   - `RolesGuard`: Enforces `@Roles('BUSINESS_OWNER')` or `@Roles('EMPLOYEE')`.
   - **Ownership Check:** Employee endpoints read `userId` strictly from `req.user.id`, never trusting a client-supplied `userId` body/query param.

---

## 7. Timezone, Currency & Precision Architecture

- **UTC at Rest, KST for Business Logic:**
  - Frontend collects `workDate` (`YYYY-MM-DD`), `startTime` (`HH:mm`), and `endTime` (`HH:mm`) in `Asia/Seoul`.
  - Backend converts `(workDate, startTime, endTime)` using `Asia/Seoul` (`+09:00`) into UTC `startAt` and `endAt` (`Date` / `timestamptz`), adding `+1 day` to `endAt` when `endTime <= startTime`.
  - Monthly payroll boundaries `(year, month)` filter explicitly by `WorkLog.workDate` (`DATE` column between `YYYY-MM-01` and `YYYY-MM-lastDay`), eliminating timezone boundary bugs on overnight or end-of-month shifts.
- **Exact Money Math:**
  - `hourlyWage` and `hourlyWageSnapshot` are stored as PostgreSQL `INTEGER` (whole `KRW`).
  - Monthly base wage aggregation computes exact integer products `sum(workingMinutes * hourlyWageSnapshot)` using `BigInt` / `Decimal`, then divides by `60` with deterministic half-up rounding to produce integer `KRW`.

---

## 8. Deployment & Vercel Serverless Considerations

1. **Frontend on Vercel (`apps/web`):**
   - Standard Next.js App Router deployment.
   - Static/dynamic rendering with client-side TanStack Query fetching REST endpoints from the NestJS API.
2. **Backend on Vercel (`apps/api`):**
   - NestJS bootstrapped with a serverless entrypoint (`api/index.ts` exporting a cached Express/Fastify handler across warm invocations so Nest DI initializes once per container).
   - Stateless REST design (no in-memory sessions, no local filesystem writes, no background cron reliance inside HTTP handlers).
3. **Supabase PostgreSQL Pooling:**
   - Runtime queries use Supabase **Transaction Pooler (`DATABASE_URL`, port `6543`, `?pgbouncer=true`)** to prevent exhausting PostgreSQL connection limits under Vercel serverless concurrency.
   - Prisma migrations (`prisma migrate deploy`) use the **Direct Connection (`DIRECT_URL`, port `5432`)**.
4. **CORS & Environment Isolation:**
   - Backend CORS whitelist explicitly allows only the deployed Vercel frontend origin (and `http://localhost:3000` in development).
   - Manage `DATABASE_URL`, `DIRECT_URL`, and the `JWT_ACCESS_SECRET` signing key through backend Vercel Environment Variables.
