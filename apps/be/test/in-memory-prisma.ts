import { AppLocale, UserRole } from "@prisma/client";
import {
  PayrollItemPaymentStatus,
  PayrollPeriodStatus,
  WorkLogAction,
  WorkLogStatus,
} from "@shiftly/shared";
import { randomUUID } from "crypto";

interface UserRecord {
  id: string;
  username: string;
  email: string | null;
  fullName: string;
  phone: string | null;
  passwordHash: string;
  role: UserRole;
  hourlyWage: number | null;
  isActive: boolean;
  deactivationReason: string | null;
  deactivatedAt: Date | null;
  mustChangePassword: boolean;
  locale: AppLocale;
  createdAt: Date;
  updatedAt: Date;
}

interface RefreshTokenRecord {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedByTokenId: string | null;
  createdAt: Date;
}

interface WageChangeLogRecord {
  id: string;
  userId: string;
  changedById: string;
  previousWage: number | null;
  newWage: number;
  effectiveFrom: Date;
  note: string | null;
  createdAt: Date;
}

interface WorkLogRecord {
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
}

interface WorkLogHistoryRecord {
  id: string;
  workLogId: string;
  actorId: string;
  action: WorkLogAction;
  previousData: unknown;
  newData: unknown;
  note: string | null;
  createdAt: Date;
}

interface PayrollPeriodRecord {
  id: string;
  year: number;
  month: number;
  status: PayrollPeriodStatus;
  finalizedById: string | null;
  finalizedAt: Date | null;
  paidById: string | null;
  paidAt: Date | null;
  paymentNote: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface PayrollItemRecord {
  id: string;
  payrollPeriodId: string;
  userId: string;
  year: number;
  month: number;
  totalWorkingMinutes: number;
  totalWorkingDays: number;
  baseWageAmount: number;
  rateBreakdown: unknown;
  paymentStatus: PayrollItemPaymentStatus;
  paidById: string | null;
  paidAt: Date | null;
  paymentNote: string | null;
  createdAt: Date;
}

export class InMemoryPrismaService {
  restaurantSettings = [
    {
      id: 1,
      name: "Shiftly Restaurant",
      address: null as string | null,
      phone: null as string | null,
      timezone: "Asia/Seoul",
      currency: "KRW",
      defaultLocale: AppLocale.en as AppLocale,
      updatedAt: new Date(),
    },
  ];
  users: UserRecord[] = [];
  refreshTokens: RefreshTokenRecord[] = [];
  wageChangeLogs: WageChangeLogRecord[] = [];
  workLogs: WorkLogRecord[] = [];
  workLogHistories: WorkLogHistoryRecord[] = [];
  payrollPeriods: PayrollPeriodRecord[] = [];
  payrollItems: PayrollItemRecord[] = [];

  private txChain: Promise<unknown> = Promise.resolve();

  async $transaction<T>(
    arg: ((tx: this) => Promise<T>) | Array<Promise<unknown>>,
  ): Promise<T | unknown[]> {
    if (Array.isArray(arg)) {
      return Promise.all(arg);
    }
    // Serialize concurrent transactions just like PostgreSQL Serializable isolation
    const run = this.txChain.then(() => arg(this));
    this.txChain = run.catch(() => undefined);
    return run;
  }

  restaurantSetting = {
    findUnique: async ({ where }: { where: { id: number } }) =>
      this.restaurantSettings.find((s) => s.id === where.id) ?? null,
    create: async ({ data }: { data: Record<string, unknown> }) => {
      const row = {
        id: 1,
        name: String(data.name ?? "Shiftly Restaurant"),
        address: (data.address as string | null | undefined) ?? null,
        phone: (data.phone as string | null | undefined) ?? null,
        timezone: String(data.timezone ?? "Asia/Seoul"),
        currency: String(data.currency ?? "KRW"),
        defaultLocale: (data.defaultLocale as AppLocale | undefined) ?? AppLocale.en,
        updatedAt: new Date(),
      };
      this.restaurantSettings.push(row);
      return row;
    },
    upsert: async ({
      where,
      create,
      update,
    }: {
      where: { id: number };
      create: Record<string, unknown>;
      update: Record<string, unknown>;
    }) => {
      const existing = this.restaurantSettings.find((s) => s.id === where.id);
      if (existing) {
        Object.assign(existing, update, { updatedAt: new Date() });
        return existing;
      }
      return this.restaurantSetting.create({ data: create });
    },
  };

