import { ConflictException } from "@nestjs/common";
import { EmployeesService } from "./employees.service";

describe("EmployeesService", () => {
  it("creates employee with initial wage rate history and mustChangePassword=true", async () => {
    const wageCreate = jest.fn().mockResolvedValue({ id: "w1" });
    const userCreate = jest.fn().mockResolvedValue({
      id: "e1",
      username: "park",
      email: null,
      fullName: "Park",
      phone: null,
      role: "EMPLOYEE",
      hourlyWage: 12000,
      isActive: true,
      mustChangePassword: true,
      locale: "en",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          user: { create: userCreate },
          wageChangeLog: { create: wageCreate },
        }),
      ),
    };

    const service = new EmployeesService(prisma as never);
    const created = await service.createEmployee("owner-1", {
      username: "Park",
      fullName: "Park",
      hourlyWage: 12000,
      temporaryPassword: "TempPassword123!",
    });

    expect(created.username).toBe("park");
    expect(created.mustChangePassword).toBe(true);
    expect(wageCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "e1",
        changedById: "owner-1",
        previousWage: null,
        newWage: 12000,
      }),
    });
  });

  it("rejects duplicate username on creation", async () => {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ id: "existing" }),
      },
    };

    const service = new EmployeesService(prisma as never);
    await expect(
      service.createEmployee("owner-1", {
        username: "park",
        fullName: "Park",
        hourlyWage: 12000,
        temporaryPassword: "TempPassword123!",
      }),
    ).rejects.toThrow(ConflictException);
  });

  it("revokes active refresh tokens and stores reason when deactivating an employee", async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const userUpdate = jest
      .fn()
      .mockResolvedValue({ id: "e1", isActive: false, deactivationReason: "Medical leave" });
    const prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue({ id: "e1", role: "EMPLOYEE" }),
      },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          user: { update: userUpdate },
          refreshToken: { updateMany },
        }),
      ),
    };

    const service = new EmployeesService(prisma as never);
    await service.updateStatus("e1", { isActive: false, reason: "  Medical leave  " });
    expect(userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "e1" },
        data: expect.objectContaining({
          isActive: false,
          deactivationReason: "Medical leave",
          deactivatedAt: expect.any(Date),
        }),
      }),
    );
    expect(updateMany).toHaveBeenCalledWith({
      where: { userId: "e1", revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it("clears deactivation reason when re-activating an employee", async () => {
    const userUpdate = jest.fn().mockResolvedValue({ id: "e1", isActive: true, deactivationReason: null });
    const prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue({ id: "e1", role: "EMPLOYEE" }),
      },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          user: { update: userUpdate },
          refreshToken: { updateMany: jest.fn() },
        }),
      ),
    };

    const service = new EmployeesService(prisma as never);
    await service.updateStatus("e1", { isActive: true });
    expect(userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          isActive: true,
          deactivationReason: null,
          deactivatedAt: null,
        },
      }),
    );
  });

  it("soft deletes employee and revokes refresh tokens while preserving records", async () => {
    const userUpdate = jest.fn().mockResolvedValue({ id: "e1" });
    const refreshTokenUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
    const prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue({ id: "e1", role: "EMPLOYEE" }),
      },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          user: { update: userUpdate },
          refreshToken: { updateMany: refreshTokenUpdateMany },
        }),
      ),
    };

    const service = new EmployeesService(prisma as never);
    const result = await service.deleteEmployee("e1");
    expect(result).toEqual({ id: "e1", deleted: true });
    expect(userUpdate).toHaveBeenCalledWith({
      where: { id: "e1" },
      data: {
        deletedAt: expect.any(Date),
        isActive: false,
      },
    });
    expect(refreshTokenUpdateMany).toHaveBeenCalledWith({
      where: { userId: "e1", revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it("schedules a future wage rate at KST midnight without changing current hourlyWage or past logs", async () => {
    const wageCreate = jest.fn().mockImplementation(({ data }) => ({ id: "w2", ...data }));
    const userUpdate = jest.fn();

    const prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: "e1",
          role: "EMPLOYEE",
          hourlyWage: 10000,
        }),
      },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          wageChangeLog: { create: wageCreate },
          user: { update: userUpdate },
        }),
      ),
    };

    const service = new EmployeesService(prisma as never);
    const created = await service.addWageRate("owner-1", "e1", {
      hourlyWage: 12000,
      effectiveFrom: "2099-01-01",
      note: "Next month raise",
    });

    expect(created.previousWage).toBe(10000);
    expect(created.newWage).toBe(12000);
    expect(created.effectiveFrom.toISOString()).toBe("2098-12-31T15:00:00.000Z");
    expect(userUpdate).not.toHaveBeenCalled();
  });
});
