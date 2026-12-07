import { Injectable } from "@nestjs/common";
import { AppLocale } from "@prisma/client";
import { APP_CURRENCY, APP_TIMEZONE } from "@shiftly/shared";
import { PrismaService } from "../../database/prisma.service";
import { UpdateSettingsDto } from "./dto/update-settings.dto";

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSettings() {
    const existing = await this.prisma.restaurantSetting.findUnique({ where: { id: 1 } });
    if (existing) {
      return existing;
    }

    return this.prisma.restaurantSetting.create({
      data: {
        id: 1,
        name: "Shiftly Restaurant",
        timezone: APP_TIMEZONE,
        currency: APP_CURRENCY,
        defaultLocale: AppLocale.en,
      },
    });
  }

  async updateSettings(dto: UpdateSettingsDto) {
    return this.prisma.restaurantSetting.upsert({
      where: { id: 1 },
      create: {
        id: 1,
        name: dto.name ?? "Shiftly Restaurant",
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
