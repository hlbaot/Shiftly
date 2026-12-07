# Shiftly — User Flows & Business Workflows

## 1. Navigation Architecture

### 1.1 Business Owner Navigation

- **Dashboard** (default landing page after BO login)
- **Employees**
- **Work Logs**
- **Work Calendar**
- **Payroll**
- **Settings**

### 1.2 Employee Navigation (Strictly 3 Primary Items)

The employee shell renders **exactly three** primary navigation items (bottom tab bar on mobile, top/side nav on desktop):

1. **Work** _(default landing page after login)_
2. **Salary**
3. **Profile**

---

## 2. Authentication & Onboarding Flows

### 2.1 Employee Account Provisioning & First Login (Forced Password Change)

```mermaid
sequenceDiagram
    actor BO as "Business Owner"
    actor Emp as "Employee"
    participant Web as "Next.js Web"
    participant API as "NestJS API"

    BO->>Web: "Open Employees -> Create Employee"
    BO->>Web: "Enter name, email, hourlyWage (KRW), temporaryPassword"
    Web->>API: "POST /employees"
    API-->>Web: "201 Created (isActive=true, mustChangePassword=true)"
    BO-->>Emp: "Share login ID & temporary password out-of-band"

    Emp->>Web: "Open /login and submit credentials"
    Web->>API: "POST /auth/login"
    API-->>Web: "200 OK (mustChangePassword=true)"
    Web->>Emp: "Redirect to /change-password (blocks /work, /salary, /profile)"
    Emp->>Web: "Enter current temp password + new password"
    Web->>API: "POST /auth/change-password"
    API-->>Web: "200 OK (mustChangePassword=false, issue fresh tokens)"
    Web->>Emp: "Redirect to /work (default landing page)"
```

### 2.2 Password Reset by Business Owner

1. BO opens **Employees**, selects an employee, and clicks **Reset Password**.
2. BO enters/generates a new temporary password and confirms.
3. Backend hashes the new temporary password, sets `mustChangePassword = true`, and revokes all active refresh tokens for that employee.
4. On the employee's next API refresh or login, they are routed to `/change-password` before accessing any feature.

### 2.3 Deactivated Employee Access Attempt

1. BO toggles employee status to **Inactive** (`isActive = false`).
2. Existing refresh tokens are revoked; `JwtAuthGuard` rejects further API requests.
3. If the employee attempts to log in, the API returns `403 Forbidden` (`ACCOUNT_DEACTIVATED`) and displays a localized message instructing them to contact the restaurant owner.

---

## 3. Employee Workflows

### 3.1 Manual Work Record Entry (`Work` Tab)

1. Employee logs in and lands on **Work** (monthly calendar for current `Asia/Seoul` month/year).
2. Employee optionally switches month/year to view or log an unfinalized open period.
3. Employee clicks **Add Work Record** (or taps a specific date cell on the calendar).
4. Employee fills in:
   - **Working Date** (`YYYY-MM-DD`, defaults to tapped date or today KST)
   - **Start Time** (`HH:mm`)
   - **End Time** (`HH:mm`, overnight supported when `endTime <= startTime`)
   - **Unpaid Break** (minutes, integer `>= 0`, default `0`)
   - **Notes** (optional text)
5. Form displays live **Duration Preview** (`Xh Ym`) and **Estimated Base Wage** (`KRW`) as inputs change.
6. Employee submits (`POST /work-logs`):
   - **If valid & non-overlapping & period open:** Backend computes UTC `[startAt, endAt)`, integer `workingMinutes`, snapshots `hourlyWageSnapshot`, sets status `PENDING`, writes `WorkLogHistory (CREATED)`, and returns `201 Created`. Calendar refreshes and shows toast notification via Sonner.
   - **If invalid (overlap, break >= shift, `startTime == endTime`, future date, or finalized month):** Backend returns `400`/`409` with specific error code; form highlights the issue without clearing user inputs.

### 3.2 Editing or Deleting an Unlocked Work Record

1. Employee taps an existing work record on the calendar or daily list.
2. System inspects `status` and `PayrollPeriod.status`:
   - **If `PENDING` or `CORRECTION_REQUESTED` AND period is `OPEN`:**
     - **Edit:** Employee updates fields and saves (`PATCH /work-logs/:id`). If status was `CORRECTION_REQUESTED`, status resets to `PENDING` for BO re-review. `WorkLogHistory (EDITED)` is appended.
     - **Delete:** Employee clicks **Delete**, confirms dialog, and deletes (`DELETE /work-logs/:id`).
   - **If `APPROVED` OR period is `FINALIZED`/`PAID`:**
     - Edit and Delete actions are disabled in UI (read-only view showing lock reason + review status/note) and blocked on the server (`409 Conflict`).

### 3.3 Viewing Salary & Payroll History (`Salary` Tab)

1. Employee taps **Salary** in the primary navigation.
2. Top summary card displays **Current Month (`Asia/Seoul`)**:
   - **Estimated Base Earnings** (`KRW`, clearly labeled as _Estimated_ until finalized)
   - **Total Working Days**
   - **Total Working Hours** (`Xh Ym`)
   - **Current Hourly Wage** (`KRW/hr`, read-only)
3. Below summary, **Payroll History** lists past months with status badges:
   - `OPEN` (_Estimated_)
   - `FINALIZED` (_Finalized — Pending Payment_)
   - `PAID` (_Paid_ + payment date)
4. Clicking any month opens the **Payroll Detail** drawer/page showing each included shift (`workDate`, duration, applied `hourlyWageSnapshot`, base wage) and payment status.

### 3.4 Profile, Language Switch & Logout (`Profile` Tab)

