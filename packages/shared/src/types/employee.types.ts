import { AppLocale } from "../enums/locale.enum";
import { UserRole } from "../enums/role.enum";

export interface EmployeeSummary {
  id: string;
  username: string;
  email: string | null;
  fullName: string;
  phone: string | null;
  role: UserRole;
  hourlyWage: number;
  isActive: boolean;
  deactivationReason: string | null;
  deactivatedAt: string | null;
  mustChangePassword: boolean;
  locale: AppLocale;
  createdAt: string;
  updatedAt: string;
}
