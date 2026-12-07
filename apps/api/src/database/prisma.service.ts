import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit(): Promise<void> {
    if (!process.env.DATABASE_URL) {
      this.logger.warn("DATABASE_URL is not configured; skipping eager database connection.");
      return;
    }

    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    if (process.env.DATABASE_URL) {
      await this.$disconnect();
    }
  }
}
