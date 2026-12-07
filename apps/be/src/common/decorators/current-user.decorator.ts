import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { UserRole } from "@shiftly/shared";

export interface AuthenticatedUser {
  id: string;
  username: string;
  email: string | null;
  fullName: string;
  phone: string | null;
  role: UserRole;
  ownerId?: string | null;
  branchName?: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  locale: "en" | "ko";
  hourlyWage: number | null;
}

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const request = ctx.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
  return request.user;
});
