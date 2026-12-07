# Shiftly — Software Requirements Specification

## 1. Executive Summary

**Shiftly** is an internal work-hour tracking and payroll management web application built exclusively for a **single restaurant in South Korea**.

- **Operating Model:** Single-tenant, internal tool (not a multi-tenant SaaS platform).
- **Timekeeping Model:** Manual post-shift/actual work-hour entry by employees (no real-time clock-in/clock-out or attendance hardware).
- **Primary Goals:**
  1. Give employees a simple, bilingual (`en` / `ko`) mobile-friendly interface to log actual hours worked, track review statuses, and view estimated and finalized pay.
  2. Give the business owner a clear operational view of logged hours, pending reviews, monthly payroll calculations, and payment history.
  3. Preserve financial and historical integrity via integer-minute storage, wage rate snapshots, and immutable finalized payroll records.

---

## 2. Feature Scope

### 2.1 In-Scope

| Domain                       | Included Capabilities                                                                                                                                                                                                                                                                                                |
| :--------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Authentication & Access**  | Email/username + password login, JWT Access & Refresh tokens, BO-provisioned accounts, forced temporary password change on first login / after reset, RBAC (`BUSINESS_OWNER`, `EMPLOYEE`), password change, logout                                                                                                   |
| **BO: Dashboard**            | Active employee count, total working hours (selected/current month), estimated monthly payroll, pending work-log review count, monthly payroll statistics visualization                                                                                                                                              |
| **BO: Employee Management**  | Create employee accounts with temporary password, set/update hourly wage (KRW), edit employee profile info, activate/deactivate accounts, reset employee passwords                                                                                                                                                   |
| **BO: Work Log Management**  | View employee work logs, filter by employee & date range, review/correct work records, approve or request corrections, view work-log audit/change history                                                                                                                                                            |
| **BO: Work Calendar**        | Monthly and weekly calendar views of all employee work records, filter by employee, display working hours and estimated base earnings                                                                                                                                                                                |
| **BO: Payroll Management**   | View monthly working hours per employee, calculate monthly base wages, review payroll line items, finalize and lock payroll periods, mark payroll as paid, view historical payroll records                                                                                                                           |
| **BO: Settings**             | Restaurant information, owner account settings, language preferences (`en`/`ko`), change owner password                                                                                                                                                                                                              |
| **Employee: Work**           | Default post-login landing page, monthly calendar (select month/year), manual entry of actual work records (date, start time, end time, unpaid break, optional notes), auto-calculation of working duration & estimated base earnings, daily hours & earnings view, edit/delete unlocked records, view review status |
| **Employee: Salary**         | Current month estimated earnings, total working days, total working hours, current hourly wage, monthly payroll history, payroll detail breakdown, payment status                                                                                                                                                    |
| **Employee: Profile**        | View personal information, change password, switch language (`en` / `ko`), log out                                                                                                                                                                                                                                   |
| **Localization & Standards** | English (`en`) and Korean (`ko`) UI, `Asia/Seoul` (KST, UTC+9) timezone for business dates & payroll periods, `KRW` currency formatting                                                                                                                                                                              |

### 2.2 Explicit Out-of-Scope

The following features are **strictly excluded** and must not be designed into this phase:

- GPS attendance or geofencing
- Real-time Check-in / Check-out
- QR code attendance
- Camera / photo / biometric verification
- Shift assignment by managers
- Future shift scheduling or roster planning
- Shift swapping between employees
- Leave / PTO / sick-day request workflows
- Social feed or announcements
- In-app chat or messaging
- Multi-store or multi-branch architecture
- Multi-tenant SaaS architecture (organizations, subscriptions, billing)
- Online payment processing or bank transfer integration
- Point of Sale (POS) integration
- Inventory management

---

## 3. User Roles & Permission Matrix

Shiftly has **exactly two roles**:

1. **`BUSINESS_OWNER` (BO):** Single restaurant owner/administrator with full operational and payroll authority.
2. **`EMPLOYEE`:** Restaurant staff member with access restricted strictly to their own records and profile.

### Role Permission Matrix