  user = {
    findFirst: async ({
      where,
      select,
    }: {
      where: Record<string, unknown>;
      select?: Record<string, boolean>;
    }) => {
      const match = this.users.find((u) => this.matchUserWhere(u, where)) ?? null;
      return match ? this.pick(match, select) : null;
    },
    findUnique: async ({
      where,
      select,
    }: {
      where: { id?: string; username?: string; email?: string };
      select?: Record<string, boolean>;
    }) => {
      const match =
        this.users.find(
          (u) =>
            (where.id !== undefined && u.id === where.id) ||
            (where.username !== undefined && u.username === where.username) ||
            (where.email !== undefined && u.email === where.email),
        ) ?? null;
      return match ? this.pick(match, select) : null;
    },
    findUniqueOrThrow: async (args: {
      where: { id?: string; username?: string };
      select?: Record<string, boolean>;
    }) => {
      const found = await this.user.findUnique(args);
      if (!found) {
        throw new Error("User not found");
      }
      return found;
    },
    findMany: async ({
      where = {},
      select,
      skip = 0,
      take = 100,
    }: {
      where?: Record<string, unknown>;
      select?: Record<string, boolean>;
      skip?: number;
      take?: number;
    }) => {
      const rows = this.users.filter((u) => this.matchUserWhere(u, where));
      return rows.slice(skip, skip + take).map((r) => this.pick(r, select));
    },
    count: async ({ where = {} }: { where?: Record<string, unknown> }) =>
      this.users.filter((u) => this.matchUserWhere(u, where)).length,
    create: async ({
      data,
      select,
    }: {
      data: Partial<UserRecord> & {
        username: string;
        fullName: string;
        passwordHash: string;
        role: UserRole;
      };
      select?: Record<string, boolean>;
    }) => {
      const now = new Date();
      const row: UserRecord = {
        id: data.id ?? randomUUID(),
        username: data.username,
        email: data.email ?? null,
        fullName: data.fullName,
        phone: data.phone ?? null,
        passwordHash: data.passwordHash,
        role: data.role,
        hourlyWage: data.hourlyWage ?? null,
        isActive: data.isActive ?? true,
        deactivationReason: data.deactivationReason ?? null,
        deactivatedAt: data.deactivatedAt ?? null,
        mustChangePassword: data.mustChangePassword ?? true,
        locale: data.locale ?? AppLocale.en,
        createdAt: now,
        updatedAt: now,
      };
      this.users.push(row);
      return this.pick(row, select);
    },
    update: async ({
      where,
      data,
      select,
    }: {
      where: { id: string };
      data: Partial<UserRecord>;
      select?: Record<string, boolean>;
    }) => {
      const row = this.users.find((u) => u.id === where.id);
      if (!row) {
        throw new Error("User not found");
      }
      Object.assign(row, data, { updatedAt: new Date() });
      return this.pick(row, select);
    },
    delete: async ({ where }: { where: { id: string } }) => {
      const idx = this.users.findIndex((u) => u.id === where.id);
      if (idx === -1) {
        throw new Error("User not found");
      }
      const [removed] = this.users.splice(idx, 1);
      return removed;
    },
  };

