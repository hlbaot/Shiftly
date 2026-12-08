import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { AuthService } from "./auth.service";

describe("AuthService", () => {
  const jwtService = new JwtService({ secret: "test-secret-key-min-32-characters-long" });
  const configService = {
    get: (key: string) => {
      const map: Record<string, unknown> = {
        jwtAccessSecret: "test-secret-key-min-32-characters-long",
        jwtAccessExpiresIn: "15m",
        jwtRefreshExpiresIn: "7d",
        cookieSecure: false,
        cookieSameSite: "lax",
      };
      return map[key];
    },
  } as unknown as ConfigService;

  it("rejects login for deactivated accounts", async () => {
    const hash = await bcrypt.hash("Pass1234!", 4);
    const prisma = {
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: "u1",
          username: "kim",
          email: null,
          fullName: "Kim",
          phone: null,
          passwordHash: hash,
          role: "EMPLOYEE",
          isActive: false,
          mustChangePassword: false,
          locale: "en",
          hourlyWage: 12000,
        }),
      },
    };

    const service = new AuthService(prisma as never, jwtService, configService);
    await expect(service.login({ username: "kim", password: "Pass1234!" })).rejects.toThrow(
      ForbiddenException,
    );
  });

  it("revokes entire token family on refresh token reuse", async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 2 });
    const prisma = {
      refreshToken: {
        findUnique: jest.fn().mockResolvedValue({
          id: "rt1",
          userId: "u1",
          familyId: "fam1",
          revokedAt: new Date(),
          expiresAt: new Date(Date.now() + 60_000),
          user: { id: "u1", isActive: true },
        }),
        updateMany,
      },
    };

    const service = new AuthService(prisma as never, jwtService, configService);
    await expect(service.refresh("reused-token")).rejects.toThrow(UnauthorizedException);
    expect(updateMany).toHaveBeenCalledWith({
      where: { familyId: "fam1", revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it("builds production first-party cookie options without a hardcoded domain", () => {
    const prodConfigService = {
      get: (key: string) => {
        const map: Record<string, unknown> = {
          cookieSecure: true,
          cookieSameSite: "lax",
        };
        return map[key];
      },
    } as unknown as ConfigService;

    const service = new AuthService({} as never, jwtService, prodConfigService);
    const expiresAt = new Date(Date.now() + 60_000);
    const opts = service.getCookieOptions(true, "/api/v1/auth", expiresAt);

    expect(opts.httpOnly).toBe(true);
    expect(opts.secure).toBe(true);
    expect(opts.sameSite).toBe("lax");
    expect(opts.path).toBe("/api/v1/auth");
    expect(opts.maxAge).toBeGreaterThan(0);
    expect("domain" in opts).toBe(false);
  });
});
