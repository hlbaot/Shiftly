# Shiftly — REST API Specification (`v1`)

Base URL: `/api/v1`  
Swagger UI: `/docs`

---

## 1. Response & Error Envelopes

### Success Envelope

```json
{
  "success": true,
  "data": {}
}
```

### Paginated Success Envelope

```json
{
  "success": true,
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 42,
    "totalPages": 3
  }
}
```

### Error Envelope

```json
{
  "success": false,
  "statusCode": 409,
  "code": "WORK_LOG_OVERLAP",
  "message": "Work record overlaps with an existing work record",
  "path": "/api/v1/work-logs",
  "timestamp": "2026-05-15T12:00:00.000Z"
}
```

---

## 2. Authentication, Cookies & CSRF

- **Access Token:** Short-lived JWT in the `shiftly_access` cookie, scoped to `/api/v1`. The cookie expires with the JWT.
- **Refresh Token:** Random value stored as a SHA-256 hash in PostgreSQL. The `shiftly_refresh` cookie is scoped to `/api/v1/auth`. Refresh rotates the token and reuse revokes the token family.
- **Session cookies:** Both authentication cookies are `HttpOnly`, use the configured `SameSite` policy, and require `Secure` in production. Login, refresh, and password change return the user profile in JSON. Logout revokes the refresh session and clears the cookies.
- **CSRF Protection:** Cookie-authenticated write requests, including refresh and logout, validate the origin allowlist and require a matching `shiftly_csrf` cookie and `x-csrf-token` header.
- **Browser API:** Next.js forwards same-origin requests to NestJS. With a separate API origin, call `GET /auth/csrf` with credentials to read the CSRF value. The value stays stable during refresh rotation.
- **Forced Password Change:** Accounts with `mustChangePassword = true` are blocked (`403 PASSWORD_CHANGE_REQUIRED`) from business endpoints until `POST /auth/change-password` succeeds.

---

## 3. Endpoints Summary

### Health

| Method | Endpoint         | Access | Description                                |
| :----- | :--------------- | :----- | :----------------------------------------- |
| `GET`  | `/api/v1/health` | Public | Service health check (`Asia/Seoul`, `KRW`) |

### Module 1: Auth (`/api/v1/auth`)

| Method | Endpoint                       | Access                 | Description                                                                                |
| :----- | :----------------------------- | :--------------------- | :----------------------------------------------------------------------------------------- |
| `POST` | `/api/v1/auth/login`           | Public (Throttled)     | Login with `username` and `password`, set session cookies, and return the user profile     |
| `GET`  | `/api/v1/auth/csrf`            | Allowed origin         | Read the CSRF value for credentialed requests from a separate API origin                   |
| `POST` | `/api/v1/auth/refresh`         | Cookie + CSRF          | Rotate refresh and access cookies and return the user profile                              |
| `POST` | `/api/v1/auth/logout`          | Cookie + CSRF          | Revokes refresh token family and clears session cookies                                    |
| `POST` | `/api/v1/auth/change-password` | Auth (Temp PW allowed) | Verifies current password, sets new password, clears `mustChangePassword`, rotates session |
| `GET`  | `/api/v1/auth/me`              | Auth (Temp PW allowed) | Returns authenticated user profile                                                         |

### Module 2: Employees (`/api/v1/employees`) — `BUSINESS_OWNER` Only

| Method  | Endpoint                               | Description                                                                                                                    |
| :------ | :------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------- |
| `GET`   | `/api/v1/employees`                    | Paginated list (`page`, `limit`, `search`, `isActive`)                                                                         |
| `POST`  | `/api/v1/employees`                    | Create employee with username, temporary password, hourly wage, and optional email. The display name defaults to the username. |
| `GET`   | `/api/v1/employees/:id`                | Get employee details                                                                                                           |
| `PATCH` | `/api/v1/employees/:id`                | Update employee profile (`fullName`, `email`, `phone`, `locale`)                                                               |
| `PATCH` | `/api/v1/employees/:id/status`         | Activate/deactivate employee (deactivation revokes all refresh sessions)                                                       |
| `POST`  | `/api/v1/employees/:id/reset-password` | Set new temporary password, `mustChangePassword=true`, revoke sessions                                                         |
| `GET`   | `/api/v1/employees/:id/wage-rates`     | View employee hourly wage history                                                                                              |
| `POST`  | `/api/v1/employees/:id/wage-rates`     | Record new prospective hourly wage rate (does not retroactively alter closed/existing snapshots)                               |