  refreshToken = {
    create: async ({
      data,
    }: {
      data: Partial<RefreshTokenRecord> & {
        userId: string;
        familyId: string;
        tokenHash: string;
        expiresAt: Date;
      };
    }) => {
      const row: RefreshTokenRecord = {
        id: data.id ?? randomUUID(),
        userId: data.userId,
        familyId: data.familyId,
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
        revokedAt: data.revokedAt ?? null,
        replacedByTokenId: data.replacedByTokenId ?? null,
        createdAt: new Date(),
      };
      this.refreshTokens.push(row);
      return row;
    },
    findUnique: async ({
      where,
      include,
    }: {
      where: { tokenHash: string };
      include?: { user?: boolean };
    }) => {
      const row = this.refreshTokens.find((rt) => rt.tokenHash === where.tokenHash);
      if (!row) {
        return null;
      }
      if (include?.user) {
        return {
          ...row,
          user: this.users.find((u) => u.id === row.userId) ?? null,
        };
      }
      return row;
    },
    update: async ({
      where,
      data,
    }: {
      where: { id: string };
      data: Partial<RefreshTokenRecord>;
    }) => {
      const row = this.refreshTokens.find((rt) => rt.id === where.id);
      if (!row) {
        throw new Error("RefreshToken not found");
      }
      Object.assign(row, data);
      return row;
    },
    updateMany: async ({
      where,
      data,
    }: {
      where: { id?: string; userId?: string; familyId?: string; revokedAt?: null };
      data: Partial<RefreshTokenRecord>;
    }) => {
      let count = 0;
      for (const row of this.refreshTokens) {
        if (
          (where.id === undefined || row.id === where.id) &&
          (where.userId === undefined || row.userId === where.userId) &&
          (where.familyId === undefined || row.familyId === where.familyId) &&
          (where.revokedAt === undefined || row.revokedAt === where.revokedAt)
        ) {
          Object.assign(row, data);
          count += 1;
        }
      }
      return { count };
    },
    deleteMany: async ({ where }: { where: { userId?: string } }) => {
      const before = this.refreshTokens.length;
      this.refreshTokens = this.refreshTokens.filter(
        (rt) => where.userId === undefined || rt.userId !== where.userId,
      );
      return { count: before - this.refreshTokens.length };
    },
  };

  wageChangeLog = {
    create: async ({
      data,
    }: {
      data: {
        userId: string;
        changedById: string;
        previousWage: number | null;
        newWage: number;
        effectiveFrom?: Date;
        note?: string | null;
      };
    }) => {
      const row: WageChangeLogRecord = {
        id: randomUUID(),
        userId: data.userId,
        changedById: data.changedById,
        previousWage: data.previousWage,
        newWage: data.newWage,
        effectiveFrom: data.effectiveFrom ?? new Date(),
        note: data.note ?? null,
        createdAt: new Date(),
      };
      this.wageChangeLogs.push(row);
      return row;
    },
    findMany: async ({ where }: { where: { userId: string } }) =>
      this.wageChangeLogs
        .filter((w) => w.userId === where.userId)
        .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime()),
    findFirst: async ({ where }: { where: { userId: string; effectiveFrom?: { lte: Date } } }) => {
      const rows = this.wageChangeLogs
        .filter(
          (w) =>
            w.userId === where.userId &&
            (!where.effectiveFrom?.lte ||
              w.effectiveFrom.getTime() <= where.effectiveFrom.lte.getTime()),
        )
        .sort(
          (a, b) =>
            b.effectiveFrom.getTime() - a.effectiveFrom.getTime() ||
            b.createdAt.getTime() - a.createdAt.getTime(),
        );
      return rows[0] ?? null;
    },
    deleteMany: async ({ where }: { where: { userId?: string } }) => {
      const before = this.wageChangeLogs.length;
      this.wageChangeLogs = this.wageChangeLogs.filter(
        (w) => where.userId === undefined || w.userId !== where.userId,
      );
      return { count: before - this.wageChangeLogs.length };
    },
  };