| Capability / Resource                           |               `BUSINESS_OWNER`               |         `EMPLOYEE`         | Notes / Constraints                                             |
| :---------------------------------------------- | :------------------------------------------: | :------------------------: | :-------------------------------------------------------------- |
| Public self-registration                        |                     Deny                     |            Deny            | No public sign-up exists                                        |
| Login / Logout / Refresh token                  |                    Allow                     |           Allow            | Deactivated accounts are blocked                                |
| Forced password change on temp password         |                    Allow                     |           Allow            | Mandatory before accessing protected features                   |
| Change own password                             |                    Allow                     |           Allow            | Requires current password verification                          |
| Switch own UI language (`en` / `ko`)            |                    Allow                     |           Allow            | Persisted per user preference                                   |
| View Dashboard & Payroll Charts                 |                    Allow                     |            Deny            | Aggregate restaurant-wide KPIs                                  |
| Create Employee Account & Temp Password         |                    Allow                     |            Deny            | BO-only                                                         |
| View All Employees                              |                    Allow                     |            Deny            | Employee cannot list other employees                            |
| Update Employee Info & Active Status            |                    Allow                     |            Deny            | Deactivating blocks future login/edits                          |
| Set / Update Employee Hourly Wage               |                    Allow                     |            Deny            | Employees have read-only view of own wage                       |
| Reset Employee Password                         |                    Allow                     |            Deny            | Issues new temp password + forces change                        |
| Create Work Log (for self)                      |                     N/A                      |           Allow            | BO does not log employee shifts; BO can correct employee logs   |
| Create Work Log (for any employee)              | Allow (via correction/admin entry if needed) |    Own only (unlocked)     | Must belong to non-finalized period                             |
| View Work Logs                                  |                All employees                 |          Own only          | Filtered by `userId` on server for Employee                     |
| Edit / Delete Work Log (Unlocked / Unfinalized) |           Allow (Review & Correct)           |          Own only          | Employee cannot edit/delete once Approved (locked) or Finalized |
| Approve / Request Correction on Work Log        |                    Allow                     |            Deny            | State transition controlled by BO                               |
| View Work Log History (Audit Trail)             |                All employees                 | Own records (status/notes) | Full revision trail visible to BO                               |
| View Team Work Calendar (Month/Week)            |                    Allow                     |            Deny            | Employee sees only own Monthly Work Calendar                    |
| Calculate / Review Monthly Payroll              |                    Allow                     |  Own summary/details only  | Employee sees own Salary view                                   |
| Finalize & Lock Payroll Period                  |                    Allow                     |            Deny            | Locks all included work logs & rates                            |
| Mark Payroll as Paid                            |                    Allow                     |            Deny            | Only permitted on `FINALIZED` payroll                           |
| View / Update Restaurant Settings               |                    Allow                     |            Deny            | Single restaurant profile                                       |

---

## 4. Functional Requirements

### 4.1 Authentication & Account Security (`FR-AUTH`)

- **FR-AUTH-01 (No Public Registration):** The system shall not expose any public registration endpoint or sign-up UI. All user accounts are seeded (initial BO) or created by the `BUSINESS_OWNER`.
- **FR-AUTH-02 (Login):** Users authenticate using their unique identifier (email or login ID) and password, receiving a short-lived JWT Access Token and a rotatable Refresh Token.
- **FR-AUTH-03 (Forced Temporary Password Change):** Newly created employee accounts and accounts whose password was reset by BO are flagged (`mustChangePassword = true`). Upon login, the user must be redirected to change their password before accessing any functional route or API resource (other than auth/change-password/logout).
- **FR-AUTH-04 (Deactivated Account Enforcement):** Deactivated employee accounts (`isActive = false`) must be prevented from logging in, refreshing tokens, or calling protected endpoints; active sessions must be invalidated on next refresh/request.
- **FR-AUTH-05 (Strict Ownership Scoping):** All `EMPLOYEE` API endpoints must derive the target user ID from the authenticated JWT subject (`req.user.id`) and reject any attempt to access or mutate another user's data.

### 4.2 Business Owner — Dashboard (`FR-BO-DASH`)

- **FR-BO-DASH-01:** Display total count of currently active employees (`isActive = true`, role = `EMPLOYEE`).
- **FR-BO-DASH-02:** Display total approved and/or logged working hours for the current `Asia/Seoul` calendar month (clearly distinguishing approved vs pending hours).
- **FR-BO-DASH-03:** Display estimated monthly payroll total in `KRW` for the current month based on recorded hours and applicable hourly wages.
- **FR-BO-DASH-04:** Display count of work-log records currently awaiting BO review (`PENDING` or `CORRECTION_REQUESTED` / resubmitted), with direct navigation to Work Log Management.
- **FR-BO-DASH-05:** Render monthly payroll statistics (e.g., bar/line chart via Recharts across recent months showing estimated/finalized/paid payroll totals and total hours).

