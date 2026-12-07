import { AppLocale, PrismaClient, UserRole } from "@prisma/client";
import * as bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const adminUsername = (process.env.SEED_ADMIN_USERNAME ?? "admin").trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Admin1234!";
  const adminName = process.env.SEED_ADMIN_NAME ?? "Super Admin";

  const adminPasswordHash = await bcrypt.hash(adminPassword, 10);

  await prisma.user.upsert({
    where: { username: adminUsername },
    update: {
      fullName: adminName,
      passwordHash: adminPasswordHash,
      role: UserRole.SUPER_ADMIN,
      isActive: true,
    },
    create: {
      username: adminUsername,
      email: null,
      fullName: adminName,
      passwordHash: adminPasswordHash,
      role: UserRole.SUPER_ADMIN,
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
