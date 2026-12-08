import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, UserRole as PrismaUserRole } from "@prisma/client";
import { UserRole } from "@shiftly/shared";
import type { AuthenticatedUser } from "../../common/decorators/current-user.decorator";
import { buildPaginationMeta } from "../../common/dto/pagination-query.dto";
import { calculateBaseWageKrw } from "../../common/utils/money.util";
import {
  calculateWorkingMinutes,
  formatDateOnlyUtc,
  formatUtcInstantToKstHhMm,
  isFutureActualWork,
  kstWallClockToUtc,
  resolveKstShiftInterval,
  toDateOnlyUtc,
} from "../../common/utils/time.util";
import { PrismaService } from "../../database/prisma.service";
import { CreateWorkLogDto, WorkLogHourlyWageQueryDto } from "./dto/create-work-log.dto";
import {
  CalendarWorkLogsQueryDto,
  ListWorkLogsQueryDto,
  UpdateWorkLogDto,
} from "./dto/work-log-actions.dto";

@Injectable()
export class WorkLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async listWorkLogs(actor: AuthenticatedUser, query: ListWorkLogsQueryDto) {
    if (actor.role === UserRole.EMPLOYEE && query.employeeId && query.employeeId !== actor.id) {
      throw new ForbiddenException({
        code: "FORBIDDEN_EMPLOYEE_SCOPE",
        message: "Employees can only access their own work logs",
      });
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.WorkLogWhereInput = {
      userId: actor.role === UserRole.EMPLOYEE ? actor.id : query.employeeId,
      ...(actor.role === UserRole.MANAGER ? { user: { ownerId: actor.id, deletedAt: null } } : {}),
      ...(query.from || query.to
        ? {
            workDate: {
              ...(query.from ? { gte: toDateOnlyUtc(query.from) } : {}),
              ...(query.to ? { lte: toDateOnlyUtc(query.to) } : {}),
            },
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.workLog.findMany({
        where,
        include: {
          user: {
            select: { id: true, username: true, fullName: true },
          },
        },
        orderBy: [{ workDate: "desc" }, { startAt: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.workLog.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.serializeWorkLog(row)),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getCalendarWorkLogs(actor: AuthenticatedUser, query: CalendarWorkLogsQueryDto) {
    if (actor.role === UserRole.EMPLOYEE && query.employeeId && query.employeeId !== actor.id) {
      throw new ForbiddenException({
        code: "FORBIDDEN_EMPLOYEE_SCOPE",
        message: "Employees can only access their own calendar records",
      });
    }

    const fromDate = toDateOnlyUtc(query.from);
    const toDate = toDateOnlyUtc(query.to);
    if (fromDate.getTime() > toDate.getTime()) {
      throw new BadRequestException({
        code: "INVALID_DATE_RANGE",
        message: "Start date must be on or before end date",
      });
    }

    const rows = await this.prisma.workLog.findMany({
      where: {
        userId: actor.role === UserRole.EMPLOYEE ? actor.id : query.employeeId,
        ...(actor.role === UserRole.MANAGER ? { user: { ownerId: actor.id, deletedAt: null } } : {}),
        workDate: { gte: fromDate, lte: toDate },
      },
      include: {
        user: {
          select: { id: true, username: true, fullName: true },
        },
      },
      orderBy: [{ workDate: "asc" }, { startAt: "asc" }],
    });

    return rows.map((row) => this.serializeWorkLog(row));
  }

  async getHourlyWage(actor: AuthenticatedUser, query: WorkLogHourlyWageQueryDto) {
    let startAt: Date;
    try {
      startAt = kstWallClockToUtc(query.workDate, query.startTime);
    } catch {
      throw new BadRequestException("Invalid working date or start time");
    }
    let targetUserId = actor.id;
    let fallbackWage = actor.hourlyWage;
    if (query.userId && query.userId !== actor.id) {
      if (actor.role !== UserRole.MANAGER) {
        throw new ForbiddenException({
          code: "FORBIDDEN_EMPLOYEE_SCOPE",
          message: "Employees can only view their own hourly wage",
        });
      }
      const employee = await this.prisma.user.findUnique({ where: { id: query.userId } });
      if (
        !employee ||
        employee.deletedAt ||
        employee.role !== PrismaUserRole.EMPLOYEE ||
        (employee.ownerId && employee.ownerId !== actor.id)
      ) {
        throw new NotFoundException({
          code: "EMPLOYEE_NOT_FOUND",
          message: "Target employee not found",
        });
      }
      targetUserId = employee.id;
      fallbackWage = employee.hourlyWage;
    }
    const hourlyWage = await this.resolveApplicableHourlyWage(
      this.prisma,
      targetUserId,
      startAt,
      fallbackWage,
    );
    return { hourlyWage };
  }

  createWorkLog(actor: AuthenticatedUser, dto: CreateWorkLogDto) {
    return this.writeWorkLog((tx) => this.create(tx, actor, dto));
  }

  private async create(
    tx: Prisma.TransactionClient,
    actor: AuthenticatedUser,
    dto: CreateWorkLogDto,
  ) {
    if (actor.role === UserRole.EMPLOYEE && dto.userId && dto.userId !== actor.id) {
      throw new ForbiddenException({
        code: "FORBIDDEN_EMPLOYEE_SCOPE",
        message: "Employees can only create work logs for themselves",
      });
    }

    const targetUserId =
      actor.role === UserRole.MANAGER && dto.userId ? dto.userId : actor.id;
    const targetUser = await tx.user.findUnique({ where: { id: targetUserId } });

    if (
      !targetUser ||
      targetUser.deletedAt ||
      targetUser.role !== PrismaUserRole.EMPLOYEE ||
      (actor.role === UserRole.MANAGER &&
        targetUser.ownerId &&
        targetUser.ownerId !== actor.id)
    ) {
      throw new NotFoundException({
        code: "EMPLOYEE_NOT_FOUND",
        message: "Target employee not found",
      });
    }

    if (!targetUser.isActive) {
      throw new ForbiddenException({
        code: "ACCOUNT_DEACTIVATED",
        message: "Deactivated employees cannot record new work logs",
      });
    }

    const unpaidBreakMinutes = dto.unpaidBreakMinutes ?? 0;
    const { workDateObj, startAt, endAt, workingMinutes } = this.validateAndComputeShift(
      dto.workDate,
      dto.startTime,
      dto.endTime,
      unpaidBreakMinutes,
    );

    await this.assertNoOverlap(tx, targetUserId, startAt, endAt);

    const hourlyWageSnapshot = await this.resolveApplicableHourlyWage(
      tx,
      targetUserId,
      startAt,
      targetUser.hourlyWage,
    );
    const estimatedBaseWage = calculateBaseWageKrw(workingMinutes, hourlyWageSnapshot);

    const workLog = await tx.workLog.create({
      data: {
        userId: targetUserId,
        workDate: workDateObj,
        startAt,
        endAt,
        unpaidBreakMinutes,
        workingMinutes,
        hourlyWageSnapshot,
        estimatedBaseWage,
        employeeNote: dto.employeeNote?.trim() ?? null,
      },
      include: {
        user: { select: { id: true, username: true, fullName: true } },
      },
    });

    return this.serializeWorkLog(workLog);
  }

  async getWorkLogById(actor: AuthenticatedUser, id: string) {
    const workLog = await this.prisma.workLog.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, username: true, fullName: true, ownerId: true } },
      },
    });
    if (!workLog) {
      throw new NotFoundException({
        code: "WORK_LOG_NOT_FOUND",
        message: "Work log not found",
      });
    }
    this.assertReadAccess(actor, workLog.userId, workLog.user?.ownerId);
    return this.serializeWorkLog(workLog);
  }

  updateWorkLog(actor: AuthenticatedUser, id: string, dto: UpdateWorkLogDto) {
    return this.writeWorkLog((tx) => this.update(tx, actor, id, dto));
  }

  private async update(
    tx: Prisma.TransactionClient,
    actor: AuthenticatedUser,
    id: string,
    dto: UpdateWorkLogDto,
  ) {
    const existing = await this.findWorkLogOrFail(tx, id);
    this.assertWriteAccess(actor, existing.userId, existing.user?.ownerId);

    const existingWorkDateStr = formatDateOnlyUtc(existing.workDate);
    const nextWorkDate = dto.workDate ?? existingWorkDateStr;
    const nextStartTime = dto.startTime ?? formatUtcInstantToKstHhMm(existing.startAt);
    const nextEndTime = dto.endTime ?? formatUtcInstantToKstHhMm(existing.endAt);
    const nextBreak = dto.unpaidBreakMinutes ?? existing.unpaidBreakMinutes;
    const nextEmployeeNote =
      dto.employeeNote !== undefined ? dto.employeeNote.trim() : existing.employeeNote;

    const { workDateObj, startAt, endAt, workingMinutes } = this.validateAndComputeShift(
      nextWorkDate,
      nextStartTime,
      nextEndTime,
      nextBreak,
    );

    await this.assertNoOverlap(tx, existing.userId, startAt, endAt, existing.id);

    const targetUser = await tx.user.findUniqueOrThrow({ where: { id: existing.userId } });
    const hourlyWageSnapshot = await this.resolveApplicableHourlyWage(
      tx,
      existing.userId,
      startAt,
      targetUser.hourlyWage,
    );
    const estimatedBaseWage = calculateBaseWageKrw(workingMinutes, hourlyWageSnapshot);

    const saved = await tx.workLog.update({
      where: { id: existing.id },
      data: {
        workDate: workDateObj,
        startAt,
        endAt,
        unpaidBreakMinutes: nextBreak,
        workingMinutes,
        hourlyWageSnapshot,
        estimatedBaseWage,
        employeeNote: nextEmployeeNote,
      },
      include: {
        user: { select: { id: true, username: true, fullName: true } },
      },
    });

    return this.serializeWorkLog(saved);
  }

  deleteWorkLog(actor: AuthenticatedUser, id: string) {
    return this.writeWorkLog(async (tx) => {
      const existing = await this.findWorkLogOrFail(tx, id);
      this.assertWriteAccess(actor, existing.userId, existing.user?.ownerId);

      await tx.workLog.delete({ where: { id: existing.id } });
      return { id: existing.id, deleted: true };
    });
  }

  private async writeWorkLog<T>(action: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await this.prisma.$transaction(action, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      } catch (error) {
        if (this.isSerializationConflict(error)) {
          if (attempt === 0) continue;
          throw new ConflictException({
            code: "WORK_LOG_WRITE_CONFLICT",
            message: "Work logs changed concurrently. Please try again.",
          });
        }
        throw error;
      }
    }
    throw new ConflictException({
      code: "WORK_LOG_WRITE_CONFLICT",
      message: "Work logs changed concurrently. Please try again.",
    });
  }

  private isSerializationConflict(error: unknown): boolean {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return error.code === "P2034";
    }
    return typeof error === "object" && error !== null && "code" in error && error.code === "P2034";
  }