  workLog = {
    findMany: async ({
      where = {},
      include,
      skip = 0,
      take = 100,
    }: {
      where?: Record<string, unknown>;
      include?: Record<string, unknown>;
      skip?: number;
      take?: number;
    }) => {
      const rows = this.workLogs
        .filter((w) => this.matchWorkLogWhere(w, where))
        .sort((a, b) => a.workDate.getTime() - b.workDate.getTime());
      return rows.slice(skip, skip + take).map((r) => this.attachWorkLogIncludes(r, include));
    },
    count: async ({ where = {} }: { where?: Record<string, unknown> }) =>
      this.workLogs.filter((w) => this.matchWorkLogWhere(w, where)).length,
    findFirst: async ({ where }: { where: Record<string, unknown> }) =>
      this.workLogs.find((w) => this.matchWorkLogWhere(w, where)) ?? null,
    findUnique: async ({
      where,
      include,
    }: {
      where: { id: string };
      include?: Record<string, unknown>;
    }) => {
      const row = this.workLogs.find((w) => w.id === where.id);
      return row ? this.attachWorkLogIncludes(row, include) : null;
    },
    create: async ({
      data,
      include,
    }: {
      data: Partial<WorkLogRecord> & {
        userId: string;
        workDate: Date;
        startAt: Date;
        endAt: Date;
        unpaidBreakMinutes: number;
        workingMinutes: number;
        hourlyWageSnapshot: number;
        estimatedBaseWage: number;
      };
      include?: Record<string, unknown>;
    }) => {
      const now = new Date();
      const row: WorkLogRecord = {
        id: randomUUID(),
        userId: data.userId,
        workDate: data.workDate,
        startAt: data.startAt,
        endAt: data.endAt,
        unpaidBreakMinutes: data.unpaidBreakMinutes,
        workingMinutes: data.workingMinutes,
        hourlyWageSnapshot: data.hourlyWageSnapshot,
        estimatedBaseWage: data.estimatedBaseWage,
        status: data.status ?? WorkLogStatus.PENDING,
        isLocked: data.isLocked ?? false,
        payrollItemId: data.payrollItemId ?? null,
        employeeNote: data.employeeNote ?? null,
        reviewerNote: data.reviewerNote ?? null,
        reviewedById: data.reviewedById ?? null,
        reviewedAt: data.reviewedAt ?? null,
        createdAt: now,
        updatedAt: now,
      };
      this.workLogs.push(row);
      return this.attachWorkLogIncludes(row, include);
    },
    update: async ({
      where,
      data,
      include,
    }: {
      where: { id: string };
      data: Partial<WorkLogRecord>;
      include?: Record<string, unknown>;
    }) => {
      const row = this.workLogs.find((w) => w.id === where.id);
      if (!row) {
        throw new Error("WorkLog not found");
      }
      Object.assign(row, data, { updatedAt: new Date() });
      return this.attachWorkLogIncludes(row, include);
    },
    updateMany: async ({
      where,
      data,
    }: {
      where: { id?: { in: string[] } };
      data: Partial<WorkLogRecord>;
    }) => {
      let count = 0;
      for (const row of this.workLogs) {
        if (!where.id?.in || where.id.in.includes(row.id)) {
          Object.assign(row, data, { updatedAt: new Date() });
          count += 1;
        }
      }
      return { count };
    },
    delete: async ({ where }: { where: { id: string } }) => {
      const idx = this.workLogs.findIndex((w) => w.id === where.id);
      if (idx === -1) {
        throw new Error("WorkLog not found");
      }
      const [removed] = this.workLogs.splice(idx, 1);
      return removed;
    },
    deleteMany: async ({ where }: { where: { userId?: string } }) => {
      const before = this.workLogs.length;
      this.workLogs = this.workLogs.filter(
        (w) => where.userId === undefined || w.userId !== where.userId,
      );
      return { count: before - this.workLogs.length };
    },
  };

  workLogHistory = {
    create: async ({
      data,
    }: {
      data: {
        workLogId: string;
        actorId: string;
        action: WorkLogAction;
        previousData: unknown;
        newData: unknown;
        note: string | null;
      };
    }) => {
      const row: WorkLogHistoryRecord = {
        id: randomUUID(),
        workLogId: data.workLogId,
        actorId: data.actorId,
        action: data.action,
        previousData: data.previousData,
        newData: data.newData,
        note: data.note,
        createdAt: new Date(),
      };
      this.workLogHistories.push(row);
      return row;
    },
    findMany: async ({ where }: { where: { workLogId: string } }) =>
      this.workLogHistories
        .filter((h) => h.workLogId === where.workLogId)
        .map((h) => ({
          ...h,
          actor: this.pick(
            this.users.find((u) => u.id === h.actorId)!,
            { id: true, username: true, fullName: true, role: true },
          ),
        })),
    deleteMany: async ({
      where,
    }: {
      where: { actorId?: string; workLogId?: { in: string[] } };
    }) => {
      const before = this.workLogHistories.length;
      this.workLogHistories = this.workLogHistories.filter((h) => {
        if (where.actorId !== undefined && h.actorId === where.actorId) return false;
        if (where.workLogId?.in && where.workLogId.in.includes(h.workLogId)) return false;
        return true;
      });
      return { count: before - this.workLogHistories.length };
    },
  };

