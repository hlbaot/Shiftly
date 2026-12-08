import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import type { Request } from "express";
import { PrismaService } from "../../database/prisma.service";
import { ACCESS_COOKIE_NAME } from "../constants/auth-cookies";
import { IS_PUBLIC_KEY } from "../decorators/public.decorator";
import type { AuthenticatedUser } from "../decorators/current-user.decorator";
import { AuthOriginGuard } from "./auth-origin.guard";
import { CsrfGuard } from "./csrf.guard";

const readOnlyMethods = new Set(["GET", "HEAD", "OPTIONS"]);

export interface JwtAccessPayload {
  sub: string;
  username: string;
  role: string;
  mustChangePassword: boolean;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly originGuard: AuthOriginGuard,
    private readonly csrfGuard: CsrfGuard,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const cookies = request.cookies as Record<string, string> | undefined;
    const token = cookies?.[ACCESS_COOKIE_NAME];

    if (!token) {
      throw new UnauthorizedException({
        code: "UNAUTHORIZED",
        message: "Missing authentication token",
      });
    }

    let payload: JwtAccessPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtAccessPayload>(token, {
        secret: this.configService.get<string>("jwtAccessSecret"),
      });
    } catch {
      throw new UnauthorizedException({
        code: "INVALID_ACCESS_TOKEN",
        message: "Invalid or expired access token",
      });
    }

    if (!readOnlyMethods.has(request.method)) {
      this.originGuard.canActivate(context);
      this.csrfGuard.canActivate(context);
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        username: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        ownerId: true,
        isActive: true,
        deletedAt: true,
        deactivationReason: true,
        mustChangePassword: true,
        locale: true,
        hourlyWage: true,
        branchSetting: { select: { name: true } },
        owner: {
          select: {
            isActive: true,
            deletedAt: true,
            branchSetting: { select: { name: true } },
          },
        },
      },
    });

    if (!user || user.deletedAt) {
      throw new UnauthorizedException({
        code: "USER_NOT_FOUND",
        message: "Authenticated user no longer exists",
      });
    }

    if (!user.isActive || (user.owner && (!user.owner.isActive || user.owner.deletedAt))) {
      throw new ForbiddenException({
        code: "ACCOUNT_DEACTIVATED",
        message: "User account is deactivated",
        details: {
          reason: user.deactivationReason ?? null,
        },
      });
    }

    request.user = {
      id: user.id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role as AuthenticatedUser["role"],
      ownerId: user.ownerId,
      branchName: user.branchSetting?.name ?? user.owner?.branchSetting?.name ?? null,
      isActive: user.isActive,
      mustChangePassword: user.mustChangePassword,
      locale: user.locale as AuthenticatedUser["locale"],
      hourlyWage: user.hourlyWage,
    };
    return true;
  }
}
