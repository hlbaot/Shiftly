import { ConflictException, NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { PrismaService } from "../../database/prisma.service";
import { AdminService } from "./admin.service";

describe("AdminService", () => {
  const mockTx = {
    user: {
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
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
    $transaction: jest.fn((cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
  } as unknown as PrismaService;

  let service: AdminService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AdminService(prisma);
  });

  it("blocks deleting an active branch manager before suspending", async () => {
    (prisma.user.findFirst as jest.Mock).mockResolvedValue({
      id: "owner-1",
      role: UserRole.MANAGER,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      deactivatedAt: null,
      deletedAt: null,
      branchSetting: null,
      _count: { ownedEmployees: 2 },
    });

    await expect(service.deleteOwner("owner-1")).rejects.toBeInstanceOf(ConflictException);
    expect(mockTx.user.update).not.toHaveBeenCalled();
  });

  it("soft-deletes a suspended branch manager and owned employees with shared deletedAt timestamp", async () => {
    (prisma.user.findFirst as jest.Mock).mockResolvedValue({
      id: "owner-1",
      role: UserRole.MANAGER,
      isActive: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      deactivatedAt: new Date(),
      deletedAt: null,
      branchSetting: null,
      _count: { ownedEmployees: 2 },
    });

    const result = await service.deleteOwner("owner-1");

    expect(result).toEqual({ deleted: true, id: "owner-1" });
    expect(mockTx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "owner-1" },
        data: { deletedAt: expect.any(Date), isActive: false },
      }),
    );
    expect(mockTx.user.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ownerId: "owner-1", deletedAt: null },
        data: { deletedAt: expect.any(Date), isActive: false },
      }),
    );
    expect(mockTx.refreshToken.updateMany).toHaveBeenCalled();
  });

  it("restores a soft-deleted branch manager and employees deleted at the same timestamp", async () => {
    const deletedAt = new Date("2026-12-08T05:00:00.000Z");
    const restoredRow = {
      id: "owner-1",
      username: "branch1",
      email: null,
      fullName: "Branch 1 Manager",
      phone: null,
      role: UserRole.MANAGER,
      isActive: true,
      deactivationReason: null,
      deactivatedAt: null,
      deletedAt: null,
      mustChangePassword: false,
      locale: "en",
      createdAt: deletedAt,
      updatedAt: deletedAt,
      branchSetting: {
        id: 1,
        name: "Chi nhánh 1",
        address: null,
        phone: null,
        timezone: "Asia/Seoul",
        currency: "KRW",
      },
      _count: { ownedEmployees: 2 },
    };

    (prisma.user.findFirst as jest.Mock).mockResolvedValue({ id: "owner-1", deletedAt });
    mockTx.user.update.mockResolvedValue(restoredRow);

    const result = await service.restoreOwner("owner-1");

    expect(result.isActive).toBe(true);
    expect(mockTx.user.updateMany).toHaveBeenCalledWith({
      where: { ownerId: "owner-1", deletedAt },
      data: { deletedAt: null, isActive: true },
    });
    expect(mockTx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "owner-1" },
        data: {
          deletedAt: null,
          isActive: true,
          deactivationReason: null,
          deactivatedAt: null,
        },
      }),
    );
  });

  it("revokes refresh tokens for both manager and owned employees when deactivating", async () => {
    const now = new Date();
    const ownerRow = {
      id: "owner-1",
      username: "branch1",
      email: "b1@shiftly.local",
      fullName: "Branch 1 Owner",
      phone: null,
      role: UserRole.MANAGER,
      isActive: false,
      deactivationReason: "Closed",
      deactivatedAt: now,
      deletedAt: null,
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
