import { Injectable } from "@nestjs/common";
import { AppLocale } from "@prisma/client";
import { APP_CURRENCY, APP_TIMEZONE } from "@shiftly/shared";
import { PrismaService } from "../../database/prisma.service";
import { UpdateSettingsDto } from "./dto/update-settings.dto";

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSettings(ownerId: string) {
    const existing = await this.prisma.restaurantSetting.findUnique({ where: { ownerId } });
    if (existing) {
      return existing;
    }

    return this.prisma.restaurantSetting.create({
      data: {
        ownerId,
        name: "Shiftly Branch",
        timezone: APP_TIMEZONE,
        currency: APP_CURRENCY,
        defaultLocale: AppLocale.en,
      },
    });
  }

  async updateSettings(ownerId: string, dto: UpdateSettingsDto) {
    return this.prisma.restaurantSetting.upsert({
      where: { ownerId },
      create: {
        ownerId,
        name: dto.name ?? "Shiftly Branch",
        address: dto.address ?? null,
        phone: dto.phone ?? null,
        timezone: APP_TIMEZONE,
        currency: APP_CURRENCY,
        defaultLocale: (dto.defaultLocale as AppLocale | undefined) ?? AppLocale.en,
      },
      update: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.address !== undefined ? { address: dto.address } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.defaultLocale !== undefined
          ? { defaultLocale: dto.defaultLocale as AppLocale }
          : {}),
      },
    });
  }
}
