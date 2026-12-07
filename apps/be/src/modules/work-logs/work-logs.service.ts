import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  PayrollPeriodStatus,
  Prisma,
  UserRole as PrismaUserRole,
  WorkLogAction,
  WorkLogStatus,
} from "@prisma/client";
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
  ReviewWorkLogDto,
  UpdateWorkLogDto,
  WorkLogReviewDecision,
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
      ...(actor.role === UserRole.BUSINESS_OWNER ? { user: { ownerId: actor.id } } : {}),
      ...(query.status ? { status: query.status } : {}),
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
        ...(actor.role === UserRole.BUSINESS_OWNER ? { user: { ownerId: actor.id } } : {}),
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
      if (actor.role !== UserRole.BUSINESS_OWNER) {
        throw new ForbiddenException({
          code: "FORBIDDEN_EMPLOYEE_SCOPE",
          message: "Employees can only view their own hourly wage",
        });
      }
      const employee = await this.prisma.user.findUnique({ where: { id: query.userId } });
      if (
        !employee ||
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
      actor.role === UserRole.BUSINESS_OWNER && dto.userId ? dto.userId : actor.id;
    const targetUser = await tx.user.findUnique({ where: { id: targetUserId } });

    if (
      !targetUser ||
      targetUser.role !== PrismaUserRole.EMPLOYEE ||
      (actor.role === UserRole.BUSINESS_OWNER &&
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

    await this.assertPeriodUnlocked(tx, workDateObj, targetUserId, targetUser.ownerId);
    await this.assertNoOverlap(tx, targetUserId, startAt, endAt);

    const hourlyWageSnapshot = await this.resolveApplicableHourlyWage(
      tx,
      targetUserId,
      startAt,
      targetUser.hourlyWage,
    );
    const estimatedBaseWage = calculateBaseWageKrw(workingMinutes, hourlyWageSnapshot);
    const createdByOwner = actor.role === UserRole.BUSINESS_OWNER;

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
        // Records entered by the owner need no further review.
        status: createdByOwner ? WorkLogStatus.APPROVED : WorkLogStatus.PENDING,
        ...(createdByOwner ? { reviewedById: actor.id, reviewedAt: new Date() } : {}),
        isLocked: false,
        employeeNote: dto.employeeNote?.trim() ?? null,
      },
      include: {
        user: { select: { id: true, username: true, fullName: true } },
      },
    });

    await tx.workLogHistory.create({
      data: {
        workLogId: workLog.id,
        actorId: actor.id,
        action: WorkLogAction.CREATED,
        previousData: Prisma.JsonNull,
        newData: this.auditSnapshot(workLog),
        note: dto.employeeNote?.trim() ?? null,
      },
    });

    return this.serializeWorkLog(workLog);
  }

  async getWorkLogById(actor: AuthenticatedUser, id: string) {
    const workLog = await this.findWorkLogOrFail(this.prisma, id);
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
    this.assertWorkLogUnlocked(existing, actor.role === UserRole.EMPLOYEE);

    const existingWorkDateStr = formatDateOnlyUtc(existing.workDate);
    await this.assertPeriodUnlocked(tx, existing.workDate, existing.userId, existing.user?.ownerId);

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

    if (nextWorkDate !== existingWorkDateStr) {
      await this.assertPeriodUnlocked(tx, workDateObj, existing.userId, existing.user?.ownerId);
    }

    await this.assertNoOverlap(tx, existing.userId, startAt, endAt, existing.id);

    const targetUser = await tx.user.findUniqueOrThrow({ where: { id: existing.userId } });
    const hourlyWageSnapshot = await this.resolveApplicableHourlyWage(
      tx,
      existing.userId,
      startAt,
      targetUser.hourlyWage,
    );
    const estimatedBaseWage = calculateBaseWageKrw(workingMinutes, hourlyWageSnapshot);

    // Employee revisions return to the review queue.
    const shouldResetToPending = actor.role === UserRole.EMPLOYEE;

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
        ...(shouldResetToPending
          ? {
              status: WorkLogStatus.PENDING,
              reviewedById: null,
              reviewedAt: null,
            }
          : {}),
      },
      include: {
        user: { select: { id: true, username: true, fullName: true } },
      },
    });

    await tx.workLogHistory.create({
      data: {
        workLogId: existing.id,
        actorId: actor.id,
        action: WorkLogAction.EDITED,
        previousData: this.auditSnapshot(existing),
        newData: this.auditSnapshot(saved),
        note: shouldResetToPending ? "Edited by employee; status reset to PENDING" : null,
      },
    });

    return this.serializeWorkLog(saved);
  }

  deleteWorkLog(actor: AuthenticatedUser, id: string) {
    return this.writeWorkLog((tx) => this.delete(tx, actor, id));
  }

  private async delete(tx: Prisma.TransactionClient, actor: AuthenticatedUser, id: string) {
    const existing = await this.findWorkLogOrFail(tx, id);
    this.assertWriteAccess(actor, existing.userId, existing.user?.ownerId);
    this.assertWorkLogUnlocked(existing, actor.role === UserRole.EMPLOYEE);
    await this.assertPeriodUnlocked(tx, existing.workDate, existing.userId, existing.user?.ownerId);

    await tx.workLog.delete({
      where: { id: existing.id },
    });

    return { deleted: true, id: existing.id };
  }

  reviewWorkLog(actor: AuthenticatedUser, id: string, dto: ReviewWorkLogDto) {
    return this.writeWorkLog((tx) => this.review(tx, actor, id, dto));
  }

  private async review(
    tx: Prisma.TransactionClient,
    actor: AuthenticatedUser,
    id: string,
    dto: ReviewWorkLogDto,
  ) {
    const existing = await this.findWorkLogOrFail(tx, id);
    this.assertWriteAccess(actor, existing.userId, existing.user?.ownerId);
    this.assertWorkLogUnlocked(existing);
    await this.assertPeriodUnlocked(tx, existing.workDate, existing.userId, existing.user?.ownerId);

    if (dto.decision === WorkLogReviewDecision.REQUEST_CORRECTION) {
      const note = dto.reviewerNote?.trim();
      if (!note) {
        throw new BadRequestException({
          code: "REVIEWER_NOTE_REQUIRED",
          message: "Reviewer note is required when requesting a correction",
        });
      }

      const saved = await tx.workLog.update({
        where: { id: existing.id },
        data: {
          status: WorkLogStatus.CORRECTION_REQUESTED,
          reviewerNote: note,
          reviewedById: actor.id,
          reviewedAt: new Date(),
        },
        include: {
          user: { select: { id: true, username: true, fullName: true } },
        },
      });

      await tx.workLogHistory.create({
        data: {
          workLogId: existing.id,
          actorId: actor.id,
          action: WorkLogAction.CORRECTION_REQUESTED,
          previousData: this.auditSnapshot(existing),
          newData: this.auditSnapshot(saved),
          note,
        },
      });

      return this.serializeWorkLog(saved);
    }

    if (dto.decision === WorkLogReviewDecision.APPROVE) {
      const note = dto.reviewerNote?.trim() ?? existing.reviewerNote;
      const saved = await tx.workLog.update({
        where: { id: existing.id },
        data: {
          status: WorkLogStatus.APPROVED,
          reviewerNote: note,
          reviewedById: actor.id,
          reviewedAt: new Date(),
        },
        include: {
          user: { select: { id: true, username: true, fullName: true } },
        },
      });

      await tx.workLogHistory.create({
        data: {
          workLogId: existing.id,
          actorId: actor.id,
          action: WorkLogAction.APPROVED,
          previousData: this.auditSnapshot(existing),
          newData: this.auditSnapshot(saved),
          note,
        },
      });

      return this.serializeWorkLog(saved);
    }

    // CORRECT decision by BO: applies adjustments, validates, and approves
    const existingWorkDateStr = formatDateOnlyUtc(existing.workDate);
    const nextWorkDate = dto.workDate ?? existingWorkDateStr;
    const nextStartTime = dto.startTime ?? formatUtcInstantToKstHhMm(existing.startAt);
    const nextEndTime = dto.endTime ?? formatUtcInstantToKstHhMm(existing.endAt);
    const nextBreak = dto.unpaidBreakMinutes ?? existing.unpaidBreakMinutes;
    const nextNote = dto.reviewerNote?.trim() ?? existing.reviewerNote;

    const { workDateObj, startAt, endAt, workingMinutes } = this.validateAndComputeShift(
      nextWorkDate,
      nextStartTime,
      nextEndTime,
      nextBreak,
    );

    if (nextWorkDate !== existingWorkDateStr) {
      await this.assertPeriodUnlocked(tx, workDateObj, existing.userId, existing.user?.ownerId);
    }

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
        status: WorkLogStatus.APPROVED,
        reviewerNote: nextNote,
        reviewedById: actor.id,
        reviewedAt: new Date(),
      },
      include: {
        user: { select: { id: true, username: true, fullName: true } },
      },
    });

    await tx.workLogHistory.create({
      data: {
        workLogId: existing.id,
        actorId: actor.id,
        action: WorkLogAction.CORRECTED,
        previousData: this.auditSnapshot(existing),
        newData: this.auditSnapshot(saved),
        note: nextNote,
      },
    });

    return this.serializeWorkLog(saved);
  }

  async getAuditHistory(actor: AuthenticatedUser, id: string) {
    const workLog = await this.findWorkLogOrFail(this.prisma, id);
    this.assertReadAccess(actor, workLog.userId, workLog.user?.ownerId);

    return this.prisma.workLogHistory.findMany({
      where: { workLogId: id },
      include: {
        actor: {
          select: { id: true, username: true, fullName: true, role: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });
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

  private async writeWorkLog<T>(
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        throw new ConflictException({
          code: "WORK_LOG_WRITE_CONFLICT",
          message: "Work records changed while saving. Refresh and try again.",
        });
      }
      throw error;
    }
  }

  private async assertNoOverlap(
    tx: Prisma.TransactionClient,
    userId: string,
    startAt: Date,
    endAt: Date,
    excludeId?: string,
  ): Promise<void> {
    const overlapping = await tx.workLog.findFirst({
      where: {
        userId,
        ...(excludeId ? { NOT: { id: excludeId } } : {}),
        startAt: { lt: endAt },
        endAt: { gt: startAt },
      },
      select: { id: true, workDate: true, startAt: true, endAt: true },
    });

    if (overlapping) {
      throw new ConflictException({
        code: "WORK_LOG_OVERLAP",
        message: "Work record overlaps with an existing work record",
      });
    }
  }

  private async assertPeriodUnlocked(
    tx: Prisma.TransactionClient,
    workDateObj: Date,
    userId?: string,
    ownerId?: string | null,
  ): Promise<void> {
    const year = workDateObj.getUTCFullYear();
    const month = workDateObj.getUTCMonth() + 1;

    if (ownerId) {
      const period = await tx.payrollPeriod.findUnique({
        where: { ownerId_year_month: { ownerId, year, month } },
        select: { status: true },
      });

      if (
        period &&
        (period.status === PayrollPeriodStatus.FINALIZED ||
          period.status === PayrollPeriodStatus.PAID)
      ) {
        throw new ConflictException({
          code: "PAYROLL_PERIOD_LOCKED",
          message: `Payroll period ${year}-${String(month).padStart(2, "0")} is finalized and locked`,
        });
      }
    }

    if (userId && tx.payrollItem) {
      const finalizedEmployeeItem = await tx.payrollItem.findUnique({
        where: { userId_year_month: { userId, year, month } },
        select: { id: true },
      });
      if (finalizedEmployeeItem) {
        throw new ConflictException({
          code: "PAYROLL_PERIOD_LOCKED",
          message: `Employee payroll for ${year}-${String(month).padStart(2, "0")} is finalized and locked`,
        });
      }
    }
  }

  private assertWorkLogUnlocked(
    workLog: { isLocked: boolean; payrollItemId: string | null; status: WorkLogStatus },
    _employee = false,
  ): void {
    if (workLog.isLocked || workLog.payrollItemId !== null) {
      throw new ConflictException({
        code: "WORK_LOG_LOCKED",
        message: "Work record is locked in a finalized payroll",
      });
    }
  }

  private async resolveApplicableHourlyWage(
    tx: Prisma.TransactionClient,
    userId: string,
    shiftStartAt: Date,
    fallbackWage: number | null,
  ): Promise<number> {
    const effectiveRate = await tx.wageChangeLog.findFirst({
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
        message: "Employee does not have a valid hourly wage configured",
      });
    }
    return wage;
  }

  private async findWorkLogOrFail(tx: Prisma.TransactionClient, id: string) {
    const workLog = await tx.workLog.findUnique({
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
    return workLog;
  }

  private assertReadAccess(
    actor: AuthenticatedUser,
    ownerUserId: string,
    branchOwnerId?: string | null,
  ): void {
    if (actor.role === UserRole.EMPLOYEE && actor.id !== ownerUserId) {
      throw new ForbiddenException({
        code: "FORBIDDEN_EMPLOYEE_SCOPE",
        message: "Employees can only access their own work logs",
      });
    }
    if (actor.role === UserRole.BUSINESS_OWNER && branchOwnerId && branchOwnerId !== actor.id) {
      throw new ForbiddenException({
        code: "FORBIDDEN_BRANCH_SCOPE",
        message: "Cannot access work logs from another branch",
      });
    }
  }

  private assertWriteAccess(
    actor: AuthenticatedUser,
    ownerUserId: string,
    branchOwnerId?: string | null,
  ): void {
    if (actor.role === UserRole.EMPLOYEE && actor.id !== ownerUserId) {
      throw new ForbiddenException({
        code: "FORBIDDEN_EMPLOYEE_SCOPE",
        message: "Employees can only modify their own work logs",
      });
    }
    if (actor.role === UserRole.BUSINESS_OWNER && branchOwnerId && branchOwnerId !== actor.id) {
      throw new ForbiddenException({
        code: "FORBIDDEN_BRANCH_SCOPE",
        message: "Cannot modify work logs from another branch",
      });
    }
  }

  private auditSnapshot(workLog: {
    workDate: Date;
    startAt: Date;
    endAt: Date;
    unpaidBreakMinutes: number;
    workingMinutes: number;
    hourlyWageSnapshot: number;
    estimatedBaseWage: number;
    status: WorkLogStatus;
    employeeNote: string | null;
    reviewerNote: string | null;
  }): Prisma.InputJsonObject {
    return {
      workDate: formatDateOnlyUtc(workLog.workDate),
      startAt: workLog.startAt.toISOString(),
      endAt: workLog.endAt.toISOString(),
      unpaidBreakMinutes: workLog.unpaidBreakMinutes,
      workingMinutes: workLog.workingMinutes,
      hourlyWageSnapshot: workLog.hourlyWageSnapshot,
      estimatedBaseWage: workLog.estimatedBaseWage,
      status: workLog.status,
      employeeNote: workLog.employeeNote,
      reviewerNote: workLog.reviewerNote,
    };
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
    status: WorkLogStatus;
    isLocked: boolean;
    payrollItemId: string | null;
    employeeNote: string | null;
    reviewerNote: string | null;
    reviewedById: string | null;
    reviewedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    user?: { id: string; username: string; fullName: string };
  }) {
    return {
      id: row.id,
      userId: row.userId,
      workDate: formatDateOnlyUtc(row.workDate),
      startTime: formatUtcInstantToKstHhMm(row.startAt),
      endTime: formatUtcInstantToKstHhMm(row.endAt),
      startAt: row.startAt.toISOString(),
      endAt: row.endAt.toISOString(),
      unpaidBreakMinutes: row.unpaidBreakMinutes,
      workingMinutes: row.workingMinutes,
      hourlyWageSnapshot: row.hourlyWageSnapshot,
      estimatedBaseWage: row.estimatedBaseWage,
      status: row.status,
      isLocked: row.isLocked,
      payrollItemId: row.payrollItemId,
      employeeNote: row.employeeNote,
      reviewerNote: row.reviewerNote,
      reviewedById: row.reviewedById,
      reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      ...(row.user ? { employee: row.user } : {}),
    };
  }
}
