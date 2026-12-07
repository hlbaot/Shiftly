import { AppLocale, PrismaClient, UserRole } from "@prisma/client";
import * as bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const restaurantName = process.env.SEED_RESTAURANT_NAME ?? "Shiftly Restaurant";
  const ownerUsername = (process.env.SEED_OWNER_USERNAME ?? "owner").toLowerCase();
  const ownerEmail = (process.env.SEED_OWNER_EMAIL ?? "owner@shiftly.local").toLowerCase();
  const ownerPassword = process.env.SEED_OWNER_PASSWORD ?? "ChangeMe123!";
  const ownerName = process.env.SEED_OWNER_NAME ?? "Restaurant Owner";

  await prisma.restaurantSetting.upsert({
    where: { id: 1 },
    update: { name: restaurantName },
    create: {
      id: 1,
      name: restaurantName,
      timezone: "Asia/Seoul",
      currency: "KRW",
      defaultLocale: AppLocale.en,
    },
  });

  const passwordHash = await bcrypt.hash(ownerPassword, 10);

  await prisma.user.upsert({
    where: { username: ownerUsername },
    update: {
      email: ownerEmail,
      fullName: ownerName,
      passwordHash,
    },
    create: {
      username: ownerUsername,
      email: ownerEmail,
      fullName: ownerName,
      passwordHash,
      role: UserRole.BUSINESS_OWNER,
      hourlyWage: null,
      isActive: true,
      mustChangePassword: false,
      locale: AppLocale.en,
    },
  });
}

main()
  .catch((error) => {
    console.error("Prisma seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
