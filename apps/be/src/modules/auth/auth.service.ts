import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { createHash, randomBytes, randomUUID } from "crypto";
import type { CookieSameSite } from "../../config/configuration";
import type { AuthenticatedUser } from "../../common/decorators/current-user.decorator";
import { PrismaService } from "../../database/prisma.service";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { LoginDto } from "./dto/login.dto";

export interface CookieConfig {
  httpOnly: boolean;
  secure: boolean;
  sameSite: CookieSameSite;
  path: string;
  maxAge?: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async login(dto: LoginDto) {
    const username = dto.username.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: {
        username: { equals: username, mode: "insensitive" },
        deletedAt: null,
      },
    });

    if (!user) {
      throw new UnauthorizedException({
        code: "INVALID_CREDENTIALS",
        message: "Invalid username or password",
      });
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException({
        code: "INVALID_CREDENTIALS",
        message: "Invalid username or password",
      });
    }

    if (!user.isActive) {
      throw new ForbiddenException({
        code: "ACCOUNT_DEACTIVATED",
        message: "User account is deactivated",
        details: {
          reason: user.deactivationReason ?? null,
        },
      });
    }

    const session = await this.issueSessionTokens(user);
    return session;
  }

  async refresh(rawRefreshToken: string | undefined) {
    if (!rawRefreshToken) {
      throw new UnauthorizedException({
        code: "MISSING_REFRESH_TOKEN",
        message: "Refresh token cookie is missing",
      });
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!existing) {
      throw new UnauthorizedException({
        code: "INVALID_REFRESH_TOKEN",
        message: "Invalid refresh token",
      });
    }

    if (existing.revokedAt !== null) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException({
        code: "REFRESH_TOKEN_REUSED",
        message: "Refresh token reuse detected; session revoked",
      });
    }

    if (existing.expiresAt.getTime() <= Date.now()) {
      await this.prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException({
        code: "REFRESH_TOKEN_EXPIRED",
        message: "Refresh token has expired",
      });
    }

    if (!existing.user.isActive) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new ForbiddenException({
        code: "ACCOUNT_DEACTIVATED",
        message: "User account is deactivated",
        details: {
          reason: existing.user.deactivationReason ?? null,
        },
      });
    }

    const newRawRefresh = this.generateRandomToken();
    const newTokenId = randomUUID();
    const newExpiresAt = this.computeRefreshExpiry();

    await this.prisma.$transaction(async (tx) => {
      const rotation = await tx.refreshToken.updateMany({
        where: { id: existing.id, revokedAt: null },
        data: {
          revokedAt: new Date(),
          replacedByTokenId: newTokenId,
        },
      });
      if (rotation.count !== 1) {
        throw new UnauthorizedException({
          code: "INVALID_REFRESH_TOKEN",
          message: "Refresh token is no longer active",
        });
      }
      await tx.refreshToken.create({
        data: {
          id: newTokenId,
          userId: existing.userId,
          familyId: existing.familyId,
          tokenHash: this.hashToken(newRawRefresh),
          expiresAt: newExpiresAt,
        },
      });
    });

    const accessToken = await this.signAccessToken(existing.user);
    return {
      accessToken,
      refreshToken: newRawRefresh,
      refreshExpiresAt: newExpiresAt,
      user: this.sanitizeUser(existing.user),
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<{ loggedOut: true }> {
    if (rawRefreshToken) {
      const tokenHash = this.hashToken(rawRefreshToken);
      const existing = await this.prisma.refreshToken.findUnique({
        where: { tokenHash },
      });
      if (existing) {
        await this.prisma.refreshToken.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    }

    return { loggedOut: true };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.isActive) {
      throw new ForbiddenException({
        code: "ACCOUNT_DEACTIVATED",
        message: "Account is unavailable",
      });
    }

    const matches = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!matches) {
      throw new UnauthorizedException({
        code: "INVALID_CURRENT_PASSWORD",
        message: "Current password is incorrect",
      });
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new BadRequestException({
        code: "PASSWORD_UNCHANGED",
        message: "New password must differ from current password",
      });
    }

    const newHash = await bcrypt.hash(dto.newPassword, 10);

    const updatedUser = await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      return tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newHash,
          mustChangePassword: false,
        },
      });
    });

    return this.issueSessionTokens(updatedUser);
  }

  getCookieOptions(isHttpOnly: boolean, path: string, expiresAt?: Date): CookieConfig {
    const secure = this.configService.get<boolean>("cookieSecure") ?? false;
    const sameSite = this.configService.get<CookieSameSite>("cookieSameSite") ?? "lax";

    return {
      httpOnly: isHttpOnly,
      secure,
      sameSite,
      path,
      ...(expiresAt ? { maxAge: Math.max(0, expiresAt.getTime() - Date.now()) } : {}),
    };
  }

  getAccessCookieOptions(token: string): CookieConfig {
    const { exp } = this.jwtService.decode<{ exp: number }>(token);
    return this.getCookieOptions(true, "/api/v1", new Date(exp * 1000));
  }

  sanitizeUser(user: {
    id: string;
    username: string;
    email: string | null;
    fullName: string;
    phone: string | null;
    role: string;
    ownerId?: string | null;
    isActive: boolean;
    mustChangePassword: boolean;
    locale: string;
    hourlyWage: number | null;
  }): AuthenticatedUser {
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role as AuthenticatedUser["role"],
      ownerId: user.ownerId ?? null,
      isActive: user.isActive,
      mustChangePassword: user.mustChangePassword,
      locale: user.locale as AuthenticatedUser["locale"],
      hourlyWage: user.hourlyWage,
    };
  }

  private async issueSessionTokens(user: {
    id: string;
    username: string;
    email: string | null;
    fullName: string;
    phone: string | null;
    role: string;
    ownerId?: string | null;
    isActive: boolean;
    mustChangePassword: boolean;
    locale: string;
    hourlyWage: number | null;
  }) {
    const rawRefresh = this.generateRandomToken();
    const expiresAt = this.computeRefreshExpiry();
    const familyId = randomUUID();

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        familyId,
        tokenHash: this.hashToken(rawRefresh),
        expiresAt,
      },
    });

    const accessToken = await this.signAccessToken(user);
    const csrfToken = this.generateRandomToken();

    return {
      accessToken,
      csrfToken,
      refreshToken: rawRefresh,
      refreshExpiresAt: expiresAt,
      user: this.sanitizeUser(user),
    };
  }

  private async signAccessToken(user: {
    id: string;
    username: string;
    role: string;
    mustChangePassword: boolean;
  }): Promise<string> {
    return this.jwtService.signAsync({
      sub: user.id,
      username: user.username,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
    });
  }

  private generateRandomToken(): string {
    return randomBytes(32).toString("hex");
  }

  private hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  private computeRefreshExpiry(): Date {
    const raw = this.configService.get<string>("jwtRefreshExpiresIn") ?? "7d";
    const match = /^(\d+)([smhd])$/.exec(raw.trim());
    if (!match) {
      return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    }
    const amount = Number(match[1]);
    const unit = match[2];
    const multiplier =
      unit === "s" ? 1000 : unit === "m" ? 60_000 : unit === "h" ? 3_600_000 : 86_400_000;
    return new Date(Date.now() + amount * multiplier);
  }
}
