import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { AppLocale, Prisma, UserRole } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { buildPaginationMeta } from "../../common/dto/pagination-query.dto";
import { kstWallClockToUtc } from "../../common/utils/time.util";
import { PrismaService } from "../../database/prisma.service";
import { CreateEmployeeDto } from "./dto/create-employee.dto";
import {
  CreateWageRateDto,
  ListEmployeesQueryDto,
  ResetEmployeePasswordDto,
  UpdateEmployeeStatusDto,
} from "./dto/employee-actions.dto";
import { UpdateEmployeeDto } from "./dto/update-employee.dto";

const EMPLOYEE_SELECT = {
  id: true,
  username: true,
  email: true,
  fullName: true,
  phone: true,
  role: true,
  hourlyWage: true,
  isActive: true,
  deactivationReason: true,
  deactivatedAt: true,
  mustChangePassword: true,
  locale: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class EmployeesService {
  constructor(private readonly prisma: PrismaService) {}

  async listEmployees(ownerId: string, query: ListEmployeesQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {
      role: UserRole.EMPLOYEE,
      ownerId,
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.search
        ? {
            OR: [
              { username: { contains: query.search, mode: "insensitive" } },
              { fullName: { contains: query.search, mode: "insensitive" } },
              { email: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: EMPLOYEE_SELECT,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async createEmployee(ownerId: string, dto: CreateEmployeeDto) {
    const username = dto.username.trim().toLowerCase();
    const email = dto.email ? dto.email.trim().toLowerCase() : null;

    const existingUsername = await this.prisma.user.findUnique({ where: { username } });
    if (existingUsername) {
      throw new ConflictException({
        code: "USERNAME_ALREADY_EXISTS",
        message: "Username is already in use",
      });
    }

    if (email) {
      const existingEmail = await this.prisma.user.findUnique({ where: { email } });
      if (existingEmail) {
        throw new ConflictException({
          code: "EMAIL_ALREADY_EXISTS",
          message: "Email is already in use",
        });
      }
    }

    const passwordHash = await bcrypt.hash(dto.temporaryPassword, 10);

    return this.prisma.$transaction(async (tx) => {
      const employee = await tx.user.create({
        data: {
          username,
          email,
          fullName: dto.fullName?.trim() || username,
          phone: dto.phone?.trim() ?? null,
          passwordHash,
          role: UserRole.EMPLOYEE,
          ownerId,
          hourlyWage: dto.hourlyWage,
          isActive: true,
          mustChangePassword: true,
          locale: (dto.locale as AppLocale | undefined) ?? AppLocale.en,
        },
        select: EMPLOYEE_SELECT,
      });

      await tx.wageChangeLog.create({
        data: {
          userId: employee.id,
          changedById: ownerId,
          previousWage: null,
          newWage: dto.hourlyWage,
          note: "Initial hourly wage",
        },
      });

      return employee;
    });
  }

  async getEmployeeById(id: string, ownerId?: string) {
    const employee = await this.prisma.user.findFirst({
      where: {
        id,
        role: UserRole.EMPLOYEE,
        ...(ownerId ? { ownerId } : {}),
      },
      select: EMPLOYEE_SELECT,
    });

    if (!employee) {
      throw new NotFoundException({
        code: "EMPLOYEE_NOT_FOUND",
        message: "Employee not found",
      });
    }

    return employee;
  }

  async updateEmployee(id: string, dto: UpdateEmployeeDto, ownerId?: string) {
    await this.getEmployeeById(id, ownerId);

    const email = dto.email !== undefined ? dto.email.trim().toLowerCase() : undefined;
    if (email) {
      const duplicate = await this.prisma.user.findFirst({
        where: { email, NOT: { id } },
      });
      if (duplicate) {
        throw new ConflictException({
          code: "EMAIL_ALREADY_EXISTS",
          message: "Email is already in use",
        });
      }
    }

    return this.prisma.user.update({
      where: { id },
      data: {
        ...(email !== undefined ? { email } : {}),
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.locale !== undefined ? { locale: dto.locale as AppLocale } : {}),
      },
      select: EMPLOYEE_SELECT,
    });
  }

  async updateStatus(id: string, dto: UpdateEmployeeStatusDto, ownerId?: string) {
    await this.getEmployeeById(id, ownerId);

    const trimmedReason = dto.reason?.trim() || null;

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: {
          isActive: dto.isActive,
          deactivationReason: dto.isActive ? null : trimmedReason,
          deactivatedAt: dto.isActive ? null : new Date(),
        },
        select: EMPLOYEE_SELECT,
      });

      if (!dto.isActive) {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      return updated;
    });
  }

  async resetPassword(id: string, dto: ResetEmployeePasswordDto, ownerId?: string) {
    await this.getEmployeeById(id, ownerId);
    const passwordHash = await bcrypt.hash(dto.temporaryPassword, 10);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          passwordHash,
          mustChangePassword: true,
        },
      });

      await tx.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    return { reset: true, mustChangePassword: true };
  }

  async getWageRates(id: string, ownerId?: string) {
    await this.getEmployeeById(id, ownerId);

    return this.prisma.wageChangeLog.findMany({
      where: { userId: id },
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        userId: true,
        changedById: true,
        previousWage: true,
        newWage: true,
        effectiveFrom: true,
        note: true,
        createdAt: true,
      },
    });
  }

  async addWageRate(ownerId: string, id: string, dto: CreateWageRateDto) {
    const employee = await this.getEmployeeById(id, ownerId);
    const effectiveFrom = dto.effectiveFrom
      ? /^\d{4}-\d{2}-\d{2}$/.test(dto.effectiveFrom)
        ? kstWallClockToUtc(dto.effectiveFrom, "00:00")
        : new Date(dto.effectiveFrom)
      : new Date();
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const wageChange = await tx.wageChangeLog.create({
        data: {
          userId: id,
          changedById: ownerId,
          previousWage: employee.hourlyWage,
          newWage: dto.hourlyWage,
          effectiveFrom,
          note: dto.note?.trim() ?? null,
        },
      });

      if (effectiveFrom.getTime() <= now.getTime()) {
        await tx.user.update({
          where: { id },
          data: { hourlyWage: dto.hourlyWage },
        });
      }

      return wageChange;
    });
  }

  async deleteEmployee(id: string, ownerId?: string) {
    await this.getEmployeeById(id, ownerId);

    const payrollItemCount = await this.prisma.payrollItem.count({
      where: { userId: id },
    });

    if (payrollItemCount > 0) {
      throw new ConflictException({
        code: "EMPLOYEE_HAS_PAYROLL_RECORDS",
        message:
          "Cannot permanently delete an employee with payroll records. Deactivate the account instead.",
      });
    }

    await this.prisma.$transaction(async (tx) => {
      const workLogs = await tx.workLog.findMany({
        where: { userId: id },
        select: { id: true },
      });
      const workLogIds = workLogs.map((log) => log.id);

      await tx.workLogHistory.deleteMany({
        where: { actorId: id },
      });
      if (workLogIds.length > 0) {
        await tx.workLogHistory.deleteMany({
          where: { workLogId: { in: workLogIds } },
        });
      }
      await tx.workLog.deleteMany({ where: { userId: id } });
      await tx.wageChangeLog.deleteMany({ where: { userId: id } });
      await tx.refreshToken.deleteMany({ where: { userId: id } });
      await tx.user.delete({ where: { id } });
    });

    return { id, deleted: true };
  }
}