### 4.3 Business Owner — Employee Management (`FR-BO-EMP`)

- **FR-BO-EMP-01:** Create a new employee account with full name, login identifier (email/username), phone/contact info (optional), initial hourly wage (`KRW`, integer > 0), and a BO-assigned temporary password.
- **FR-BO-EMP-02:** View list of all employees (active and inactive) with search/status filter, current hourly wage, and account status.
- **FR-BO-EMP-03:** Update employee personal/contact details and current hourly wage. Updating an hourly wage must apply prospectively to future/unfinalized calculations as defined in `docs/business-rules.md` without mutating historical finalized earnings.
- **FR-BO-EMP-04:** Activate or deactivate an employee account. Deactivation preserves all historical work logs and payroll records.
- **FR-BO-EMP-05:** Reset an employee's password by issuing a new temporary password, setting `mustChangePassword = true`, and revoking existing refresh tokens.

### 4.4 Business Owner — Work Log Management (`FR-BO-WLOG`)

- **FR-BO-WLOG-01:** View paginated/filterable list of employee work logs.
- **FR-BO-WLOG-02:** Filter work logs by employee, date range (`Asia/Seoul` business date), and review status (`PENDING`, `APPROVED`, `CORRECTION_REQUESTED`).
- **FR-BO-WLOG-03:** Review a work log and either:
  - **Approve** the record (locks it from employee edits), or
  - **Request Correction** with a mandatory/clear reviewer note (returns it to employee for revision), or
  - **Directly Correct** start time, end time, unpaid break, or date (if the payroll period is not finalized), recording the edit in work-log history.
- **FR-BO-WLOG-04:** View chronological work-log history (creation, employee edits, BO corrections, status transitions, reviewer notes, timestamps, actor).

### 4.5 Business Owner — Work Calendar (`FR-BO-CAL`)

- **FR-BO-CAL-01:** Provide both Monthly and Weekly calendar views (powered by FullCalendar) displaying work records for all employees.
- **FR-BO-CAL-02:** Filter calendar events by a specific employee or view all employees.
- **FR-BO-CAL-03:** Display working duration (hours/minutes), review status indicator, and estimated base earnings (`KRW`) on calendar items / event detail popover.

### 4.6 Business Owner — Payroll Management (`FR-BO-PAY`)

- **FR-BO-PAY-01:** Select a monthly payroll period (`YYYY-MM` in `Asia/Seoul`) to view aggregated working hours (broken down by approved vs unapproved/pending) and calculated base wages for each employee who worked in that period.
- **FR-BO-PAY-02:** Review detailed breakdown per employee (list of work logs included, working minutes, hourly wage snapshot applied, base wage calculation).
- **FR-BO-PAY-03:** Enforce pre-finalization check: warn or block finalization if unreviewed (`PENDING` / `CORRECTION_REQUESTED`) work logs exist in the target month (see `docs/business-rules.md`).
- **FR-BO-PAY-04:** **Finalize and Lock** a monthly payroll period. Once finalized, all payroll line items and underlying work logs for that period become immutable.
- **FR-BO-PAY-05:** Mark a finalized payroll period (or individual finalized employee payroll item) as **Paid**, recording payment timestamp and optional payment reference/note.
- **FR-BO-PAY-06:** View historical payroll periods (`DRAFT`/`OPEN`, `FINALIZED`, `PAID`) and drill down into historical employee payroll details.

### 4.7 Business Owner — Settings (`FR-BO-SET`)

- **FR-BO-SET-01:** View and update single-restaurant details (restaurant name, address, phone, business registration number/note if desired).
- **FR-BO-SET-02:** View and update owner account details (name, email/login ID).
- **FR-BO-SET-03:** Configure default/owner language preference (`en` or `ko`).
- **FR-BO-SET-04:** Change owner password (requires current password).

### 4.8 Employee — Work (`FR-EMP-WORK`)

- **FR-EMP-WORK-01:** Default landing page immediately after login (once temporary password requirement is satisfied).
- **FR-EMP-WORK-02:** Display a monthly work calendar allowing selection of month and year (`Asia/Seoul`).
- **FR-EMP-WORK-03:** Manually create an actual work record with:
  - Working date (`YYYY-MM-DD`)
  - Start time (`HH:mm`)
  - End time (`HH:mm`, supporting overnight end times past midnight)
  - Unpaid break duration (integer minutes, `>= 0`)
  - Optional notes
