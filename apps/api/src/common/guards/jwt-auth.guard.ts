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
        isActive: true,
        deactivationReason: true,
        mustChangePassword: true,
        locale: true,
        hourlyWage: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException({
        code: "USER_NOT_FOUND",
        message: "Authenticated user no longer exists",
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

    request.user = user as unknown as AuthenticatedUser;
    return true;
  }
}
