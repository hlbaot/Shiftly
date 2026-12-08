import { INestApplication } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { UserRole } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/config/app.setup";
import { PrismaService } from "../src/database/prisma.service";
import { InMemoryPrismaService } from "./in-memory-prisma";

function extractCookie(
  setCookies: string[] | string | undefined,
  name: string,
): string | undefined {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  for (const cookie of list) {
    if (cookie.startsWith(`${name}=`)) {
      return cookie.split(";")[0]?.slice(name.length + 1);
    }
  }
  return undefined;
}

function sessionHeaders(setCookies: string[] | string | undefined) {
  const access = extractCookie(setCookies, "shiftly_access");
  const csrf = extractCookie(setCookies, "shiftly_csrf");
  if (!access || !csrf) throw new Error("Missing session cookies in the API response");

  return {
    Cookie: `shiftly_access=${access}; shiftly_csrf=${csrf}`,
    "x-csrf-token": csrf,
  };
}

describe("Shiftly Backend Integration (e2e)", () => {
  let app: INestApplication;
  let prisma: InMemoryPrismaService;
  let ownerSession: ReturnType<typeof sessionHeaders>;
  let emp1Id: string;
  let emp1Session: ReturnType<typeof sessionHeaders>;
  let emp2Session: ReturnType<typeof sessionHeaders>;

  beforeAll(async () => {
    process.env.COOKIE_SECURE = "false";
    process.env.COOKIE_SAME_SITE = "lax";
    prisma = new InMemoryPrismaService();
    const ownerHash = await bcrypt.hash("OwnerPass123!", 4);
    await prisma.user.create({
      data: {
        id: "00000000-0000-4000-8000-000000000001",
        username: "owner",
        email: "owner@shiftly.local",
        fullName: "Restaurant Owner",
        passwordHash: ownerHash,
        role: UserRole.MANAGER,
        hourlyWage: null,
        isActive: true,
        mustChangePassword: false,
      },
    });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app, false);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("GET /api/v1/health returns consistent envelope", async () => {
    const res = await request(app.getHttpServer()).get("/api/v1/health").expect(200);
    expect(res.body).toEqual({
      success: true,
      data: {
        status: "ok",
        service: "Shiftly",
        timezone: "Asia/Seoul",
        currency: "KRW",
      },
    });
  });

  it("rejects unauthenticated access to protected routes", async () => {
    await request(app.getHttpServer()).get("/api/v1/employees").expect(401);
    await request(app.getHttpServer()).get("/api/v1/work-logs").expect(401);
  });

  it("uses HttpOnly session cookies, rotates refresh cookies, and enforces CSRF", async () => {
    const loginRes = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ username: "owner", password: "OwnerPass123!" })
      .expect(200);

    expect(loginRes.body.data.accessToken).toBeUndefined();
    expect(loginRes.body.data.refreshToken).toBeUndefined();
    ownerSession = sessionHeaders(loginRes.headers["set-cookie"]);
    expect(loginRes.body.data.csrfToken).toBeUndefined();
    expect(loginRes.headers["set-cookie"]).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^shiftly_access=.*Path=\/api\/v1;.*HttpOnly;.*SameSite=Lax/i),
        expect.stringMatching(/^shiftly_refresh=.*Path=\/api\/v1\/auth;.*HttpOnly;.*SameSite=Lax/i),
        expect.stringMatching(/^shiftly_csrf=.*Path=\/;.*SameSite=Lax/i),
      ]),
    );
    for (const cookie of loginRes.headers["set-cookie"] as unknown as string[]) {
      expect(cookie).not.toMatch(/;\s*Domain=/i);
    }

    await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Cookie", ownerSession.Cookie)
      .expect("Cache-Control", "no-store, no-cache, must-revalidate, private")
      .expect("Pragma", "no-cache")
      .expect(200);

    await request(app.getHttpServer())
      .get("/api/v1/auth/csrf")
      .set("Origin", "http://localhost:3000")
      .set("Cookie", ownerSession.Cookie)
      .expect(200, { success: true, data: { csrfToken: ownerSession["x-csrf-token"] } });

    await request(app.getHttpServer())
      .patch("/api/v1/users/me/preferences")
      .set("Cookie", ownerSession.Cookie)
      .send({ locale: "ko" })
      .expect(403);

    await request(app.getHttpServer())
      .patch("/api/v1/users/me/preferences")
      .set(ownerSession)
      .set("Origin", "https://unrelated.example")
      .send({ locale: "ko" })
      .expect(403);

    const refreshCookie1 = extractCookie(loginRes.headers["set-cookie"], "shiftly_refresh");
    const csrfCookie1 = extractCookie(loginRes.headers["set-cookie"], "shiftly_csrf");
    expect(refreshCookie1).toBeDefined();
    expect(csrfCookie1).toBeDefined();

    // Missing CSRF header must be blocked
    await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`shiftly_refresh=${refreshCookie1}`, `shiftly_csrf=${csrfCookie1}`])
      .expect(403);

    // Valid refresh rotates cookie
    const refreshRes = await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .set("Origin", "http://localhost:3000")
      .set("Cookie", [`shiftly_refresh=${refreshCookie1}`, `shiftly_csrf=${csrfCookie1}`])
      .set("x-csrf-token", csrfCookie1!)
      .expect(200);

    expect(refreshRes.body.data.accessToken).toBeUndefined();
    expect(refreshRes.body.data.refreshToken).toBeUndefined();
    const refreshedSession = sessionHeaders(refreshRes.headers["set-cookie"]);
    await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Cookie", refreshedSession.Cookie)
      .expect(200);
    const refreshCookie2 = extractCookie(refreshRes.headers["set-cookie"], "shiftly_refresh");
    const csrfCookie2 = extractCookie(refreshRes.headers["set-cookie"], "shiftly_csrf");
    expect(refreshCookie2).toBeDefined();
    expect(refreshCookie2).not.toBe(refreshCookie1);

    // Reusing rotated token triggers reuse detection and revokes family
    await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`shiftly_refresh=${refreshCookie1}`, `shiftly_csrf=${csrfCookie2}`])
      .set("x-csrf-token", csrfCookie2!)
      .expect(401);

    // Even the newer token in the same family is now revoked
    await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .set("Cookie", [`shiftly_refresh=${refreshCookie2}`, `shiftly_csrf=${csrfCookie2}`])
      .set("x-csrf-token", csrfCookie2!)
      .expect(401);
  });

  it("clears both HttpOnly cookies on logout and revokes the refresh session", async () => {
    const login = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ username: "owner", password: "OwnerPass123!" })
      .expect(200);
    const session = sessionHeaders(login.headers["set-cookie"]);
    const refresh = extractCookie(login.headers["set-cookie"], "shiftly_refresh");
    const cookies = `${session.Cookie}; shiftly_refresh=${refresh}`;
    const logout = await request(app.getHttpServer())
      .post("/api/v1/auth/logout")
      .set(session)
      .set("Cookie", cookies)
      .expect(200);

    expect(logout.headers["set-cookie"]).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^shiftly_access=;.*Expires=/i),
        expect.stringMatching(/^shiftly_refresh=;.*Expires=/i),
      ]),
    );
    await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .set(session)
      .set("Cookie", cookies)
      .expect(401);
  });

  it("provisions employees, enforces mandatory temp password change, and enforces RBAC", async () => {
    const createEmp1 = await request(app.getHttpServer())
      .post("/api/v1/employees")
      .set(ownerSession)
      .send({
        username: "kim_minji",
        fullName: "Kim Min-ji",
        hourlyWage: 12000,
        temporaryPassword: "TempPassword123!",
      })
      .expect(201);
    emp1Id = createEmp1.body.data.id;

    const createEmp2 = await request(app.getHttpServer())
      .post("/api/v1/employees")
      .set(ownerSession)
      .send({
        username: "lee_jun",
        email: "jun@shiftly.local",
        hourlyWage: 11000,
        temporaryPassword: "TempPassword123!",
      })
      .expect(201);

    expect(createEmp2.body.data).toMatchObject({
      username: "lee_jun",
      fullName: "lee_jun",
      email: "jun@shiftly.local",
      hourlyWage: 11000,
    });

    // Employee 1 logs in with temporary password
    const emp1Login = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ username: "kim_minji", password: "TempPassword123!" })
      .expect(200);
    expect(emp1Login.body.data.user.mustChangePassword).toBe(true);
    const tempSession = sessionHeaders(emp1Login.headers["set-cookie"]);

    // Blocked from business routes until password is changed
    await request(app.getHttpServer()).get("/api/v1/work-logs").set(tempSession).expect(403);

    // Allowed to change password
    const changePassRes = await request(app.getHttpServer())
      .post("/api/v1/auth/change-password")
      .set(tempSession)
      .send({
        currentPassword: "TempPassword123!",
        newPassword: "NewEmployeePass123!",
      })
      .expect(200);
    expect(changePassRes.body.data.user.mustChangePassword).toBe(false);
    emp1Session = sessionHeaders(changePassRes.headers["set-cookie"]);

    // Employee 2 setup
    const emp2Login = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ username: "lee_jun", password: "TempPassword123!" })
      .expect(200);
    const emp2Change = await request(app.getHttpServer())
      .post("/api/v1/auth/change-password")
      .set(sessionHeaders(emp2Login.headers["set-cookie"]))
      .send({
        currentPassword: "TempPassword123!",
        newPassword: "NewEmployeePass456!",
      })
      .expect(200);
    emp2Session = sessionHeaders(emp2Change.headers["set-cookie"]);

    // RBAC: Employee cannot access BO endpoints
    await request(app.getHttpServer()).get("/api/v1/employees").set(emp1Session).expect(403);
    await request(app.getHttpServer())
      .get("/api/v1/dashboard/summary")
      .set(emp1Session)
      .expect(403);
    await request(app.getHttpServer())
      .patch("/api/v1/settings")
      .set(emp1Session)
      .send({ name: "Hacked Name" })
      .expect(403);

    // Employee can update own language preference
    const prefRes = await request(app.getHttpServer())
      .patch("/api/v1/users/me/preferences")
      .set(emp1Session)
      .send({ locale: "ko" })
      .expect(200);
    expect(prefRes.body.data.locale).toBe("ko");
  });

  it("validates work logs, overnight shifts, overlaps, unlocked edit resets, and wage-rate changes", async () => {
    // Reject invalid break >= shift
    await request(app.getHttpServer())
      .post("/api/v1/work-logs")
      .set(emp1Session)
      .send({
        workDate: "2026-05-10",
        startTime: "10:00",
        endTime: "12:00",
        unpaidBreakMinutes: 120,
      })
      .expect(400);

    // Reject future work record
    await request(app.getHttpServer())
      .post("/api/v1/work-logs")
      .set(emp1Session)
      .send({
        workDate: "2099-05-10",
        startTime: "10:00",
        endTime: "14:00",
        unpaidBreakMinutes: 0,
      })
      .expect(400);

    // Prompt example: 15:30-22:30, 30m break => 390 min * 12,000 = 78,000 KRW
    const wl1 = await request(app.getHttpServer())
      .post("/api/v1/work-logs")
      .set(emp1Session)
      .send({
        workDate: "2026-05-10",
        startTime: "15:30",
        endTime: "22:30",
        unpaidBreakMinutes: 30,
        employeeNote: "Normal shift",
      })
      .expect(201);
    expect(wl1.body.data.workingMinutes).toBe(390);
    expect(wl1.body.data.estimatedBaseWage).toBe(78000);

    // Overnight shift: 22:00-03:00 on 2026-05-11 => 300 min * 12,000 = 60,000 KRW
    const wlOvernight = await request(app.getHttpServer())
      .post("/api/v1/work-logs")
      .set(emp1Session)
      .send({
        workDate: "2026-05-11",
        startTime: "22:00",
        endTime: "03:00",
        unpaidBreakMinutes: 0,
      })
      .expect(201);
    expect(wlOvernight.body.data.workingMinutes).toBe(300);
    expect(wlOvernight.body.data.estimatedBaseWage).toBe(60000);

    // Overlapping shift on 2026-05-12 02:30-06:00 rejected
    await request(app.getHttpServer())
      .post("/api/v1/work-logs")
      .set(emp1Session)
      .send({
        workDate: "2026-05-12",
        startTime: "02:30",
        endTime: "06:00",
        unpaidBreakMinutes: 0,
      })
      .expect(409);

    // Employee 2 cannot read or edit Employee 1's work log
    await request(app.getHttpServer())
      .get(`/api/v1/work-logs/${wl1.body.data.id}`)
      .set(emp2Session)
      .expect(403);

    // BO approves wl1
    await request(app.getHttpServer())
      .patch(`/api/v1/work-logs/${wl1.body.data.id}/review`)
      .set(ownerSession)
      .send({ decision: "APPROVE" })
      .expect(200);

    // Approval prevents employees from editing or deleting the work log.
    await request(app.getHttpServer())
      .patch(`/api/v1/work-logs/${wl1.body.data.id}`)
      .set(emp1Session)
      .send({ employeeNote: "Clarified note" })
      .expect(409);
    await request(app.getHttpServer())
      .delete(`/api/v1/work-logs/${wl1.body.data.id}`)
      .set(emp1Session)
      .expect(409);

    // The rejected requests leave the audit history unchanged.
    const auditsRes = await request(app.getHttpServer())
      .get(`/api/v1/work-logs/${wl1.body.data.id}/audits`)
      .set(emp1Session)
      .expect(200);
    expect(auditsRes.body.data.map((a: { action: string }) => a.action)).toEqual([
      "CREATED",
      "APPROVED",
    ]);

    // Wage rate change does not retroactively change existing May logs
    await request(app.getHttpServer())
      .post(`/api/v1/employees/${emp1Id}/wage-rates`)
      .set(ownerSession)
      .send({
        hourlyWage: 15000,
        effectiveFrom: "2026-05-20T00:00:00.000Z",
        note: "Mid-month raise",
      })
      .expect(201);

    const existingAfterRaise = await request(app.getHttpServer())
      .get(`/api/v1/work-logs/${wl1.body.data.id}`)
      .set(emp1Session)
      .expect(200);
    expect(existingAfterRaise.body.data.hourlyWageSnapshot).toBe(12000);
    expect(existingAfterRaise.body.data.estimatedBaseWage).toBe(78000);
  });

  it("enforces atomic & idempotent concurrent payroll finalization, locking, and mark-paid", async () => {
    // Unreviewed PENDING logs prevent finalization
    await request(app.getHttpServer())
      .post("/api/v1/payroll/finalize")
      .set(ownerSession)
      .send({ year: 2026, month: 5 })
      .expect(409);

    // Approve all May logs
    const mayLogs = await request(app.getHttpServer())
      .get("/api/v1/work-logs?from=2026-05-01&to=2026-05-31")
      .set(ownerSession)
      .expect(200);

    for (const log of mayLogs.body.data) {
      if (log.status !== "APPROVED") {
        await request(app.getHttpServer())
          .patch(`/api/v1/work-logs/${log.id}/review`)
          .set(ownerSession)
          .send({ decision: "APPROVE" })
          .expect(200);
      }
    }

    // Concurrent finalization requests must succeed atomically and idempotently without duplicates
    const [fin1, fin2] = await Promise.all([
      request(app.getHttpServer())
        .post("/api/v1/payroll/finalize")
        .set(ownerSession)
        .send({ year: 2026, month: 5 }),
      request(app.getHttpServer())
        .post("/api/v1/payroll/finalize")
        .set(ownerSession)
        .send({ year: 2026, month: 5 }),
    ]);

    expect(fin1.status).toBe(200);
    expect(fin2.status).toBe(200);
    expect(prisma.payrollItems).toHaveLength(1);
    expect(prisma.payrollItems[0]!.baseWageAmount).toBe(138000); // 78,000 + 60,000

    const payrollItemId = prisma.payrollItems[0]!.id;

    // Locked work logs cannot be edited or deleted; new logs cannot be added to finalized month
    const lockedLogId = mayLogs.body.data[0].id;
    await request(app.getHttpServer())
      .patch(`/api/v1/work-logs/${lockedLogId}`)
      .set(emp1Session)
      .send({ unpaidBreakMinutes: 15 })
      .expect(409);

    await request(app.getHttpServer())
      .delete(`/api/v1/work-logs/${lockedLogId}`)
      .set(emp1Session)
      .expect(409);

    await request(app.getHttpServer())
      .post("/api/v1/work-logs")
      .set(emp1Session)
      .send({
        workDate: "2026-05-25",
        startTime: "10:00",
        endTime: "14:00",
        unpaidBreakMinutes: 0,
      })
      .expect(409);

    // Employee 2 cannot view Employee 1's payroll detail
    await request(app.getHttpServer())
      .get(`/api/v1/payroll/${payrollItemId}`)
      .set(emp2Session)
      .expect(403);

    // BO marks payroll as paid; re-editing/re-marking is rejected
    const paidRes = await request(app.getHttpServer())
      .post(`/api/v1/payroll/${payrollItemId}/mark-paid`)
      .set(ownerSession)
      .send({ paymentNote: "Bank transfer completed" })
      .expect(200);
    expect(paidRes.body.data.paymentStatus).toBe("PAID");

    const employeeMonth = { year: 2026, month: 5, employeeId: emp1Id };
    const employeeSummary = await request(app.getHttpServer())
      .get("/api/v1/payroll/summary")
      .query(employeeMonth)
      .set(ownerSession)
      .expect(200);
    expect(employeeSummary.body.data.employees).toHaveLength(1);
    expect(employeeSummary.body.data.employees[0]).toMatchObject({
      employee: { id: emp1Id },
      totalWorkingDays: 2,
      estimatedTotalMinutes: 690,
      estimatedTotalBaseWage: 138000,
      finalizedItem: { id: payrollItemId, paymentStatus: "PAID", baseWageAmount: 138000 },
    });
    await request(app.getHttpServer())
      .get("/api/v1/payroll/summary")
      .query(employeeMonth)
      .set(emp2Session)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/payroll/${payrollItemId}/mark-paid`)
      .set(ownerSession)
      .send({ paymentNote: "Attempted modification" })
      .expect(409);

    // BO dashboard summary & statistics succeed
    await request(app.getHttpServer())
      .get("/api/v1/dashboard/summary")
      .set(ownerSession)
      .expect(200);
    await request(app.getHttpServer())
      .get("/api/v1/dashboard/statistics?months=6")
      .set(ownerSession)
      .expect(200);
  });

  it("immediately blocks deactivated employees with reason, allows reactivation, and deletes safely", async () => {
    const deactivatedRes = await request(app.getHttpServer())
      .patch(`/api/v1/employees/${emp1Id}/status`)
      .set(ownerSession)
      .send({ isActive: false, reason: "Extended medical leave" })
      .expect(200);
    expect(deactivatedRes.body.data.isActive).toBe(false);
    expect(deactivatedRes.body.data.deactivationReason).toBe("Extended medical leave");

    const blockedMeRes = await request(app.getHttpServer())
      .get("/api/v1/users/me")
      .set(emp1Session)
      .expect(403);
    expect(blockedMeRes.body).toMatchObject({
      code: "ACCOUNT_DEACTIVATED",
      details: { reason: "Extended medical leave" },
    });

    const blockedLoginRes = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ username: "kim_minji", password: "NewEmployeePass123!" })
      .expect(403);
    expect(blockedLoginRes.body).toMatchObject({
      code: "ACCOUNT_DEACTIVATED",
      details: { reason: "Extended medical leave" },
    });

    // Reactivating clears reason and restores login
    const reactivatedRes = await request(app.getHttpServer())
      .patch(`/api/v1/employees/${emp1Id}/status`)
      .set(ownerSession)
      .send({ isActive: true })
      .expect(200);
    expect(reactivatedRes.body.data.isActive).toBe(true);
    expect(reactivatedRes.body.data.deactivationReason).toBeNull();

    await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ username: "kim_minji", password: "NewEmployeePass123!" })
      .expect(200);

    // Permanent delete is rejected for employee with finalized payroll records
    const deleteBlocked = await request(app.getHttpServer())
      .delete(`/api/v1/employees/${emp1Id}`)
      .set(ownerSession)
      .expect(409);
    expect(deleteBlocked.body.code).toBe("EMPLOYEE_HAS_PAYROLL_RECORDS");

    // Permanent delete succeeds for employee without payroll records
    const tempEmp = await request(app.getHttpServer())
      .post("/api/v1/employees")
      .set(ownerSession)
      .send({
        username: "temp_staff",
        fullName: "Temp Staff",
        hourlyWage: 11000,
        temporaryPassword: "TempPassword123!",
      })
      .expect(201);
    const tempId = tempEmp.body.data.id;

    await request(app.getHttpServer())
      .delete(`/api/v1/employees/${tempId}`)
      .set(ownerSession)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/employees/${tempId}`)
      .set(ownerSession)
      .expect(404);
  });
});
