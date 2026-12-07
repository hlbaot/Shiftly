import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  PayrollItemPaymentStatus,
  PayrollPeriodStatus,
  Prisma,
  WorkLogStatus,
} from "@prisma/client";
import { UserRole } from "@shiftly/shared";
import type { AuthenticatedUser } from "../../common/decorators/current-user.decorator";
import { buildPaginationMeta } from "../../common/dto/pagination-query.dto";
import { aggregateMonthlyBaseWageKrw } from "../../common/utils/money.util";
import {
  formatDateOnlyUtc,
  getCurrentKstYearMonth,
  getMonthDateRangeUtc,
} from "../../common/utils/time.util";
import { PrismaService } from "../../database/prisma.service";
import {
  FinalizePayrollDto,
  ListPayrollQueryDto,
  MarkPayrollPaidDto,
  PayrollSummaryQueryDto,
} from "./dto/payroll.dto";

const COMPLIANCE_NOTICE =
  "Base wage calculation only (Working minutes / 60 * Hourly wage). Does not include Korean statutory premiums, weekly holiday allowance, taxes, or social insurance deductions.";

@Injectable()
export class PayrollService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary(actor: AuthenticatedUser, query: PayrollSummaryQueryDto) {
    if (actor.role === UserRole.EMPLOYEE && query.employeeId && query.employeeId !== actor.id) {
      throw new ForbiddenException({
        code: "FORBIDDEN_EMPLOYEE_SCOPE",
        message: "Employees can only access their own payroll records",
      });
    }
    const kstNow = getCurrentKstYearMonth();
    const year = query.year ?? kstNow.year;
    const month = query.month ?? kstNow.month;
    const { startDate, endDate } = getMonthDateRangeUtc(year, month);

    const ownerId = actor.role === UserRole.BUSINESS_OWNER ? actor.id : (actor.ownerId ?? null);

    const period = ownerId
      ? await this.prisma.payrollPeriod.findUnique({
          where: { ownerId_year_month: { ownerId, year, month } },
        })
      : null;

    if (actor.role === UserRole.EMPLOYEE) {
      const [logs, finalizedItem] = await Promise.all([
        this.prisma.workLog.findMany({
          where: {
            userId: actor.id,
            workDate: { gte: startDate, lte: endDate },
          },
          orderBy: { workDate: "asc" },
        }),
        this.prisma.payrollItem.findUnique({
          where: { userId_year_month: { userId: actor.id, year, month } },
        }),
      ]);

      return {
        year,
        month,
        periodStatus: period?.status ?? PayrollPeriodStatus.OPEN,
        hourlyWage: actor.hourlyWage,
        ...this.computeLogSummary(logs),
        finalizedItem,
        complianceNotice: COMPLIANCE_NOTICE,
      };
    }

    const [logs, items] = await Promise.all([
      this.prisma.workLog.findMany({
        where: {
          userId: query.employeeId,
          user: { ownerId: actor.id },
          workDate: { gte: startDate, lte: endDate },
        },
        include: {
          user: {
            select: { id: true, username: true, fullName: true, hourlyWage: true, isActive: true },
          },
        },
      }),
      this.prisma.payrollItem.findMany({
        where: { year, month, userId: query.employeeId, user: { ownerId: actor.id } },
        include: {
          user: { select: { id: true, username: true, fullName: true } },
        },
      }),
    ]);

    const byEmployee = new Map<
      string,
      {
        employee: { id: string; username: string; fullName: string; hourlyWage: number | null };
        logs: typeof logs;
      }
    >();

    for (const log of logs) {
      const group = byEmployee.get(log.userId);
      if (group) {
        group.logs.push(log);
      } else {
        byEmployee.set(log.userId, {
          employee: {
            id: log.user.id,
            username: log.user.username,
            fullName: log.user.fullName,
            hourlyWage: log.user.hourlyWage,
          },
          logs: [log],
        });
      }
    }

    const employeeSummaries = Array.from(byEmployee.values()).map((group) => ({
      employee: group.employee,
      ...this.computeLogSummary(group.logs),
      finalizedItem: items.find((item) => item.userId === group.employee.id) ?? null,
    }));

