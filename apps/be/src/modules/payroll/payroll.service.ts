import { Injectable } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { AuthenticatedUser } from "../../common/decorators/current-user.decorator";
import {
  aggregateMonthlyBaseWageKrw,
  aggregateMultiEmployeeBaseWageKrw,
} from "../../common/utils/money.util";
import {
  formatDateOnlyUtc,
  getCurrentKstYearMonth,
  getMonthDateRangeUtc,
} from "../../common/utils/time.util";
import { PrismaService } from "../../database/prisma.service";
import { PayrollSummaryQueryDto } from "./dto/payroll.dto";

@Injectable()
export class PayrollService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary(actor: AuthenticatedUser, query: PayrollSummaryQueryDto) {
    const current = getCurrentKstYearMonth();
    const year = query.year ?? current.year;
    const month = query.month ?? current.month;
    const { startDate, endDate } = getMonthDateRangeUtc(year, month);

    if (actor.role === UserRole.EMPLOYEE) {
      const [employee, logs] = await Promise.all([
        this.prisma.user.findUniqueOrThrow({
          where: { id: actor.id },
          select: { id: true, username: true, fullName: true, hourlyWage: true, isActive: true },
        }),
        this.prisma.workLog.findMany({
          where: {
            userId: actor.id,
            workDate: { gte: startDate, lte: endDate },
          },
          orderBy: [{ workDate: "asc" }, { startAt: "asc" }],
        }),
      ]);

      const totalWorkingMinutes = logs.reduce((sum, l) => sum + l.workingMinutes, 0);
      const totalWorkingDays = new Set(logs.map((l) => formatDateOnlyUtc(l.workDate))).size;
      const estimatedTotalBaseWage = aggregateMonthlyBaseWageKrw(logs);

      const dailyMap = new Map<
        string,
        {
          workDate: string;
          workingMinutes: number;
          baseWage: number;
          shiftsCount: number;
        }
      >();
      for (const log of logs) {
        const key = formatDateOnlyUtc(log.workDate);
        const existing = dailyMap.get(key);
        if (existing) {
          existing.workingMinutes += log.workingMinutes;
          existing.baseWage += log.estimatedBaseWage;
          existing.shiftsCount += 1;
        } else {
          dailyMap.set(key, {
            workDate: key,
            workingMinutes: log.workingMinutes,
            baseWage: log.estimatedBaseWage,
            shiftsCount: 1,
          });
        }
      }

      return {
        year,
        month,
        employee,
        estimatedTotalMinutes: totalWorkingMinutes,
        estimatedTotalBaseWage,
        totalWorkingDays,
        dailyBreakdown: Array.from(dailyMap.values()),
      };
    }

    const ownerId = actor.id;
    const [employees, logs] = await Promise.all([
      this.prisma.user.findMany({
        where: { role: UserRole.EMPLOYEE, ownerId, deletedAt: null },
        select: { id: true, username: true, fullName: true, hourlyWage: true, isActive: true },
        orderBy: [{ isActive: "desc" }, { fullName: "asc" }],
      }),
      this.prisma.workLog.findMany({
        where: {
          workDate: { gte: startDate, lte: endDate },
          user: { ownerId, deletedAt: null },
        },
        orderBy: [{ workDate: "asc" }, { startAt: "asc" }],
      }),
    ]);

    const logsByUser = new Map<string, typeof logs>();
    for (const log of logs) {
      const list = logsByUser.get(log.userId);
      if (list) {
        list.push(log);
      } else {
        logsByUser.set(log.userId, [log]);
      }
    }

    const employeeSummaries = employees.map((emp) => {
      const empLogs = logsByUser.get(emp.id) ?? [];
      const empMinutes = empLogs.reduce((sum, l) => sum + l.workingMinutes, 0);
      const empDays = new Set(empLogs.map((l) => formatDateOnlyUtc(l.workDate))).size;
      const empWage = aggregateMonthlyBaseWageKrw(empLogs);

      return {
        employee: emp,
        estimatedTotalMinutes: empMinutes,
        estimatedTotalBaseWage: empWage,
        totalWorkingDays: empDays,
        shiftCount: empLogs.length,
      };
    });

    const estimatedTotalMinutes = employeeSummaries.reduce(
      (sum, e) => sum + e.estimatedTotalMinutes,
      0,
    );
    const estimatedTotalBaseWage = employeeSummaries.reduce(
      (sum, e) => sum + e.estimatedTotalBaseWage,
      0,
    );

    return {
      year,
      month,
      estimatedTotalMinutes,
      estimatedTotalBaseWage,
      employees: employeeSummaries,
    };
  }

  async getMonthlyHistory(actor: AuthenticatedUser) {
    const logs = await this.prisma.workLog.findMany({
      where:
        actor.role === UserRole.EMPLOYEE
          ? { userId: actor.id }
          : { user: { ownerId: actor.id } },
      select: {
        userId: true,
        workDate: true,
        workingMinutes: true,
        hourlyWageSnapshot: true,
      },
      orderBy: [{ workDate: "desc" }],
    });

    const byMonth = new Map<
      string,
      {
        year: number;
        month: number;
        logs: typeof logs;
      }
    >();

    for (const log of logs) {
      const year = log.workDate.getUTCFullYear();
      const month = log.workDate.getUTCMonth() + 1;
      const key = `${year}-${String(month).padStart(2, "0")}`;
      const bucket = byMonth.get(key);
      if (bucket) {
        bucket.logs.push(log);
      } else {
        byMonth.set(key, { year, month, logs: [log] });
      }
    }

    return Array.from(byMonth.values())
      .sort((a, b) => b.year - a.year || b.month - a.month)
      .map(({ year, month, logs: monthLogs }) => {
        const totalWorkingMinutes = monthLogs.reduce((sum, l) => sum + l.workingMinutes, 0);
        const employeeCount = new Set(monthLogs.map((l) => l.userId)).size;
        const totalWorkingDays = new Set(monthLogs.map((l) => formatDateOnlyUtc(l.workDate))).size;
        const totalBaseWage =
          actor.role === UserRole.EMPLOYEE
            ? aggregateMonthlyBaseWageKrw(monthLogs)
            : aggregateMultiEmployeeBaseWageKrw(monthLogs);

        return {
          year,
          month,
          employeeCount,
          totalWorkingDays,
          totalWorkingMinutes,
          totalBaseWage,
        };
      });
  }
}