  private validateAndComputeShift(
    workDate: string,
    startTime: string,
    endTime: string,
    unpaidBreakMinutes: number,
  ) {
    let interval: { startAt: Date; endAt: Date; grossMinutes: number };
    try {
      interval = resolveKstShiftInterval(workDate, startTime, endTime);
    } catch (error) {
      throw new BadRequestException({
        code: error instanceof Error ? error.message : "INVALID_TIME_RANGE",
        message: "Invalid work date or shift start/end time range",
      });
    }

    if (isFutureActualWork(workDate, interval.endAt)) {
      throw new BadRequestException({
        code: "FUTURE_WORK_LOG_NOT_ALLOWED",
        message: "Cannot record future actual working hours",
      });
    }

    let workingMinutes: number;
    try {
      workingMinutes = calculateWorkingMinutes(interval.grossMinutes, unpaidBreakMinutes);
    } catch (error) {
      throw new BadRequestException({
        code: error instanceof Error ? error.message : "INVALID_UNPAID_BREAK",
        message: "Unpaid break duration must be non-negative and less than total shift duration",
      });
    }

    return {
      workDateObj: toDateOnlyUtc(workDate),
      startAt: interval.startAt,
      endAt: interval.endAt,
      workingMinutes,
    };
  }

  private async assertNoOverlap(
    tx: Prisma.TransactionClient,
    userId: string,
    startAt: Date,
    endAt: Date,
    excludeId?: string,
  ): Promise<void> {
    const conflict = await tx.workLog.findFirst({
      where: {
        userId,
        ...(excludeId ? { id: { not: excludeId } } : {}),
        startAt: { lt: endAt },
        endAt: { gt: startAt },
      },
      select: { id: true, startAt: true, endAt: true, workDate: true },
    });

    if (conflict) {
      throw new ConflictException({
        code: "WORK_LOG_OVERLAP",
        message: "Work record overlaps with an existing shift",
      });
    }
  }

