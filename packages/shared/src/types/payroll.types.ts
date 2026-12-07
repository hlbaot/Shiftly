import { PayrollItemPaymentStatus, PayrollPeriodStatus } from "../enums/payroll-status.enum";

export interface PayrollPeriodSummary {
  id: string;
  year: number;
  month: number;
  status: PayrollPeriodStatus;
  finalizedAt: string | null;
  paidAt: string | null;
  paymentNote: string | null;
}

export interface PayrollItemSummary {
  id: string;
  payrollPeriodId: string;
  userId: string;
  year: number;
  month: number;
  totalWorkingMinutes: number;
  totalWorkingDays: number;
  baseWageAmount: number;
  paymentStatus: PayrollItemPaymentStatus;
  paidAt: string | null;
}
