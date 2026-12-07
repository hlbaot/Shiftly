import { UserRole } from "@shiftly/shared";
import { PayrollService } from "./payroll.service";

describe("PayrollService", () => {
  it("computes monthly owner summary directly from work logs using BigInt half-up", async () => {
    const prisma = {
      user: {
        findMany: jest.fn().mockResolvedValue([
          { id: "emp-1", username: "nv1", fullName: "NV 1", hourlyWage: 10000, isActive: true },
        ]),
      },
      workLog: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: "wl-1",
            userId: "emp-1",
            workDate: new Date(Date.UTC(2026, 11, 6)),
            workingMinutes: 480,
            hourlyWageSnapshot: 10000,
            estimatedBaseWage: 80000,
          },
        ]),
      },
    };

    const service = new PayrollService(prisma as never);
    const result = await service.getSummary(
      { id: "owner-1", role: UserRole.MANAGER } as never,
      { year: 2026, month: 12 },
    );

    expect(result.year).toBe(2026);
    expect(result.month).toBe(12);
    expect(result.estimatedTotalMinutes).toBe(480);
    expect(result.estimatedTotalBaseWage).toBe(80000);
  });

  it("groups automatic monthly history in descending order", async () => {
    const prisma = {
      workLog: {
        findMany: jest.fn().mockResolvedValue([
          {
            userId: "emp-1",
            workDate: new Date(Date.UTC(2026, 11, 2)),
            workingMinutes: 300,
            hourlyWageSnapshot: 10000,
          },
          {
            userId: "emp-1",
            workDate: new Date(Date.UTC(2026, 10, 20)),
            workingMinutes: 480,
            hourlyWageSnapshot: 10000,
          },
        ]),
      },
    };

    const service = new PayrollService(prisma as never);
    const months = await service.getMonthlyHistory({
      id: "owner-1",
      role: UserRole.MANAGER,
    } as never);

    expect(months).toHaveLength(2);
    expect(months[0]).toMatchObject({ year: 2026, month: 12, totalBaseWage: 50000 });
    expect(months[1]).toMatchObject({ year: 2026, month: 11, totalBaseWage: 80000 });
  });
});