- **FR-EMP-WORK-04:** Dynamically preview/calculate working duration (hours & minutes) and estimated base earnings (`KRW`) in real time on input and persist server-calculated values on save.
- **FR-EMP-WORK-05:** Display daily working hours and estimated earnings on the calendar and daily detail view, plus review status badge (`PENDING`, `APPROVED`, `CORRECTION_REQUESTED`) and any BO correction note.
- **FR-EMP-WORK-06:** Edit or delete own work records **only** while unlocked (`PENDING` or `CORRECTION_REQUESTED`) and while the corresponding monthly payroll period is not finalized.
- **FR-EMP-WORK-07:** Enforce validation preventing invalid durations, negative breaks, or overlapping work records (including overnight overlaps across adjacent dates).

### 4.9 Employee — Salary (`FR-EMP-SAL`)

- **FR-EMP-SAL-01:** Display current month (`Asia/Seoul`) summary: estimated base earnings (`KRW`), total working days (distinct business dates with logs), total working hours, and employee's current hourly wage (`KRW/hour`).
- **FR-EMP-SAL-02:** Clearly distinguish **Estimated** wages (from unfinalized current/open month), **Finalized** wages (locked monthly payroll), and **Paid** wages.
- **FR-EMP-SAL-03:** View historical monthly payroll list with period, total hours, finalized wage, and payment status (`OPEN`/`ESTIMATED`, `FINALIZED`, `PAID`).
- **FR-EMP-SAL-04:** Drill down into any monthly payroll period to view detailed work-log breakdown, applied hourly wage(s), and payment date/status.

### 4.10 Employee — Profile (`FR-EMP-PROF`)

- **FR-EMP-PROF-01:** View personal information (name, login ID/email, role, current hourly wage read-only, account status).
- **FR-EMP-PROF-02:** Change own password (requires current password).
- **FR-EMP-PROF-03:** Switch UI language between English (`en`) and Korean (`ko`).
- **FR-EMP-PROF-04:** Log out (revokes refresh token and clears client session).

### 4.11 Localization, Timezone & Currency (`FR-L10N`)

- **FR-L10N-01:** All user-facing UI labels, validation messages, status badges, calendar headers, and notifications must support English (`en`) and Korean (`ko`).
- **FR-L10N-02:** All business dates, work-log date assignments, and monthly payroll boundaries must use `Asia/Seoul` (KST).
- **FR-L10N-03:** All monetary displays must use South Korean Won (`KRW`, e.g. `₩12,500` or `12,500원` formatted consistently per locale without decimal subunits).

---

## 5. Non-Functional Requirements

| Category                         | Requirement                                                                                                                                                                                                                                                                                                                                                                                  |
| :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Security**                     | Passwords hashed with `bcrypt` or `argon2` (work factor >= 10). Short-lived JWT Access Token (e.g., 15 min) + Refresh Token stored hashed in PostgreSQL with rotation and reuse revocation. Strict server-side RBAC (`RolesGuard`) and ownership checks on every endpoint. Input validation via `class-validator` (backend) and `Zod` (frontend). Rate limiting on login/password endpoints. |
| **Data Integrity**               | Store all work durations as integer minutes. Store hourly wages and payroll totals using exact integer/decimal types (PostgreSQL `INTEGER` / `DECIMAL(12,0)` or `NUMERIC` in Prisma; no IEEE-754 floating-point currency math). Database transactions (`prisma.$transaction`) for payroll finalization, work-log approval, and audit logging.                                                |
| **Timezone Consistency**         | Store absolute timestamps in UTC (`timestamptz`) in PostgreSQL; explicitly anchor business dates (`workDate`, `YYYY-MM-DD`) and monthly payroll periods (`YYYY-MM`) to `Asia/Seoul`.                                                                                                                                                                                                         |
| **Performance**                  | Standard API responses `< 300ms` p95 for single-restaurant scale (typically 5–50 employees, ~100–1,500 work logs/month). Calendar and payroll queries indexed by `(userId, workDate)` and `(periodYear, periodMonth)`.                                                                                                                                                                       |
| **Usability & Mobile Readiness** | Employee interface (`Work`, `Salary`, `Profile`) must be responsive and ergonomic on smartphones (360px+ viewport) since restaurant staff typically log hours from mobile devices.                                                                                                                                                                                                           |
| **Maintainability**              | Simple Modular Monolith backend + clean Next.js App Router frontend in a `pnpm` workspace monorepo. Shared contracts/types, Swagger API documentation, deterministic validation.                                                                                                                                                                                                             |
| **Auditability**                 | Every creation, edit, BO correction, approval, correction request, wage change, payroll finalization, and payment marking records actor ID, timestamp, and before/after values or status transition.                                                                                                                                                                                         |
| **Availability & Hosting**       | Hosted on Vercel (frontend & backend serverless) + Supabase PostgreSQL with connection pooling configured appropriately for serverless execution.                                                                                                                                                                                                                                            |

