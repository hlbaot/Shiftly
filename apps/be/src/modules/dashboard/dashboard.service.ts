import { Injectable } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import {
  aggregateMonthlyBaseWageKrw,
  aggregateMultiEmployeeBaseWageKrw,
} from "../../common/utils/money.util";
import { getCurrentKstYearMonth, getMonthDateRangeUtc } from "../../common/utils/time.util";
import { PrismaService } from "../../database/prisma.service";
import { DashboardStatisticsQueryDto } from "./dto/dashboard.dto";

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary(ownerId: string) {
    const { year, month } = getCurrentKstYearMonth();
    const { startDate, endDate } = getMonthDateRangeUtc(year, month);

    const [activeEmployeesCount, monthLogs] = await Promise.all([
      this.prisma.user.count({
        where: { role: UserRole.EMPLOYEE, ownerId, isActive: true, deletedAt: null },
      }),
      this.prisma.workLog.findMany({
        where: {
          workDate: { gte: startDate, lte: endDate },
          user: { ownerId, deletedAt: null },
        },
        select: {
          userId: true,
          workingMinutes: true,
          hourlyWageSnapshot: true,
        },
      }),
    ]);

    const totalWorkingMinutes = monthLogs.reduce((sum, l) => sum + l.workingMinutes, 0);
    const estimatedMonthlyPayrollKrw = aggregateMultiEmployeeBaseWageKrw(monthLogs);

    return {
      year,
      month,
      activeEmployeesCount,
      totalWorkingMinutes,
      totalWorkingHours: Number((totalWorkingMinutes / 60).toFixed(2)),
      estimatedMonthlyPayrollKrw,
    };
  }

  async getStatistics(ownerId: string, query: DashboardStatisticsQueryDto) {
    const monthsCount = query.months ?? 6;
    const current = getCurrentKstYearMonth();

    const targetMonths: Array<{ year: number; month: number }> = [];
    for (let offset = monthsCount - 1; offset >= 0; offset -= 1) {
      const date = new Date(Date.UTC(current.year, current.month - 1 - offset, 1));
      targetMonths.push({
        year: date.getUTCFullYear(),
        month: date.getUTCMonth() + 1,
      });
    }

    const firstRange = getMonthDateRangeUtc(targetMonths[0]!.year, targetMonths[0]!.month);
    const lastRange = getMonthDateRangeUtc(current.year, current.month);

    const logs = await this.prisma.workLog.findMany({
      where: {
        workDate: { gte: firstRange.startDate, lte: lastRange.endDate },
        user: { ownerId, deletedAt: null },
      },
      include: {
        user: { select: { id: true, username: true, fullName: true } },
      },
    });

    const monthlyTrends = targetMonths.map(({ year, month }) => {
      const monthLogs = logs.filter(
        (l) => l.workDate.getUTCFullYear() === year && l.workDate.getUTCMonth() + 1 === month,
      );

      const totalWorkingMinutes = monthLogs.reduce((sum, l) => sum + l.workingMinutes, 0);
      const estimatedBaseWage = aggregateMultiEmployeeBaseWageKrw(monthLogs);

      return {
        year,
        month,
        totalWorkingMinutes,
        totalWorkingHours: Number((totalWorkingMinutes / 60).toFixed(2)),
        estimatedBaseWage,
      };
    });

    const currentMonthLogs = logs.filter(
      (l) =>
        l.workDate.getUTCFullYear() === current.year &&
        l.workDate.getUTCMonth() + 1 === current.month,
    );

    const employeeMap = new Map<
      string,
      {
        employee: { id: string; username: string; fullName: string };
        logs: typeof currentMonthLogs;
      }
    >();

    for (const log of currentMonthLogs) {
      const entry = employeeMap.get(log.userId);
      if (entry) {
        entry.logs.push(log);
      } else {
        employeeMap.set(log.userId, { employee: log.user, logs: [log] });
      }
    }

    const employeeSummaries = Array.from(employeeMap.values()).map((entry) => {
      const totalWorkingMinutes = entry.logs.reduce((sum, l) => sum + l.workingMinutes, 0);
      return {
        employee: entry.employee,
        totalWorkingMinutes,
        totalWorkingHours: Number((totalWorkingMinutes / 60).toFixed(2)),
        estimatedBaseWage: aggregateMonthlyBaseWageKrw(entry.logs),
      };
    });

    return {
      monthlyTrends,
      currentMonth: current,
      employeeSummaries,
    };
  }
}