    const totalWorkingDays = new Set(logs.map((l) => formatDateOnlyUtc(l.workDate))).size;
    const approvedMinutes = employeeSummaries.reduce((sum, e) => sum + e.approvedMinutes, 0);
    const pendingMinutes = employeeSummaries.reduce((sum, e) => sum + e.pendingMinutes, 0);
    const correctionRequestedMinutes = employeeSummaries.reduce(
      (sum, e) => sum + e.correctionRequestedMinutes,
      0,
    );
    const approvedBaseWage = employeeSummaries.reduce((sum, e) => sum + e.approvedBaseWage, 0);
    const pendingBaseWage = employeeSummaries.reduce((sum, e) => sum + e.pendingBaseWage, 0);
    const correctionRequestedBaseWage = employeeSummaries.reduce(
      (sum, e) => sum + e.correctionRequestedBaseWage,
      0,
    );
    const estimatedTotalMinutes = approvedMinutes + pendingMinutes + correctionRequestedMinutes;
    const estimatedTotalBaseWage = employeeSummaries.reduce(
      (sum, e) => sum + e.estimatedTotalBaseWage,
      0,
    );

    return {
      year,
      month,
      periodStatus: period?.status ?? PayrollPeriodStatus.OPEN,
      finalizedAt: period?.finalizedAt ?? null,
      paidAt: period?.paidAt ?? null,
      totalWorkingDays,
      approvedMinutes,
      approvedBaseWage,
      pendingMinutes,
      pendingBaseWage,
      correctionRequestedMinutes,
      correctionRequestedBaseWage,
      estimatedTotalMinutes,
      estimatedTotalBaseWage,
      employeeCount: employeeSummaries.length,
      employees: employeeSummaries,
      complianceNotice: COMPLIANCE_NOTICE,
    };
  }

  async listPayrolls(actor: AuthenticatedUser, query: ListPayrollQueryDto) {
    if (actor.role === UserRole.EMPLOYEE && query.employeeId && query.employeeId !== actor.id) {
      throw new ForbiddenException({
        code: "FORBIDDEN_EMPLOYEE_SCOPE",
        message: "Employees can only access their own payroll records",
      });
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.PayrollItemWhereInput = {
      userId: actor.role === UserRole.EMPLOYEE ? actor.id : query.employeeId,
      ...(actor.role === UserRole.BUSINESS_OWNER ? { user: { ownerId: actor.id } } : {}),
      ...(query.year !== undefined ? { year: query.year } : {}),
      ...(query.month !== undefined ? { month: query.month } : {}),
      ...(query.paymentStatus !== undefined ? { paymentStatus: query.paymentStatus } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.payrollItem.findMany({
        where,
        include: {
          user: { select: { id: true, username: true, fullName: true } },
          payrollPeriod: {
            select: { id: true, status: true, finalizedAt: true, paidAt: true },
          },
        },
        orderBy: [{ year: "desc" }, { month: "desc" }, { createdAt: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.payrollItem.count({ where }),
    ]);

    return {
      items,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getPayrollById(actor: AuthenticatedUser, id: string) {
    const item = await this.prisma.payrollItem.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, username: true, fullName: true, hourlyWage: true, ownerId: true },
        },
        payrollPeriod: true,
        workLogs: {
          orderBy: [{ workDate: "asc" }, { startAt: "asc" }],
        },
      },
    });

    if (!item) {
      throw new NotFoundException({
        code: "PAYROLL_NOT_FOUND",
        message: "Payroll record not found",
      });
    }

    if (actor.role === UserRole.EMPLOYEE && item.userId !== actor.id) {
      throw new ForbiddenException({
        code: "FORBIDDEN_EMPLOYEE_SCOPE",
        message: "Employees can only access their own payroll records",
      });
    }

    if (
      actor.role === UserRole.BUSINESS_OWNER &&
      item.user?.ownerId &&
      item.user.ownerId !== actor.id
    ) {
      throw new ForbiddenException({
        code: "FORBIDDEN_BRANCH_SCOPE",
        message: "Cannot access payroll records from another branch",
      });
    }

    return {
      ...item,
      workLogs: item.workLogs.map((log) => ({
        ...log,
        workDate: formatDateOnlyUtc(log.workDate),
      })),
      complianceNotice: COMPLIANCE_NOTICE,
    };
  }

  async finalizePayroll(ownerId: string, dto: FinalizePayrollDto) {
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await this.runFinalizeTransaction(ownerId, dto.year, dto.month, dto.employeeId);
      } catch (error) {
        if (this.isRetryableTransactionError(error) && attempt < maxAttempts) {
          continue;
        }
        throw error;
      }
    }

    throw new ConflictException({
      code: "PAYROLL_FINALIZE_CONFLICT",
      message: "Concurrent payroll finalization conflict; please retry",
    });
  }

  async markPaid(ownerId: string, id: string, dto: MarkPayrollPaidDto) {
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.payrollItem.findUnique({
        where: { id },
        include: {
          payrollPeriod: { select: { ownerId: true } },
        },
      });

      if (!item) {
        throw new NotFoundException({
          code: "PAYROLL_NOT_FOUND",
          message: "Payroll record not found",
        });
      }

      if (item.payrollPeriod && item.payrollPeriod.ownerId !== ownerId) {
        throw new ForbiddenException({
          code: "FORBIDDEN_BRANCH_SCOPE",
          message: "Cannot modify payroll records from another branch",
        });
      }

      if (item.paymentStatus === PayrollItemPaymentStatus.PAID) {
        throw new ConflictException({
          code: "PAYROLL_ALREADY_PAID",
          message: "Paid payroll records cannot be modified",
        });
      }

      const paidAt = new Date();
      const updatedItem = await tx.payrollItem.update({
        where: { id: item.id },
        data: {
          paymentStatus: PayrollItemPaymentStatus.PAID,
          paidById: ownerId,
          paidAt,
          paymentNote: dto.paymentNote?.trim() ?? null,
        },
      });

      const [remainingUnpaidCount, period] = await Promise.all([
        tx.payrollItem.count({
          where: {
            payrollPeriodId: item.payrollPeriodId,
            paymentStatus: { not: PayrollItemPaymentStatus.PAID },
          },
        }),
        tx.payrollPeriod.findUnique({
          where: { id: item.payrollPeriodId },
          select: { status: true },
        }),
      ]);

      if (remainingUnpaidCount === 0 && period?.status === PayrollPeriodStatus.FINALIZED) {
        await tx.payrollPeriod.update({
          where: { id: item.payrollPeriodId },
          data: {
            status: PayrollPeriodStatus.PAID,
            paidById: ownerId,
            paidAt,
          },
        });
      }

      return updatedItem;
    });
  }

  private async runFinalizeTransaction(
    ownerId: string,
    year: number,
    month: number,
    employeeId?: string,
  ) {
    const { startDate, endDate } = getMonthDateRangeUtc(year, month);

    return this.prisma.$transaction(
      async (tx) => {
        let period = await tx.payrollPeriod.findUnique({
          where: { ownerId_year_month: { ownerId, year, month } },
        });

        if (employeeId) {
          const existingEmployeeItem = await tx.payrollItem.findUnique({
            where: { userId_year_month: { userId: employeeId, year, month } },
          });
          if (existingEmployeeItem) {
            return {
              period: period ?? {
                id: existingEmployeeItem.payrollPeriodId,
                year,
                month,
                status: PayrollPeriodStatus.OPEN,
              },
              items: [existingEmployeeItem],
              idempotent: true,
            };
          }
        } else if (
          period &&
          (period.status === PayrollPeriodStatus.FINALIZED ||
            period.status === PayrollPeriodStatus.PAID)
        ) {
          const items = await tx.payrollItem.findMany({
            where: { payrollPeriodId: period.id },
            orderBy: { createdAt: "asc" },
          });
          return {
            period,
            items,
            idempotent: true,
          };
        }

        const unreviewedCount = await tx.workLog.count({
          where: {
            ...(employeeId ? { userId: employeeId } : {}),
            user: { ownerId },
            workDate: { gte: startDate, lte: endDate },
            status: {
              in: [WorkLogStatus.PENDING, WorkLogStatus.CORRECTION_REQUESTED],
            },
          },
        });

        if (unreviewedCount > 0) {
          throw new ConflictException({
            code: "UNREVIEWED_WORK_LOGS_EXIST",
            message: `Cannot finalize payroll while ${unreviewedCount} unreviewed work log(s) remain`,
          });
        }

        const approvedLogs = await tx.workLog.findMany({
          where: {
            ...(employeeId ? { userId: employeeId } : {}),
            user: { ownerId },
            workDate: { gte: startDate, lte: endDate },
            status: WorkLogStatus.APPROVED,
            isLocked: false,
          },
          orderBy: [{ workDate: "asc" }, { startAt: "asc" }],
        });

        if (employeeId && approvedLogs.length === 0) {
          throw new ConflictException({
            code: "NO_APPROVED_WORK_LOGS",
            message: "No approved work logs to finalize for this employee",
          });
        }

        if (!period) {
          period = await tx.payrollPeriod.create({
            data: {
              ownerId,
              year,
              month,
              status: PayrollPeriodStatus.OPEN,
            },
          });
        }

        const logsByUser = new Map<string, typeof approvedLogs>();
        for (const log of approvedLogs) {
          const list = logsByUser.get(log.userId);
          if (list) {
            list.push(log);
          } else {
            logsByUser.set(log.userId, [log]);
          }
        }

        const createdItems = [];
        for (const [userId, userLogs] of logsByUser.entries()) {
          const existingItem = await tx.payrollItem.findUnique({
            where: { userId_year_month: { userId, year, month } },
          });
          if (existingItem) {
            throw new ConflictException({
              code: "DUPLICATE_PAYROLL_ITEM",
              message: "Payroll item already exists for employee and month",
            });
          }

          const totalWorkingMinutes = userLogs.reduce((sum, l) => sum + l.workingMinutes, 0);
          const totalWorkingDays = new Set(userLogs.map((l) => formatDateOnlyUtc(l.workDate))).size;
          const baseWageAmount = aggregateMonthlyBaseWageKrw(userLogs);

          const rateTotals = new Map<number, { hourlyWage: number; workingMinutes: number }>();
          for (const log of userLogs) {
            const current = rateTotals.get(log.hourlyWageSnapshot);
            if (current) {
              current.workingMinutes += log.workingMinutes;
            } else {
              rateTotals.set(log.hourlyWageSnapshot, {
                hourlyWage: log.hourlyWageSnapshot,
                workingMinutes: log.workingMinutes,
              });
            }
          }

          const item = await tx.payrollItem.create({
            data: {
              payrollPeriodId: period.id,
              userId,
              year,
              month,
              totalWorkingMinutes,
              totalWorkingDays,
              baseWageAmount,
              rateBreakdown: Array.from(rateTotals.values()),
              paymentStatus: PayrollItemPaymentStatus.FINALIZED,
            },
          });

          await tx.workLog.updateMany({
            where: { id: { in: userLogs.map((l) => l.id) } },
            data: {
              isLocked: true,
              payrollItemId: item.id,
            },
          });

          createdItems.push(item);
        }

        let shouldFinalizePeriod = !employeeId;
        if (employeeId) {
          const remainingUnlockedCount = await tx.workLog.count({
            where: {
              user: { ownerId },
              workDate: { gte: startDate, lte: endDate },
              isLocked: false,
            },
          });
          shouldFinalizePeriod = remainingUnlockedCount === 0;
        }

        const finalPeriod = shouldFinalizePeriod
          ? await tx.payrollPeriod.update({
              where: { id: period.id },
              data: {
                status: PayrollPeriodStatus.FINALIZED,
                finalizedById: ownerId,
                finalizedAt: new Date(),
              },
            })
          : period;

        return {
          period: finalPeriod,
          items: createdItems,
          idempotent: false,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }

  private computeLogSummary(
    logs: ReadonlyArray<{
      workDate: Date;
      workingMinutes: number;
      hourlyWageSnapshot: number;
      status: WorkLogStatus;
    }>,
  ) {
    const approvedLogs = logs.filter((l) => l.status === WorkLogStatus.APPROVED);
    const pendingLogs = logs.filter((l) => l.status === WorkLogStatus.PENDING);
    const correctionLogs = logs.filter((l) => l.status === WorkLogStatus.CORRECTION_REQUESTED);

    const approvedMinutes = approvedLogs.reduce((sum, l) => sum + l.workingMinutes, 0);
    const pendingMinutes = pendingLogs.reduce((sum, l) => sum + l.workingMinutes, 0);
    const correctionRequestedMinutes = correctionLogs.reduce((sum, l) => sum + l.workingMinutes, 0);

    const approvedBaseWage = aggregateMonthlyBaseWageKrw(approvedLogs);
    const pendingBaseWage = aggregateMonthlyBaseWageKrw(pendingLogs);
    const correctionRequestedBaseWage = aggregateMonthlyBaseWageKrw(correctionLogs);

    const estimatedTotalMinutes = approvedMinutes + pendingMinutes + correctionRequestedMinutes;
    const estimatedTotalBaseWage = aggregateMonthlyBaseWageKrw(logs);
    const totalWorkingDays = new Set(logs.map((l) => formatDateOnlyUtc(l.workDate))).size;

    return {
      totalWorkingDays,
      approvedMinutes,
      approvedBaseWage,
      pendingMinutes,
      pendingBaseWage,
      correctionRequestedMinutes,
      correctionRequestedBaseWage,
      estimatedTotalMinutes,
      estimatedTotalBaseWage,
    };
  }

  private isRetryableTransactionError(error: unknown): boolean {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return error.code === "P2034" || error.code === "P2002";
    }
    return false;
  }
}
