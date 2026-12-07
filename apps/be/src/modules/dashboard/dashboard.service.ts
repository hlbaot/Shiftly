import { Injectable } from "@nestjs/common";
import { PayrollItemPaymentStatus, UserRole, WorkLogStatus } from "@prisma/client";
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

    const [activeEmployeesCount, monthLogs, pendingReviewsCount] = await Promise.all([
      this.prisma.user.count({
        where: { role: UserRole.EMPLOYEE, ownerId, isActive: true },
      }),
      this.prisma.workLog.findMany({
        where: {
          workDate: { gte: startDate, lte: endDate },
          user: { ownerId },
        },
        select: {
          userId: true,
          workingMinutes: true,
          hourlyWageSnapshot: true,
          status: true,
        },
      }),
      this.prisma.workLog.count({
        where: {
          user: { ownerId },
          status: { in: [WorkLogStatus.PENDING, WorkLogStatus.CORRECTION_REQUESTED] },
        },
      }),
    ]);

    const approvedWorkingMinutes = monthLogs
      .filter((l) => l.status === WorkLogStatus.APPROVED)
      .reduce((sum, l) => sum + l.workingMinutes, 0);

    const pendingWorkingMinutes = monthLogs
      .filter((l) => l.status !== WorkLogStatus.APPROVED)
      .reduce((sum, l) => sum + l.workingMinutes, 0);

    const totalWorkingMinutes = approvedWorkingMinutes + pendingWorkingMinutes;
    const estimatedMonthlyPayrollKrw = aggregateMultiEmployeeBaseWageKrw(monthLogs);

    return {
      year,
      month,
      activeEmployeesCount,
      totalWorkingMinutes,
      totalWorkingHours: Number((totalWorkingMinutes / 60).toFixed(2)),
      approvedWorkingMinutes,
      pendingWorkingMinutes,
      estimatedMonthlyPayrollKrw,
      pendingReviewsCount,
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

    const [logs, payrollItems] = await Promise.all([
      this.prisma.workLog.findMany({
        where: {
          workDate: { gte: firstRange.startDate, lte: lastRange.endDate },
          user: { ownerId },
        },
        include: {
          user: { select: { id: true, username: true, fullName: true } },
        },
      }),
      this.prisma.payrollItem.findMany({
        where: {
          user: { ownerId },
          OR: targetMonths.map((m) => ({ year: m.year, month: m.month })),
        },
      }),
    ]);

    const monthlyTrends = targetMonths.map(({ year, month }) => {
      const monthLogs = logs.filter(
        (l) => l.workDate.getUTCFullYear() === year && l.workDate.getUTCMonth() + 1 === month,
      );
      const monthItems = payrollItems.filter((i) => i.year === year && i.month === month);

      const totalWorkingMinutes = monthLogs.reduce((sum, l) => sum + l.workingMinutes, 0);
      const estimatedBaseWage = aggregateMultiEmployeeBaseWageKrw(monthLogs);
      const finalizedBaseWage = monthItems.reduce((sum, i) => sum + i.baseWageAmount, 0);
      const paidBaseWage = monthItems
        .filter((i) => i.paymentStatus === PayrollItemPaymentStatus.PAID)
        .reduce((sum, i) => sum + i.baseWageAmount, 0);

      return {
        year,
        month,
        totalWorkingMinutes,
        totalWorkingHours: Number((totalWorkingMinutes / 60).toFixed(2)),
        estimatedBaseWage,
        finalizedBaseWage,
        paidBaseWage,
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
