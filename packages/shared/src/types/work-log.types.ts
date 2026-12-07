import { WorkLogAction, WorkLogStatus } from "../enums/work-log-status.enum";

export interface WorkLogSummary {
  id: string;
  userId: string;
  workDate: string;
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
}

export interface WorkLogHistoryEntry {
  id: string;
  workLogId: string;
  actorId: string;
  action: WorkLogAction;
  note: string | null;
  createdAt: string;
}
