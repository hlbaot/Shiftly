import { ConflictException, Injectable } from "@nestjs/common";
import { AppLocale, Prisma } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { UpdatePreferencesDto } from "./dto/update-preferences.dto";
import { UpdateProfileDto } from "./dto/update-profile.dto";

const profileFields = {
  id: true,
  username: true,
  email: true,
  fullName: true,
  phone: true,
  role: true,
  hourlyWage: true,
  isActive: true,
  mustChangePassword: true,
  locale: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getMe(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        ...profileFields,
        createdAt: true,
      },
    });
  }

  async updatePreferences(userId: string, dto: UpdatePreferencesDto) {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        locale: dto.locale as AppLocale,
      },
      select: profileFields,
    });
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const normalizedPhone = dto.phone !== undefined ? dto.phone.trim() || null : undefined;
    const normalizedEmail =
      dto.email !== undefined ? dto.email.trim().toLowerCase() || null : undefined;

    if (normalizedEmail) {
      const duplicate = await this.prisma.user.findFirst({
        where: { email: normalizedEmail, NOT: { id: userId } },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException({
          code: "EMAIL_ALREADY_EXISTS",
          message: "Email is already in use",
        });
      }
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
        ...(normalizedPhone !== undefined ? { phone: normalizedPhone } : {}),
        ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
      },
      select: profileFields,
    });
  }
}
