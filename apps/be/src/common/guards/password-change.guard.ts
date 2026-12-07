import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ALLOW_TEMP_PASSWORD_KEY } from "../decorators/allow-temp-password.decorator";
import type { AuthenticatedUser } from "../decorators/current-user.decorator";
import { IS_PUBLIC_KEY } from "../decorators/public.decorator";

@Injectable()
export class PasswordChangeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const allowTempPassword = this.reflector.getAllAndOverride<boolean>(ALLOW_TEMP_PASSWORD_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (allowTempPassword) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    if (request.user?.mustChangePassword) {
      throw new ForbiddenException({
        code: "PASSWORD_CHANGE_REQUIRED",
        message: "Temporary password must be changed before accessing this resource",
      });
    }

    return true;
  }
}