---

## 6. Business Assumptions

1. **Single Restaurant:** One Shiftly deployment corresponds to exactly one restaurant entity. There is a single `BUSINESS_OWNER` account (seeded at setup) and multiple `EMPLOYEE` accounts.
2. **Manual Reporting Trust Model:** Employees enter actual worked hours honestly after completing a shift; BO reviews and approves/corrects before finalizing monthly payroll.
3. **Shift Attribution to Business Date:** An overnight shift starting on `2026-05-31 22:00` and ending `2026-06-01 03:00` belongs to the start business date (`2026-05-31`) and the May (`2026-05`) payroll period (explicitly documented in `docs/business-rules.md`).
4. **Whole-KRW Settlement:** Wages and payroll totals are settled in whole Korean Won (`KRW`), rounded consistently using documented rules (since `KRW` has no circulating fractional subunits).
5. **Base Wage Scope Only:** Shiftly calculates **base wage only** (`workingMinutes / 60 * hourlyWage`). Statutory South Korean allowances, overtime/night/holiday multipliers, taxes, and social insurance deductions are **not** automatically computed in this release and must be verified externally before production payroll disbursement.
6. **Offline Payment Execution:** Actual salary disbursement happens outside Shiftly (bank transfer, cash, external payroll tool); BO marks payroll as `PAID` in Shiftly for record-keeping.

---

## 7. Acceptance Criteria

### AC-01: Authentication & Access Control

- Public sign-up routes do not exist; unauthenticated users can only view `/login`.
- An employee created with a temporary password cannot access `/work`, `/salary`, or `/profile` until they complete the forced password change flow.
- Calling any BO endpoint with an `EMPLOYEE` JWT returns `403 Forbidden`.
- Calling `GET /work-logs` or `GET /payroll` as an `EMPLOYEE` returns only records owned by that employee; passing another employee's ID is rejected (`403` / `404`).
- Deactivating an employee immediately prevents new logins and invalidates token refresh.

### AC-02: Employee Work Logging & Validation

- Immediately after login (with non-temp password), an employee lands on **Work**, showing the monthly calendar and **only 3 primary navigation items**: `Work`, `Salary`, `Profile`.
- Entering `22:00` to `03:00` with `30` minutes unpaid break on `2026-05-10` calculates `270` working minutes (`4h 30m`) and previews `4.5 * hourlyWage` KRW.
- Attempting to submit an overlapping shift on the same day or overlapping across midnight from the previous day's overnight shift is rejected with a clear localized error.
- Attempting to enter unpaid break `>= total shift duration` or `< 0` is rejected.
- An employee can edit/delete a `PENDING` or `CORRECTION_REQUESTED` work log, but edit/delete controls are blocked (and API rejects mutation) once `APPROVED` or when the month's payroll is `FINALIZED`.

### AC-03: Business Owner Review & Calendar

- BO can view Monthly and Weekly calendars in **Work Calendar**, filter by employee, and see working hours and estimated base earnings.
- BO can approve a `PENDING` work log or request correction with a note; work-log history records the actor, timestamp, and status/value changes.
- Updating an employee's hourly wage does **not** alter the calculated wage of previously finalized payroll periods or existing approved/locked historical snapshots.

### AC-04: Payroll Lifecycle & Financial Accuracy

- Payroll view clearly separates **Estimated**, **Finalized**, and **Paid** amounts.
- Finalizing a month locks all payroll items and underlying work logs for that month; subsequent attempts by BO or Employee to modify/delete those logs or re-edit wages for that period are rejected (`409 Conflict`).
- Only a `FINALIZED` payroll period/item can be marked as `PAID`.
- Base wage computation yields identical results in frontend preview and backend persistence using exact integer/decimal arithmetic.

### AC-05: Localization

- Switching between `en` and `ko` updates UI copy, date/month formats, status labels, and `KRW` currency formatting without altering stored UTC timestamps or `Asia/Seoul` business dates.