  payrollPeriod = {
    findUnique: async ({
      where,
    }: {
      where: { id?: string; year_month?: { year: number; month: number } };
    }) =>
      this.payrollPeriods.find(
        (p) =>
          (where.id !== undefined && p.id === where.id) ||
          (where.year_month !== undefined &&
            p.year === where.year_month.year &&
            p.month === where.year_month.month),
      ) ?? null,
    create: async ({
      data,
    }: {
      data: { year: number; month: number; status: PayrollPeriodStatus };
    }) => {
      const now = new Date();
      const row: PayrollPeriodRecord = {
        id: randomUUID(),
        year: data.year,
        month: data.month,
        status: data.status,
        finalizedById: null,
        finalizedAt: null,
        paidById: null,
        paidAt: null,
        paymentNote: null,
        createdAt: now,
        updatedAt: now,
      };
      this.payrollPeriods.push(row);
      return row;
    },
    update: async ({
      where,
      data,
    }: {
      where: { id: string };
      data: Partial<PayrollPeriodRecord>;
    }) => {
      const row = this.payrollPeriods.find((p) => p.id === where.id);
      if (!row) {
        throw new Error("PayrollPeriod not found");
      }
      Object.assign(row, data, { updatedAt: new Date() });
      return row;
    },
  };

  payrollItem = {
    findUnique: async ({
      where,
      include,
    }: {
      where: { id?: string; userId_year_month?: { userId: string; year: number; month: number } };
      include?: Record<string, unknown>;
    }) => {
      const row =
        this.payrollItems.find(
          (i) =>
            (where.id !== undefined && i.id === where.id) ||
            (where.userId_year_month !== undefined &&
              i.userId === where.userId_year_month.userId &&
              i.year === where.userId_year_month.year &&
              i.month === where.userId_year_month.month),
        ) ?? null;
      return row ? this.attachPayrollItemIncludes(row, include) : null;
    },
    findMany: async ({
      where = {},
      include,
      skip = 0,
      take = 100,
    }: {
      where?: Record<string, unknown>;
      include?: Record<string, unknown>;
      skip?: number;
      take?: number;
    }) => {
      const rows = this.payrollItems.filter((i) => this.matchPayrollItemWhere(i, where));
      return rows.slice(skip, skip + take).map((r) => this.attachPayrollItemIncludes(r, include));
    },
    count: async ({ where = {} }: { where?: Record<string, unknown> }) =>
      this.payrollItems.filter((i) => this.matchPayrollItemWhere(i, where)).length,
    create: async ({
      data,
    }: {
      data: Omit<PayrollItemRecord, "id" | "createdAt" | "paidById" | "paidAt" | "paymentNote">;
    }) => {
      const row: PayrollItemRecord = {
        id: randomUUID(),
        ...data,
        paidById: null,
        paidAt: null,
        paymentNote: null,
        createdAt: new Date(),
      };
      this.payrollItems.push(row);
      return row;
    },
    update: async ({
      where,
      data,
    }: {
      where: { id: string };
      data: Partial<PayrollItemRecord>;
    }) => {
      const row = this.payrollItems.find((i) => i.id === where.id);
      if (!row) {
        throw new Error("PayrollItem not found");
      }
      Object.assign(row, data);
      return row;
    },
  };

  private matchUserWhere(u: UserRecord, where: Record<string, unknown>): boolean {
    if (where.role !== undefined && u.role !== where.role) return false;
    if (where.isActive !== undefined && u.isActive !== where.isActive) return false;
    if (where.id !== undefined && u.id !== where.id) return false;
    if (where.email !== undefined && u.email !== where.email) return false;
    const notObj = where.NOT as { id?: string } | undefined;
    if (notObj?.id && u.id === notObj.id) return false;
    if (Array.isArray(where.OR)) {
      const orMatched = where.OR.some((clause) =>
        this.matchUserOrClause(u, clause as Record<string, unknown>),
      );
      if (!orMatched) return false;
    }
    return true;
  }

