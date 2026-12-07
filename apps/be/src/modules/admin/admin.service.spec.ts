import { ConflictException, NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { PrismaService } from "../../database/prisma.service";
import { AdminService } from "./admin.service";

describe("AdminService", () => {
  const mockTx = {
    user: {
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    restaurantSetting: {
      create: jest.fn(),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
    refreshToken: {
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  };

  const prisma = {
    user: {
      count: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
    payrollPeriod: {
      count: jest.fn(),
    },
    $transaction: jest.fn((cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
  } as unknown as PrismaService;

  let service: AdminService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AdminService(prisma);
  });

  it("blocks deleting a branch owner who still has employees", async () => {
    (prisma.user.findFirst as jest.Mock).mockResolvedValue({
      id: "owner-1",
      role: UserRole.BUSINESS_OWNER,
      createdAt: new Date(),
      updatedAt: new Date(),
      deactivatedAt: null,
      branchSetting: null,
      _count: { ownedEmployees: 2 },
    });
    (prisma.user.count as jest.Mock).mockResolvedValue(2);
    (prisma.payrollPeriod.count as jest.Mock).mockResolvedValue(0);

    await expect(service.deleteOwner("owner-1")).rejects.toBeInstanceOf(ConflictException);
    expect(mockTx.user.delete).not.toHaveBeenCalled();
  });

  it("revokes refresh tokens for both BO and owned employees when deactivating", async () => {
    const now = new Date();
    const ownerRow = {
      id: "owner-1",
      username: "branch1",
      email: "b1@shiftly.local",
      fullName: "Branch 1 Owner",
      phone: null,
      role: UserRole.BUSINESS_OWNER,
      isActive: false,
      deactivationReason: "Closed",
      deactivatedAt: now,
      mustChangePassword: false,
      locale: "en",
      createdAt: now,
      updatedAt: now,
      branchSetting: {
        id: 1,
        name: "Chi nhánh 1",
        address: null,
        phone: null,
        timezone: "Asia/Seoul",
        currency: "KRW",
      },
      _count: { ownedEmployees: 3 },
    };

    (prisma.user.findFirst as jest.Mock).mockResolvedValue(ownerRow);
    mockTx.user.update.mockResolvedValue(ownerRow);

    const result = await service.updateOwnerStatus("owner-1", {
      isActive: false,
      reason: "Closed",
    });

    expect(result.isActive).toBe(false);
    expect(mockTx.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          revokedAt: null,
          OR: [{ userId: "owner-1" }, { user: { ownerId: "owner-1" } }],
        }),
      }),
    );
  });

  it("throws NotFoundException when owner does not exist", async () => {
    (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);

    await expect(service.deleteOwner("missing-id")).rejects.toBeInstanceOf(NotFoundException);
  });
});
