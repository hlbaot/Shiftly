import { ConflictException } from "@nestjs/common";
import { PayrollItemPaymentStatus, PayrollPeriodStatus } from "@prisma/client";
import { PayrollService } from "./payroll.service";

describe("PayrollService", () => {
  it("blocks finalization if unreviewed work logs remain", async () => {
    const prisma = {
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          payrollPeriod: { findUnique: jest.fn().mockResolvedValue(null) },
          workLog: { count: jest.fn().mockResolvedValue(2) },
        }),
      ),
    };

    const service = new PayrollService(prisma as never);
    await expect(service.finalizePayroll("owner-1", { year: 2026, month: 5 })).rejects.toThrow(
      ConflictException,
    );
  });

  it("returns already-finalized period idempotently", async () => {
    const period = {
      id: "pp-1",
      year: 2026,
      month: 5,
      status: PayrollPeriodStatus.FINALIZED,
    };
    const items = [{ id: "pi-1", userId: "emp-1", baseWageAmount: 78000 }];

    const prisma = {
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          payrollPeriod: { findUnique: jest.fn().mockResolvedValue(period) },
          payrollItem: { findMany: jest.fn().mockResolvedValue(items) },
        }),
      ),
    };

    const service = new PayrollService(prisma as never);
    const result = await service.finalizePayroll("owner-1", { year: 2026, month: 5 });

    expect(result.idempotent).toBe(true);
    expect(result.period.id).toBe("pp-1");
    expect(result.items).toHaveLength(1);
  });

  it("prevents re-editing an already PAID payroll record", async () => {
    const prisma = {
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          payrollItem: {
            findUnique: jest.fn().mockResolvedValue({
              id: "pi-1",
              paymentStatus: PayrollItemPaymentStatus.PAID,
            }),
          },
        }),
      ),
    };

    const service = new PayrollService(prisma as never);
    await expect(service.markPaid("owner-1", "pi-1", { paymentNote: "Edit" })).rejects.toThrow(
      ConflictException,
    );
  });

  it("finalizes a single employee without locking the entire month while other employees remain open", async () => {
    const createItem = jest.fn().mockResolvedValue({
      id: "pi-emp-1",
      payrollPeriodId: "pp-1",
      userId: "emp-1",
      year: 2026,
      month: 12,
      totalWorkingMinutes: 510,
      totalWorkingDays: 1,
      baseWageAmount: 102000,
      paymentStatus: PayrollItemPaymentStatus.FINALIZED,
    });
    const updateManyLogs = jest.fn().mockResolvedValue({ count: 1 });
    const updatePeriod = jest.fn();

    const prisma = {
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          payrollPeriod: {
            findUnique: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({
              id: "pp-1",
              year: 2026,
              month: 12,
              status: PayrollPeriodStatus.OPEN,
            }),
            update: updatePeriod,
          },
          payrollItem: {
            findUnique: jest.fn().mockResolvedValue(null),
            create: createItem,
          },
          workLog: {
            count: jest
              .fn()
              .mockResolvedValueOnce(0) // unreviewed for emp-1
              .mockResolvedValueOnce(1), // remaining unlocked logs for other employees
            findMany: jest.fn().mockResolvedValue([
              {
                id: "wl-1",
                userId: "emp-1",
                workDate: new Date(Date.UTC(2026, 11, 6)),
                workingMinutes: 510,
                hourlyWageSnapshot: 12000,
              },
            ]),
            updateMany: updateManyLogs,
          },
        }),
      ),
    };

    const service = new PayrollService(prisma as never);
    const result = await service.finalizePayroll("owner-1", {
      year: 2026,
      month: 12,
      employeeId: "emp-1",
    });

    expect(result.idempotent).toBe(false);
    expect(result.items).toHaveLength(1);
    expect(result.period.status).toBe(PayrollPeriodStatus.OPEN);
    expect(updateManyLogs).toHaveBeenCalledWith({
      where: { id: { in: ["wl-1"] } },
      data: { isLocked: true, payrollItemId: "pi-emp-1" },
    });
    expect(updatePeriod).not.toHaveBeenCalled();
  });
});
