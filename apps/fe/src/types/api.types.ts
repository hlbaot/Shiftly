import type {
  AppLocale,
  AuthUserSummary,
  EmployeeSummary,
  PayrollItemPaymentStatus,
  PayrollPeriodStatus,
  WorkLogAction,
  WorkLogStatus,
} from "@shiftly/shared";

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
  status: WorkLogStatus;
  isLocked: boolean;
  payrollItemId: string | null;
  employeeNote: string | null;
  reviewerNote: string | null;
  reviewedById: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  employee?: {
    id: string;
    username: string;
    fullName: string;
  };
}

export interface WorkLogAuditRecord {
  id: string;
  workLogId: string;
  actorId: string;
  action: WorkLogAction;
  previousData: Record<string, unknown> | null;
  newData: Record<string, unknown> | null;
  note: string | null;
  createdAt: string;
  actor: {
    id: string;
    username: string;
    fullName: string;
    role: string;
  };
}

export interface PayrollItemRecord {
  id: string;
  payrollPeriodId: string;
  userId: string;
  year: number;
  month: number;
  totalWorkingMinutes: number;
  totalWorkingDays: number;
  baseWageAmount: number;
  rateBreakdown: Array<{ hourlyWage: number; workingMinutes: number }> | null;
  paymentStatus: PayrollItemPaymentStatus;
  paidAt: string | null;
  paymentNote: string | null;
  createdAt: string;
  user?: {
    id: string;
    username: string;
    fullName: string;
    hourlyWage?: number | null;
  };
  payrollPeriod?: {
    id: string;
    status: PayrollPeriodStatus;
    finalizedAt: string | null;
    paidAt: string | null;
  };
  workLogs?: WorkLogRecord[];
  complianceNotice?: string;
}

export interface EmployeePayrollSummary {
  year: number;
  month: number;
  periodStatus: PayrollPeriodStatus;
  hourlyWage: number | null;
  totalWorkingDays: number;
  approvedMinutes: number;
  approvedBaseWage: number;
  pendingMinutes: number;
  pendingBaseWage: number;
  correctionRequestedMinutes: number;
  correctionRequestedBaseWage: number;
  estimatedTotalMinutes: number;
  estimatedTotalBaseWage: number;
  finalizedItem: PayrollItemRecord | null;
  complianceNotice: string;
}

export interface OwnerPayrollSummary {
  year: number;
  month: number;
  periodStatus: PayrollPeriodStatus;
  finalizedAt: string | null;
  paidAt: string | null;
  totalWorkingDays: number;
  approvedMinutes: number;
  approvedBaseWage: number;
  pendingMinutes: number;
  pendingBaseWage: number;
  correctionRequestedMinutes: number;
  correctionRequestedBaseWage: number;
  estimatedTotalMinutes: number;
  estimatedTotalBaseWage: number;
  employeeCount: number;
  employees: Array<{
    employee: {
      id: string;
      username: string;
      fullName: string;
      hourlyWage: number | null;
    };
    totalWorkingDays: number;
    approvedMinutes: number;
    approvedBaseWage: number;
    pendingMinutes: number;
    pendingBaseWage: number;
    correctionRequestedMinutes: number;
    correctionRequestedBaseWage: number;
    estimatedTotalMinutes: number;
    estimatedTotalBaseWage: number;
    finalizedItem: PayrollItemRecord | null;
  }>;
  complianceNotice: string;
}

export interface DashboardSummary {
  year: number;
  month: number;
  activeEmployeesCount: number;
  totalWorkingMinutes: number;
  totalWorkingHours: number;
  approvedWorkingMinutes: number;
  pendingWorkingMinutes: number;
  estimatedMonthlyPayrollKrw: number;
  pendingReviewsCount: number;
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
