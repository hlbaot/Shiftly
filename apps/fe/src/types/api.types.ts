import type { AppLocale, AuthUserSummary, EmployeeSummary } from "@shiftly/shared";

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
}

export interface PaginatedApiSuccessEnvelope<T> extends ApiSuccessEnvelope<T[]> {
  meta: PaginationMeta;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface SessionResponseData {
  user: AuthUserSummary;
}

export interface WageRateRecord {
  id: string;
  userId: string;
  changedById: string;
  previousWage: number | null;
  newWage: number;
  effectiveFrom: string;
  note: string | null;
  createdAt: string;
}

export interface WorkLogRecord {
  id: string;
  userId: string;
  workDate: string;
  startTime: string;
  endTime: string;
  startAt: string;
  endAt: string;
  unpaidBreakMinutes: number;
  workingMinutes: number;
  hourlyWageSnapshot: number;
  estimatedBaseWage: number;
  employeeNote: string | null;
  createdAt: string;
  updatedAt: string;
  employee?: {
    id: string;
    username: string;
    fullName: string;
  };
}

export interface PayrollMonthlyHistoryEntry {
  year: number;
  month: number;
  employeeCount: number;
  totalWorkingDays: number;
  totalWorkingMinutes: number;
  totalBaseWage: number;
}

export interface EmployeePayrollSummary {
  year: number;
  month: number;
  employee: {
    id: string;
    username: string;
    fullName: string;
    hourlyWage: number | null;
    isActive: boolean;
  };
  totalWorkingDays: number;
  estimatedTotalMinutes: number;
  estimatedTotalBaseWage: number;
  dailyBreakdown: Array<{
    workDate: string;
    workingMinutes: number;
    baseWage: number;
    shiftsCount: number;
  }>;
}

export interface OwnerPayrollSummary {
  year: number;
  month: number;
  estimatedTotalMinutes: number;
  estimatedTotalBaseWage: number;
  employees: Array<{
    employee: {
      id: string;
      username: string;
      fullName: string;
      hourlyWage: number | null;
      isActive: boolean;
    };
    totalWorkingDays: number;
    estimatedTotalMinutes: number;
    estimatedTotalBaseWage: number;
    shiftCount: number;
  }>;
}

export interface DashboardSummary {
  year: number;
  month: number;
  activeEmployeesCount: number;
  totalWorkingMinutes: number;
  totalWorkingHours: number;
  estimatedMonthlyPayrollKrw: number;
}

export interface DashboardStatistics {
  monthlyTrends: Array<{
    year: number;
    month: number;
    totalWorkingMinutes: number;
    totalWorkingHours: number;
    estimatedBaseWage: number;
    finalizedBaseWage: number;
    paidBaseWage: number;
  }>;
  currentMonth: { year: number; month: number };
  employeeSummaries: Array<{
    employee: { id: string; username: string; fullName: string };
    totalWorkingMinutes: number;
    totalWorkingHours: number;
    estimatedBaseWage: number;
  }>;
}

export interface RestaurantSettings {
  id: number;
  name: string;
  address: string | null;
  phone: string | null;
  timezone: string;
  currency: string;
  defaultLocale: AppLocale;
  updatedAt: string;
}

export interface AdminSummary {
  totalBranches: number;
  activeBranches: number;
  inactiveBranches: number;
  totalEmployees: number;
}

export interface AdminOwnerRecord {
  id: string;
  username: string;
  email: string | null;
  fullName: string;
  phone: string | null;
  role: string;
  isActive: boolean;
  deactivationReason: string | null;
  deactivatedAt: string | null;
  deletedAt?: string | null;
  mustChangePassword: boolean;
  locale: AppLocale;
  createdAt: string;
  updatedAt: string;
  branch: {
    id: number;
    name: string;
    address: string | null;
    phone: string | null;
    timezone: string;
    currency: string;
  } | null;
  employeeCount: number;
}

export interface AdminBranchEmployeeRow {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  hourlyWage: number | null;
  isActive: boolean;
  createdAt: string;
  periodWorkingMinutes: number;
  periodWorkingDays: number;
  periodEstimatedBaseWage: number;
  allTimeWorkingMinutes: number;
}

export interface AdminBranchDetail {
  owner: AdminOwnerRecord;
  period: {
    year: number;
    month: number;
  };
  branchTotals: {
    totalEmployees: number;
    activeEmployees: number;
    periodWorkingMinutes: number;
    periodEstimatedBaseWage: number;
    allTimeWorkingMinutes: number;
  };
  employees: AdminBranchEmployeeRow[];
}

export type { AuthUserSummary, EmployeeSummary };
