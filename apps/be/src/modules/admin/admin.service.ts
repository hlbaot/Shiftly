import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { AppLocale, Prisma, UserRole } from "@prisma/client";
import { APP_CURRENCY, APP_TIMEZONE } from "@shiftly/shared";
import * as bcrypt from "bcryptjs";
import { buildPaginationMeta } from "../../common/dto/pagination-query.dto";
import { aggregateMonthlyBaseWageKrw } from "../../common/utils/money.util";
import {
  formatDateOnlyUtc,
  getCurrentKstYearMonth,
  getMonthDateRangeUtc,
} from "../../common/utils/time.util";
import { PrismaService } from "../../database/prisma.service";
import {
  CreateOwnerDto,
  ListOwnersQueryDto,
  OwnerDetailQueryDto,
  ResetOwnerPasswordDto,
  UpdateOwnerDto,
  UpdateOwnerStatusDto,
} from "./dto/admin-owner.dto";

const OWNER_SELECT = {
  id: true,
  username: true,
  email: true,
  fullName: true,
  phone: true,
  role: true,
  isActive: true,
  deactivationReason: true,
  deactivatedAt: true,
  deletedAt: true,
  mustChangePassword: true,
  locale: true,
  createdAt: true,
  updatedAt: true,
  branchSetting: {
    select: {
      id: true,
      name: true,
      address: true,
      phone: true,
      timezone: true,
      currency: true,
    },
  },
  _count: {
    select: {
      ownedEmployees: {
        where: { deletedAt: null },
      },
    },
  },
} as const;