### Module 3: Work Logs (`/api/v1/work-logs`)

| Method   | Endpoint                        | Access           | Description                                                                                                                           |
| :------- | :------------------------------ | :--------------- | :------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`    | `/api/v1/work-logs`             | Auth             | Paginated list (`employeeId`, `from`, `to`, `status`); Employees scoped to self                                                       |
| `GET`    | `/api/v1/work-logs/calendar`    | Auth             | Calendar range feed (`from`, `to`, optional `employeeId` for BO)                                                                      |
| `POST`   | `/api/v1/work-logs`             | Auth             | Create manual work record; computes KST/UTC interval, integer `workingMinutes`, `hourlyWageSnapshot`, and `estimatedBaseWage` (`KRW`) |
| `GET`    | `/api/v1/work-logs/:id`         | Auth             | View single work record (owner-scoped for Employee)                                                                                   |
| `PATCH`  | `/api/v1/work-logs/:id`         | Auth             | Update an unlocked record; employees can edit their own pending or correction-requested records                                       |
| `DELETE` | `/api/v1/work-logs/:id`         | Auth             | Delete unlocked record (owner-scoped for Employee)                                                                                    |
| `PATCH`  | `/api/v1/work-logs/:id/review`  | `BUSINESS_OWNER` | `APPROVE`, `REQUEST_CORRECTION` (requires `reviewerNote`), or `CORRECT`                                                               |
| `GET`    | `/api/v1/work-logs/:id/audits`  | Auth             | Chronological `WorkLogHistory` audit entries                                                                                          |
| `GET`    | `/api/v1/work-logs/hourly-wage` | `EMPLOYEE`       | Get the authenticated employee's wage for a shift using `workDate` and `startTime` in Asia/Seoul                                      |

### Module 4: Payroll (`/api/v1/payroll`)

| Method | Endpoint                        | Access           | Description                                                                                                           |
| :----- | :------------------------------ | :--------------- | :-------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/v1/payroll/summary`       | Auth             | Monthly base-wage summary for `year` and `month` in KST. The owner can filter by `employeeId`.                        |
| `GET`  | `/api/v1/payroll`               | Auth             | Paginated `PayrollItem` history (owner-scoped for Employee)                                                           |
| `GET`  | `/api/v1/payroll/:id`           | Auth             | Individual `PayrollItem` detail with frozen rate breakdown and locked logs                                            |
| `POST` | `/api/v1/payroll/finalize`      | `BUSINESS_OWNER` | Atomically & idempotently finalizes month (`{ year, month }`), blocks if pending logs exist, locks included work logs |
| `POST` | `/api/v1/payroll/:id/mark-paid` | `BUSINESS_OWNER` | Records `PAID` status (`paidAt`, `paymentNote`); paid records cannot be modified                                      |

> [!WARNING]
> **Korean Labor Law Notice:** Shiftly calculates **base wage only** (`workingMinutes / 60 * hourlyWage`). Statutory extensions (weekly holiday allowance / _juhyu-sudang_, overtime/night/holiday premiums, minimum wage checks, withholding taxes, and 4 major social insurances) must be verified/added before production payroll disbursement.

### Module 5: Dashboard (`/api/v1/dashboard`) — `BUSINESS_OWNER` Only

| Method | Endpoint                       | Description                                                                                                      |
| :----- | :----------------------------- | :--------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/v1/dashboard/summary`    | Active employees, monthly total/approved/pending working hours, estimated monthly payroll, pending reviews count |
| `GET`  | `/api/v1/dashboard/statistics` | Monthly working-hour & payroll trends (`months=1..12`) and per-employee summaries                                |

### Module 6: Profile & Settings (`/api/v1/users`, `/api/v1/settings`)

| Method  | Endpoint                       | Access           | Description                                  |
| :------ | :----------------------------- | :--------------- | :------------------------------------------- |
| `GET`   | `/api/v1/users/me`             | Auth             | View own user profile                        |
| `PATCH` | `/api/v1/users/me`             | `BUSINESS_OWNER` | Update own name, username, and email         |
| `PATCH` | `/api/v1/users/me/preferences` | Auth             | Switch own language preference (`en` / `ko`) |
| `GET`   | `/api/v1/settings`             | `BUSINESS_OWNER` | View restaurant settings                     |
| `PATCH` | `/api/v1/settings`             | `BUSINESS_OWNER` | Update single-restaurant settings            |
