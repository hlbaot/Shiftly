import { AppLocale, PrismaClient, UserRole } from "@prisma/client";
import * as bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const adminUsername = (process.env.SEED_ADMIN_USERNAME ?? "admin").trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Admin1234!";
  const adminName = process.env.SEED_ADMIN_NAME ?? "Super Admin";

  const adminPasswordHash = await bcrypt.hash(adminPassword, 10);

  const existingAdmin = await prisma.user.findFirst({
    where: { role: UserRole.SUPER_ADMIN },
    select: { id: true },
  });

  if (existingAdmin) {
    await prisma.user.update({
      where: { id: existingAdmin.id },
      data: {
        username: adminUsername,
        email: null,
        fullName: adminName,
        passwordHash: adminPasswordHash,
        isActive: true,
      },
    });
  } else {
    await prisma.user.create({
      data: {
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
}

main()
  .catch((error) => {
    console.error("Prisma seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
