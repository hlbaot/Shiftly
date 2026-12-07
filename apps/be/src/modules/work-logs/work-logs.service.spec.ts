import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import { UserRole } from "@shiftly/shared";
import { WorkLogsService } from "./work-logs.service";

describe("WorkLogsService", () => {
  const employeeActor = {
    id: "emp-1",
    username: "kim",
    email: null,
    fullName: "Kim",
    phone: null,
    role: UserRole.EMPLOYEE,
    isActive: true,
    mustChangePassword: false,
    locale: "en" as const,
    hourlyWage: 12000,
  };

  it("calculates 390 minutes and 78,000 KRW for 15:30-22:30 with 30m break", async () => {
    const createMock = jest.fn().mockImplementation(({ data }) => ({
      id: "wl-1",
      ...data,
      createdAt: new Date(),
      updatedAt: new Date(),
      reviewedById: null,
      reviewedAt: null,
      reviewerNote: null,
      payrollItemId: null,
      user: { id: "emp-1", username: "kim", fullName: "Kim" },
    }));

    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: "emp-1",
          role: "EMPLOYEE",
          isActive: true,
          hourlyWage: 12000,
        }),
      },
      payrollPeriod: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      workLog: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: createMock,
      },
      wageChangeLog: {
        findFirst: jest.fn().mockResolvedValue({ newWage: 12000 }),
      },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>): Promise<unknown> =>
        cb(prisma),
      ),
      workLogHistory: { create: jest.fn() },
    };

    const service = new WorkLogsService(prisma as never);
    const result = await service.createWorkLog(employeeActor, {
      workDate: "2026-05-15",
      startTime: "15:30",
      endTime: "22:30",
      unpaidBreakMinutes: 30,
      employeeNote: "Evening shift",
    });

    expect(result.workingMinutes).toBe(390);
    expect(result.hourlyWageSnapshot).toBe(12000);
    expect(result.estimatedBaseWage).toBe(78000);
    expect(result.status).toBe("PENDING");
  });

  it("rejects overlapping work logs", async () => {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: "emp-1",
          role: "EMPLOYEE",
          isActive: true,
          hourlyWage: 12000,
        }),
      },
      payrollPeriod: { findUnique: jest.fn().mockResolvedValue(null) },
      workLog: { findFirst: jest.fn().mockResolvedValue({ id: "existing" }) },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>): Promise<unknown> =>
        cb(prisma),
      ),
    };

    const service = new WorkLogsService(prisma as never);
    await expect(
      service.createWorkLog(employeeActor, {
        workDate: "2026-05-15",
        startTime: "16:00",
        endTime: "20:00",
        unpaidBreakMinutes: 0,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it("rejects shifts that have not finished yet", async () => {
    const prisma = {
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>): Promise<unknown> =>
        cb(prisma),
      ),
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: "emp-1",
          role: "EMPLOYEE",
          isActive: true,
          hourlyWage: 12000,
        }),
      },
    };

    const service = new WorkLogsService(prisma as never);
    await expect(
      service.createWorkLog(employeeActor, {
        workDate: "2099-01-01",
        startTime: "09:00",
        endTime: "12:00",
        unpaidBreakMinutes: 0,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it("lets the owner create a finished work record for an employee", async () => {
    const createMock = jest.fn().mockImplementation(({ data }) => ({
      id: "wl-owner",
      ...data,
      createdAt: new Date(),
      updatedAt: new Date(),
      reviewedById: null,
      reviewedAt: null,
      reviewerNote: null,
      payrollItemId: null,
      user: { id: "emp-1", username: "kim", fullName: "Kim" },
    }));

    const prisma = {
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>): Promise<unknown> =>
        cb(prisma),
      ),
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: "emp-1",
          role: "EMPLOYEE",
          isActive: true,
          hourlyWage: 12000,
        }),
      },
      payrollPeriod: { findUnique: jest.fn().mockResolvedValue(null) },
      workLog: { findFirst: jest.fn().mockResolvedValue(null), create: createMock },
      wageChangeLog: { findFirst: jest.fn().mockResolvedValue({ newWage: 12000 }) },
      workLogHistory: { create: jest.fn() },
    };

    const ownerActor = {
      ...employeeActor,
      id: "owner-1",
      role: UserRole.BUSINESS_OWNER,
      hourlyWage: null,
    };
    const service = new WorkLogsService(prisma as never);
    await service.createWorkLog(ownerActor, {
      userId: "emp-1",
      workDate: "2026-05-15",
      startTime: "09:00",
      endTime: "12:00",
      unpaidBreakMinutes: 0,
    });

    expect(createMock.mock.calls[0][0].data.userId).toBe("emp-1");
    expect(createMock.mock.calls[0][0].data.workingMinutes).toBe(180);
    expect(createMock.mock.calls[0][0].data.status).toBe("APPROVED");
    expect(createMock.mock.calls[0][0].data.reviewedById).toBe("owner-1");
  });

  it("resets a correction-requested work log to PENDING when edited by employee", async () => {
    const updateMock = jest.fn().mockImplementation(({ data }) => ({
      id: "wl-1",
      userId: "emp-1",
      workDate: data.workDate,
      startAt: data.startAt,
      endAt: data.endAt,
      unpaidBreakMinutes: data.unpaidBreakMinutes,
      workingMinutes: data.workingMinutes,
      hourlyWageSnapshot: data.hourlyWageSnapshot,
      estimatedBaseWage: data.estimatedBaseWage,
      status: data.status,
      isLocked: false,
      payrollItemId: null,
      employeeNote: data.employeeNote,
      reviewerNote: null,
      reviewedById: null,
      reviewedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));

    const existing = {
      id: "wl-1",
      userId: "emp-1",
      workDate: new Date(Date.UTC(2026, 4, 15)),
      startAt: new Date("2026-05-15T06:30:00.000Z"),
      endAt: new Date("2026-05-15T13:30:00.000Z"),
      unpaidBreakMinutes: 30,
      workingMinutes: 390,
      hourlyWageSnapshot: 12000,
      estimatedBaseWage: 78000,
      status: "CORRECTION_REQUESTED",
      isLocked: false,
      payrollItemId: null,
      employeeNote: null,
      reviewerNote: null,
      reviewedById: "owner-1",
      reviewedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const prisma = {
      workLog: {
        findUnique: jest.fn().mockResolvedValue(existing),
        findFirst: jest.fn().mockResolvedValue(null),
        update: updateMock,
      },
      payrollPeriod: { findUnique: jest.fn().mockResolvedValue(null) },
      user: { findUniqueOrThrow: jest.fn().mockResolvedValue({ id: "emp-1", hourlyWage: 12000 }) },
      wageChangeLog: { findFirst: jest.fn().mockResolvedValue({ newWage: 12000 }) },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>): Promise<unknown> =>
        cb(prisma),
      ),
      workLogHistory: { create: jest.fn() },
    };

    const service = new WorkLogsService(prisma as never);
    const updated = await service.updateWorkLog(employeeActor, "wl-1", {
      unpaidBreakMinutes: 45,
    });

    expect(updated.status).toBe("PENDING");
    expect(updated.workingMinutes).toBe(375);
  });

  it("prevents employee from reading another employee's work log", async () => {
    const prisma = {
      workLog: {
        findUnique: jest.fn().mockResolvedValue({
          id: "wl-2",
          userId: "emp-2",
        }),
      },
    };

    const service = new WorkLogsService(prisma as never);
    await expect(service.getWorkLogById(employeeActor, "wl-2")).rejects.toThrow(ForbiddenException);
  });
});
