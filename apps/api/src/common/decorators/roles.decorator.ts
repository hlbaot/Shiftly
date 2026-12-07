import { SetMetadata } from "@nestjs/common";
import { UserRole } from "@shiftly/shared";

export const ROLES_KEY = "roles";
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
