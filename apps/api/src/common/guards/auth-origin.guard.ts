import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request } from "express";

@Injectable()
export class AuthOriginGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const { origin } = context.switchToHttp().getRequest<Request>().headers;
    const allowedOrigins = this.configService.get<string[]>("frontendOrigins") ?? [];
    if (origin && !allowedOrigins.includes(origin)) {
      throw new ForbiddenException({
        code: "CSRF_ORIGIN_MISMATCH",
        message: "Request origin is not permitted",
      });
    }
    return true;
  }
}
