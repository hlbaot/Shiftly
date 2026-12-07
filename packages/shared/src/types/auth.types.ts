import { AppLocale } from "../enums/locale.enum";
import { UserRole } from "../enums/role.enum";

export interface AuthUserSummary {
  id: string;
  username: string;
  email: string | null;
  fullName: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
  locale: AppLocale;
  hourlyWage: number | null;
}
