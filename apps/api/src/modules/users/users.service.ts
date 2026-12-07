import { Injectable } from "@nestjs/common";
import { AppLocale, Prisma } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { UpdatePreferencesDto } from "./dto/update-preferences.dto";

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
}
