import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { timingSafeEqual } from "crypto";
import type { Request } from "express";
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from "../constants/auth-cookies";

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    const cookies = (request as Request & { cookies?: Record<string, string> }).cookies;
    const cookieToken = cookies?.[CSRF_COOKIE_NAME];
    const headerRaw = request.headers[CSRF_HEADER_NAME];
    const headerToken = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;

    if (!cookieToken || !headerToken) {
      throw new ForbiddenException({
        code: "CSRF_TOKEN_MISSING",
        message: "Missing CSRF verification token",
      });
    }

    const cookieBuf = Buffer.from(cookieToken);
    const headerBuf = Buffer.from(headerToken);
    if (cookieBuf.length !== headerBuf.length || !timingSafeEqual(cookieBuf, headerBuf)) {
      throw new ForbiddenException({
        code: "CSRF_TOKEN_INVALID",
        message: "Invalid CSRF verification token",
      });
    }

    return true;
  }
}