1. Employee taps **Profile**.
2. Views personal details (name, email/login ID, phone, current hourly wage read-only).
3. Switches language (`English` / `한국어`): updates `PATCH /settings/preferences`, switches `next-intl` locale immediately, and persists preference.
4. Changes password: enters current password + new password + confirmation (`POST /auth/change-password`).
5. Logs out: calls `POST /auth/logout`, revokes refresh token, clears client state, and redirects to `/login`.

---

## 4. Business Owner Workflows

### 4.1 Dashboard Overview (`Dashboard`)

1. BO logs in and lands on **Dashboard**.
2. Views top KPI cards for the current KST month:
   - **Active Employees** count
   - **Total Working Hours** (with breakdown of Approved vs Pending)
   - **Estimated Monthly Payroll** (`KRW`)
   - **Pending Reviews** count (clickable shortcut to filtered **Work Logs**)
3. Inspects **Monthly Payroll Statistics** chart (Recharts) comparing recent months' hours and estimated/finalized/paid payroll totals.

### 4.2 Work Log Review & Correction (`Work Logs`)

```mermaid
flowchart TD
    Start["BO opens Work Logs"] --> Filter["Filter by Employee / Date Range / Status (e.g. PENDING)"]
    Filter --> Inspect["Select Work Log & Review Hours, Break, Notes, History"]
    Inspect --> Decision{"Review Action"}
    Decision -->|"Accurate"| Approve["Click Approve -> Status = APPROVED (Locked for Employee)"]
    Decision -->|"Needs Employee Fix"| ReqFix["Enter Reviewer Note -> Request Correction (Status = CORRECTION_REQUESTED)"]
    Decision -->|"BO Adjusts Directly"| Correct["Edit Time/Break/Date + Note -> Save & Approve (Status = APPROVED)"]
    Approve --> Audit["Append WorkLogHistory"]
    ReqFix --> Audit
    Correct --> Audit
```

- All review actions are blocked if the target `workDate`'s `PayrollPeriod` is already `FINALIZED` or `PAID`.
- Clicking **View History** on any work log displays the chronological `WorkLogHistory` timeline (who created, edited, corrected, approved, or requested correction, with old/new values and notes).

### 4.3 Team Work Calendar (`Work Calendar`)

1. BO opens **Work Calendar** (FullCalendar).
2. Toggles between **Monthly** and **Weekly** views.
3. Filters by **All Employees** or a specific employee.
4. Each calendar event displays employee name, working duration, status color (`PENDING`, `CORRECTION_REQUESTED`, `APPROVED`), and estimated base wage (`KRW`). Clicking an event opens details with direct link/action to review.

### 4.4 Monthly Payroll Finalization & Payment (`Payroll`)

```mermaid
sequenceDiagram
    actor BO as "Business Owner"
    participant Web as "Next.js Web"
    participant API as "NestJS API"
    participant DB as "PostgreSQL"

    BO->>Web: "Open Payroll and select YYYY-MM"
    Web->>API: "GET /payroll/periods/YYYY-MM"
    API-->>Web: "Return employee summaries + pendingLogCount"

    alt pendingLogCount > 0
        Web->>BO: "Show banner: N unapproved logs must be resolved before finalizing"
    else pendingLogCount == 0
        BO->>Web: "Review details & click Finalize & Lock Payroll"
        Web->>API: "POST /payroll/periods/YYYY-MM/finalize"
        API->>DB: "Transaction: verify 0 pending logs, create PayrollItems, lock period"
        DB-->>API: "Committed (FINALIZED)"
        API-->>Web: "200 OK (Period FINALIZED)"

        BO->>Web: "After transferring wages externally, click Mark as Paid"
        Web->>API: "POST /payroll/periods/YYYY-MM/pay"
        API->>DB: "Update PayrollPeriod & PayrollItems -> PAID (paidAt)"
        DB-->>API: "Committed (PAID)"
        API-->>Web: "200 OK (Period PAID)"
    end
```

### 4.5 Settings (`Settings`)

1. BO opens **Settings**.
2. Updates **Restaurant Information** (name, address, phone) -> `PATCH /settings/restaurant`.
3. Updates **Owner Account** info or switches default language (`en` / `ko`).
4. Changes owner password (`POST /auth/change-password`).

---

## 5. Domain State Machines

### 5.1 Work Log Status State Machine

```mermaid
stateDiagram-v2
    [*] --> PENDING: "Employee creates work log"
    PENDING --> APPROVED: "BO approves (or BO corrects & approves)"
    PENDING --> CORRECTION_REQUESTED: "BO requests correction with note"
    CORRECTION_REQUESTED --> PENDING: "Employee edits & resubmits"
    CORRECTION_REQUESTED --> APPROVED: "BO directly corrects & approves"
    PENDING --> [*]: "Employee deletes (while period OPEN)"
    CORRECTION_REQUESTED --> [*]: "Employee deletes (while period OPEN)"
    APPROVED --> APPROVED: "BO corrects while period OPEN (history logged)"
```

> **Period Lock Invariant:** Once the `PayrollPeriod` for `workDate` reaches `FINALIZED` or `PAID`, **all** transitions (create, edit, delete, approve, request correction, direct correct) on work logs in that month are prohibited.

### 5.2 Payroll Period State Machine

```mermaid
stateDiagram-v2
    [*] --> OPEN: "Month begins or first work log created"
    OPEN --> FINALIZED: "BO finalizes (requires 0 PENDING/CORRECTION_REQUESTED logs)"
    FINALIZED --> PAID: "BO marks payroll as paid (records paidAt)"
```