type OwnerRow = Prisma.UserGetPayload<{ select: typeof OWNER_SELECT }>;

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary() {
    const [totalBranches, activeBranches, totalEmployees] = await Promise.all([
      this.prisma.user.count({
        where: { role: UserRole.MANAGER, deletedAt: null },
      }),
      this.prisma.user.count({
        where: { role: UserRole.MANAGER, isActive: true, deletedAt: null },
      }),
      this.prisma.user.count({
        where: { role: UserRole.EMPLOYEE, deletedAt: null },
      }),
    ]);

    return {
      totalBranches,
      activeBranches,
      inactiveBranches: totalBranches - activeBranches,
      totalEmployees,
    };
  }

  async listOwners(query: ListOwnersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const search = query.search?.trim();

    const where: Prisma.UserWhereInput = {
      role: UserRole.MANAGER,
      ...(query.deletedOnly
        ? { deletedAt: { not: null } }
        : {
            deletedAt: null,
            ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
          }),
      ...(search
        ? {
            OR: [
              { username: { contains: search, mode: "insensitive" } },
              { fullName: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
              { branchSetting: { is: { name: { contains: search, mode: "insensitive" } } } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: OWNER_SELECT,
        orderBy: query.deletedOnly
          ? [{ deletedAt: "desc" }]
          : [{ isActive: "desc" }, { createdAt: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.serializeOwner(row)),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getOwnerDetail(id: string, query: OwnerDetailQueryDto = {}) {
    const owner = await this.findOwnerOrFail(id);
    const currentKst = getCurrentKstYearMonth();
    const year = query.year ?? currentKst.year;
    const month = query.month ?? currentKst.month;
    const { startDate, endDate } = getMonthDateRangeUtc(year, month);

    const employees = await this.prisma.user.findMany({
      where: {
        ownerId: id,
        role: UserRole.EMPLOYEE,
        deletedAt: null,
      },
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        phone: true,
        hourlyWage: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: [{ isActive: "desc" }, { fullName: "asc" }],
    });

    const employeeIds = employees.map((emp) => emp.id);

    const [periodLogs, allTimeAggregates] =
      employeeIds.length === 0
        ? [[], []]
        : await Promise.all([
            this.prisma.workLog.findMany({
              where: {
                userId: { in: employeeIds },
                workDate: { gte: startDate, lte: endDate },
              },
              select: {
                userId: true,
                workDate: true,
                workingMinutes: true,
                hourlyWageSnapshot: true,
              },
            }),
            this.prisma.workLog.groupBy({
              by: ["userId"],
              where: {
                userId: { in: employeeIds },
              },
              _sum: {
                workingMinutes: true,
              },
            }),
          ]);

    const periodLogsByUser = new Map<
      string,
      Array<{ workDate: Date; workingMinutes: number; hourlyWageSnapshot: number }>
    >();
    for (const log of periodLogs) {
      const list = periodLogsByUser.get(log.userId);
      if (list) {
        list.push(log);
      } else {
        periodLogsByUser.set(log.userId, [log]);
      }
    }

    const allTimeMinutesByUser = new Map<string, number>();
    for (const row of allTimeAggregates) {
      allTimeMinutesByUser.set(row.userId, row._sum.workingMinutes ?? 0);
    }

    let periodWorkingMinutes = 0;
    let periodEstimatedBaseWage = 0;
    let allTimeWorkingMinutes = 0;

    const employeeRows = employees.map((emp) => {
      const logs = periodLogsByUser.get(emp.id) ?? [];
      const empPeriodMinutes = logs.reduce((sum, l) => sum + l.workingMinutes, 0);
      const empPeriodDays = new Set(logs.map((l) => formatDateOnlyUtc(l.workDate))).size;
      const empPeriodWage = aggregateMonthlyBaseWageKrw(logs);
      const empAllTimeMinutes = allTimeMinutesByUser.get(emp.id) ?? 0;

      periodWorkingMinutes += empPeriodMinutes;
      periodEstimatedBaseWage += empPeriodWage;
      allTimeWorkingMinutes += empAllTimeMinutes;

      return {
        id: emp.id,
        username: emp.username,
        fullName: emp.fullName,
        email: emp.email,
        phone: emp.phone,
        hourlyWage: emp.hourlyWage,
        isActive: emp.isActive,
        createdAt: emp.createdAt.toISOString(),
        periodWorkingMinutes: empPeriodMinutes,
        periodWorkingDays: empPeriodDays,
        periodEstimatedBaseWage: empPeriodWage,
        allTimeWorkingMinutes: empAllTimeMinutes,
      };
    });

    return {
      owner: this.serializeOwner(owner),
      period: { year, month },
      branchTotals: {
        totalEmployees: employees.length,
        activeEmployees: employees.filter((e) => e.isActive).length,
        periodWorkingMinutes,
        periodEstimatedBaseWage,
        allTimeWorkingMinutes,
      },
      employees: employeeRows,
    };
  }

  async createOwner(dto: CreateOwnerDto) {
    const normalizedUsername = dto.username.trim().toLowerCase();
    const normalizedEmail = dto.email?.trim().toLowerCase() || null;
    const normalizedBranchName = dto.branchName.trim();

    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          { username: { equals: normalizedUsername, mode: "insensitive" } },
          ...(normalizedEmail
            ? [{ email: { equals: normalizedEmail, mode: "insensitive" as const } }]
            : []),
        ],
      },
      select: { id: true, username: true, email: true },
    });

    if (existing) {
      throw new ConflictException({
        code: "DUPLICATE_ACCOUNT",
        message: "Username or email is already in use",
      });
    }

    const passwordHash = await bcrypt.hash(dto.temporaryPassword, 12);

    const created = await this.prisma.$transaction(async (tx) => {
      const owner = await tx.user.create({
        data: {
          username: normalizedUsername,
          email: normalizedEmail,
          fullName: dto.fullName?.trim() || normalizedUsername,
          phone: dto.phone?.trim() || null,
          role: UserRole.MANAGER,
          passwordHash,
          isActive: true,
          mustChangePassword: true,
          locale: (dto.locale as AppLocale | undefined) ?? AppLocale.en,
        },
        select: { id: true },
      });

      await tx.restaurantSetting.create({
        data: {
          ownerId: owner.id,
          name: normalizedBranchName,
          address: dto.branchAddress?.trim() || null,
          phone: dto.branchPhone?.trim() || null,
          timezone: APP_TIMEZONE,
          currency: APP_CURRENCY,
        },
      });

      return tx.user.findUniqueOrThrow({
        where: { id: owner.id },
        select: OWNER_SELECT,
      });
    });

    return this.serializeOwner(created);
  }

  async updateOwner(id: string, dto: UpdateOwnerDto) {
    await this.findOwnerOrFail(id);

    if (dto.email !== undefined) {
      const normalizedEmail = dto.email.trim().toLowerCase();
      if (normalizedEmail) {
        const conflict = await this.prisma.user.findFirst({
          where: {
            id: { not: id },
            email: { equals: normalizedEmail, mode: "insensitive" },
          },
          select: { id: true },
        });
        if (conflict) {
          throw new ConflictException({
            code: "DUPLICATE_EMAIL",
            message: "Email is already in use",
          });
        }
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
          ...(dto.email !== undefined ? { email: dto.email.trim().toLowerCase() || null } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
          ...(dto.locale !== undefined ? { locale: dto.locale as AppLocale } : {}),
        },
      });

      if (
        dto.branchName !== undefined ||
        dto.branchAddress !== undefined ||
        dto.branchPhone !== undefined
      ) {
        await tx.restaurantSetting.upsert({
          where: { ownerId: id },
          update: {
            ...(dto.branchName !== undefined ? { name: dto.branchName.trim() } : {}),
            ...(dto.branchAddress !== undefined
              ? { address: dto.branchAddress.trim() || null }
              : {}),
            ...(dto.branchPhone !== undefined ? { phone: dto.branchPhone.trim() || null } : {}),
          },
          create: {
            ownerId: id,
            name: dto.branchName?.trim() || "Branch",
            address: dto.branchAddress?.trim() || null,
            phone: dto.branchPhone?.trim() || null,
            timezone: APP_TIMEZONE,
            currency: APP_CURRENCY,
          },
        });
      }

      return tx.user.findUniqueOrThrow({
        where: { id },
        select: OWNER_SELECT,
      });
    });

    return this.serializeOwner(updated);
  }

  async updateOwnerStatus(id: string, dto: UpdateOwnerStatusDto) {
    await this.findOwnerOrFail(id);
    const reason = dto.reason?.trim() || null;

    const updated = await this.prisma.$transaction(async (tx) => {
      const owner = await tx.user.update({
        where: { id },
        data: dto.isActive
          ? {
              isActive: true,
              deactivationReason: null,
              deactivatedAt: null,
            }
          : {
              isActive: false,
              deactivationReason: reason,
              deactivatedAt: new Date(),
            },
        select: OWNER_SELECT,
      });

      if (!dto.isActive) {
        await tx.refreshToken.updateMany({
          where: {
            revokedAt: null,
            OR: [{ userId: id }, { user: { ownerId: id } }],
          },
          data: { revokedAt: new Date() },
        });
      }

      return owner;
    });

    return this.serializeOwner(updated);
  }

  async resetOwnerPassword(id: string, dto: ResetOwnerPasswordDto) {
    await this.findOwnerOrFail(id);

    const passwordHash = await bcrypt.hash(dto.temporaryPassword, 12);
    const updated = await this.prisma.$transaction(async (tx) => {
      const owner = await tx.user.update({
        where: { id },
        data: {
          passwordHash,
          mustChangePassword: true,
        },
        select: OWNER_SELECT,
      });

      await tx.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      return owner;
    });

    return this.serializeOwner(updated);
  }

  async deleteOwner(id: string) {
    const owner = await this.findOwnerOrFail(id);

    if (owner.isActive) {
      throw new ConflictException({
        code: "OWNER_MUST_SUSPEND_FIRST",
        message:
          "Suspend the branch first before deleting it so staff and payroll can be settled safely.",
      });
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          deletedAt: now,
          isActive: false,
        },
      });
      await tx.user.updateMany({
        where: {
          ownerId: id,
          deletedAt: null,
        },
        data: {
          deletedAt: now,
          isActive: false,
        },
      });
      await tx.refreshToken.updateMany({
        where: {
          revokedAt: null,
          OR: [{ userId: id }, { user: { ownerId: id } }],
        },
        data: { revokedAt: now },
      });
    });

    return { deleted: true, id };
  }

  async restoreOwner(id: string) {
    const deletedOwner = await this.prisma.user.findFirst({
      where: { id, role: UserRole.MANAGER, deletedAt: { not: null } },
      select: { id: true, deletedAt: true },
    });

    if (!deletedOwner || !deletedOwner.deletedAt) {
      throw new NotFoundException({
        code: "OWNER_NOT_FOUND",
        message: "Deleted branch manager account not found",
      });
    }

    const branchDeletedAt = deletedOwner.deletedAt;

    const restored = await this.prisma.$transaction(async (tx) => {
      await tx.user.updateMany({
        where: {
          ownerId: id,
          deletedAt: branchDeletedAt,
        },
        data: {
          deletedAt: null,
          isActive: true,
        },
      });

      return tx.user.update({
        where: { id },
        data: {
          deletedAt: null,
          isActive: true,
          deactivationReason: null,
          deactivatedAt: null,
        },
        select: OWNER_SELECT,
      });
    });

    return this.serializeOwner(restored);
  }

  private async findOwnerOrFail(id: string) {
    const owner = await this.prisma.user.findFirst({
      where: { id, role: UserRole.MANAGER, deletedAt: null },
      select: OWNER_SELECT,
    });
    if (!owner) {
      throw new NotFoundException({
        code: "OWNER_NOT_FOUND",
        message: "Branch manager account not found",
      });
    }
    return owner;
  }

  private serializeOwner(row: OwnerRow) {
    return {
      id: row.id,
      username: row.username,
      email: row.email,
      fullName: row.fullName,
      phone: row.phone,
      role: row.role,
      isActive: row.isActive,
      deactivationReason: row.deactivationReason,
      deactivatedAt: row.deactivatedAt ? row.deactivatedAt.toISOString() : null,
      deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
      mustChangePassword: row.mustChangePassword,
      locale: row.locale,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      branch: row.branchSetting
        ? {
            id: row.branchSetting.id,
            name: row.branchSetting.name,
            address: row.branchSetting.address,
            phone: row.branchSetting.phone,
            timezone: row.branchSetting.timezone,
            currency: row.branchSetting.currency,
          }
        : null,
      employeeCount: row._count.ownedEmployees,
    };
  }
}