  private async resolveApplicableHourlyWage(
    db: Prisma.TransactionClient | PrismaService,
    userId: string,
    shiftStartAt: Date,
    fallbackWage: number | null,
  ): Promise<number> {
    const effectiveRate = await db.wageChangeLog.findFirst({
      where: {
        userId,
        effectiveFrom: { lte: shiftStartAt },
      },
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
      select: { newWage: true },
    });

    const wage = effectiveRate?.newWage ?? fallbackWage;
    if (!wage || wage <= 0) {
      throw new BadRequestException({
        code: "MISSING_HOURLY_WAGE",
        message: "Employee does not have a configured hourly wage rate",
      });
    }
    return wage;
  }

  private async findWorkLogOrFail(tx: Prisma.TransactionClient, id: string) {
    const workLog = await tx.workLog.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, ownerId: true } },
      },
    });
    if (!workLog) {
      throw new NotFoundException({
        code: "WORK_LOG_NOT_FOUND",
        message: "Work log not found",
      });
    }
    return workLog;
  }

  private assertReadAccess(
    actor: AuthenticatedUser,
    targetUserId: string,
    branchOwnerId?: string | null,
  ) {
    if (actor.role === UserRole.EMPLOYEE && actor.id !== targetUserId) {
      throw new ForbiddenException({
        code: "FORBIDDEN_EMPLOYEE_SCOPE",
        message: "Employees can only view their own work logs",
      });
    }
    if (actor.role === UserRole.MANAGER && branchOwnerId && branchOwnerId !== actor.id) {
      throw new ForbiddenException({
        code: "FORBIDDEN_BRANCH_SCOPE",
        message: "Cannot access work logs belonging to another branch",
      });
    }
  }

  private assertWriteAccess(
    actor: AuthenticatedUser,
    targetUserId: string,
    branchOwnerId?: string | null,
  ) {
    if (actor.role === UserRole.EMPLOYEE && actor.id !== targetUserId) {
      throw new ForbiddenException({
        code: "FORBIDDEN_EMPLOYEE_SCOPE",
        message: "Employees can only modify their own work logs",
      });
    }
    if (actor.role === UserRole.MANAGER && branchOwnerId && branchOwnerId !== actor.id) {
      throw new ForbiddenException({
        code: "FORBIDDEN_BRANCH_SCOPE",
        message: "Cannot modify work logs belonging to another branch",
      });
    }
  }

  private serializeWorkLog(row: {
    id: string;
    userId: string;
    workDate: Date;
    startAt: Date;
    endAt: Date;
    unpaidBreakMinutes: number;
    workingMinutes: number;
    hourlyWageSnapshot: number;
    estimatedBaseWage: number;
    employeeNote: string | null;
    createdAt: Date;
    updatedAt: Date;
    user?: { id: string; username: string; fullName: string };
  }) {
    return {
      id: row.id,
      userId: row.userId,
      workDate: formatDateOnlyUtc(row.workDate),
      startAt: row.startAt.toISOString(),
      endAt: row.endAt.toISOString(),
      startTime: formatUtcInstantToKstHhMm(row.startAt),
      endTime: formatUtcInstantToKstHhMm(row.endAt),
      unpaidBreakMinutes: row.unpaidBreakMinutes,
      workingMinutes: row.workingMinutes,
      hourlyWageSnapshot: row.hourlyWageSnapshot,
      estimatedBaseWage: row.estimatedBaseWage,
      employeeNote: row.employeeNote,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      employee: row.user,
    };
  }
}