  private matchUserOrClause(u: UserRecord, clause: Record<string, unknown>): boolean {
    for (const [key, cond] of Object.entries(clause)) {
      const val = u[key as keyof UserRecord];
      if (typeof cond === "string" && val === cond) return true;
      if (typeof cond === "object" && cond !== null && "contains" in cond) {
        const needle = String((cond as { contains: string }).contains).toLowerCase();
        if (typeof val === "string" && val.toLowerCase().includes(needle)) return true;
      }
    }
    return false;
  }

  private matchWorkLogWhere(w: WorkLogRecord, where: Record<string, unknown>): boolean {
    if (where.userId !== undefined && w.userId !== where.userId) return false;
    if (where.isLocked !== undefined && w.isLocked !== where.isLocked) return false;
    const notObj = where.NOT as { id?: string } | undefined;
    if (notObj?.id && w.id === notObj.id) return false;

    if (where.status !== undefined) {
      if (typeof where.status === "string" && w.status !== where.status) return false;
      if (typeof where.status === "object" && where.status !== null && "in" in where.status) {
        const allowed = (where.status as { in: WorkLogStatus[] }).in;
        if (!allowed.includes(w.status)) return false;
      }
    }

    const workDateCond = where.workDate as { gte?: Date; lte?: Date } | undefined;
    if (workDateCond?.gte && w.workDate.getTime() < workDateCond.gte.getTime()) return false;
    if (workDateCond?.lte && w.workDate.getTime() > workDateCond.lte.getTime()) return false;

    const startAtCond = where.startAt as { lt?: Date } | undefined;
    if (startAtCond?.lt && !(w.startAt.getTime() < startAtCond.lt.getTime())) return false;

    const endAtCond = where.endAt as { gt?: Date } | undefined;
    if (endAtCond?.gt && !(w.endAt.getTime() > endAtCond.gt.getTime())) return false;

    return true;
  }

  private matchPayrollItemWhere(i: PayrollItemRecord, where: Record<string, unknown>): boolean {
    if (where.payrollPeriodId !== undefined && i.payrollPeriodId !== where.payrollPeriodId)
      return false;
    if (where.userId !== undefined && i.userId !== where.userId) return false;
    if (where.year !== undefined && i.year !== where.year) return false;
    if (where.month !== undefined && i.month !== where.month) return false;
    if (where.paymentStatus !== undefined) {
      if (typeof where.paymentStatus === "string" && i.paymentStatus !== where.paymentStatus)
        return false;
      if (
        typeof where.paymentStatus === "object" &&
        where.paymentStatus !== null &&
        "not" in where.paymentStatus
      ) {
        const excluded = (where.paymentStatus as { not: PayrollItemPaymentStatus }).not;
        if (i.paymentStatus === excluded) return false;
      }
    }
    if (Array.isArray(where.OR)) {
      const matched = where.OR.some((pair) => {
        const p = pair as { year: number; month: number };
        return i.year === p.year && i.month === p.month;
      });
      if (!matched) return false;
    }
    return true;
  }

  private attachWorkLogIncludes(row: WorkLogRecord, include?: Record<string, unknown>) {
    if (!include) return row;
    const out: Record<string, unknown> = { ...row };
    if (include.user) {
      const u = this.users.find((user) => user.id === row.userId);
      out.user = u ? { id: u.id, username: u.username, fullName: u.fullName } : null;
    }
    return out;
  }

  private attachPayrollItemIncludes(row: PayrollItemRecord, include?: Record<string, unknown>) {
    if (!include) return row;
    const out: Record<string, unknown> = { ...row };
    if (include.user) {
      const u = this.users.find((user) => user.id === row.userId);
      out.user = u
        ? { id: u.id, username: u.username, fullName: u.fullName, hourlyWage: u.hourlyWage }
        : null;
    }
    if (include.payrollPeriod) {
      out.payrollPeriod = this.payrollPeriods.find((p) => p.id === row.payrollPeriodId) ?? null;
    }
    if (include.workLogs) {
      out.workLogs = this.workLogs.filter((w) => w.payrollItemId === row.id);
    }
    return out;
  }

  private pick<T extends object>(obj: T, select?: Record<string, boolean>) {
    if (!select) return { ...obj };
    const result: Record<string, unknown> = {};
    for (const [k, enabled] of Object.entries(select)) {
      if (enabled) {
        result[k] = obj[k as keyof T];
      }
    }
    return result;
  }
}
