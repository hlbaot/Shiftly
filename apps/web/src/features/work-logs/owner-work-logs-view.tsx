"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { WorkLogStatus } from "@shiftly/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  History,
  Lock,
  MessageSquareWarning,
  Pencil,
  Plus,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PaginationControls } from "@/components/common/pagination-controls";
import { PageHeader } from "@/components/common/page-header";
import { WorkLogStatusBadge } from "@/components/common/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { TableSkeleton } from "@/components/ui/skeleton";
import { TimePickerField } from "@/components/ui/time-picker-field";
import { getTranslatedErrorMessage } from "@/lib/error-helper";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import { getCurrentKstDateStr, getCurrentKstYearMonth, getMonthBoundsYmd } from "@/lib/kst";
import { employeesService } from "@/features/employees/employees.service";
import { workLogsService } from "./work-logs.service";
import { invalidateWorkLogs } from "./invalidate-work-logs";
import { WorkRecordFormDialog } from "./work-record-form-dialog";
import { useWorkLogsStore } from "./work-logs-store";
import type { WorkLogRecord } from "@/types/api.types";

const requestCorrectionSchema = z.object({
  reviewerNote: z.string().trim().min(1),
});

const correctWorkLogSchema = z.object({
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  reviewerNote: z.string().trim().optional(),
});

export function OwnerWorkLogsView() {
  const t = useTranslations("owner.workLogs");
  const tWork = useTranslations("employee.work");
  const tStatus = useTranslations("status");
  const tCommon = useTranslations("common");
  const tVal = useTranslations("validation");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "en" | "ko";
  const queryClient = useQueryClient();

  const currentKst = getCurrentKstYearMonth();
  const initialBounds = getMonthBoundsYmd(currentKst.year, currentKst.month);

  const [page, setPage] = useState(1);
  const [employeeId, setEmployeeId] = useState("");
  const [fromDate, setFromDate] = useState(initialBounds.from);
  const [toDate, setToDate] = useState(initialBounds.to);
  const [statusFilter, setStatusFilter] = useState<string>("");

  const [selectedLog, setSelectedLog] = useState<WorkLogRecord | null>(null);
  const [reqFixLog, setReqFixLog] = useState<WorkLogRecord | null>(null);
  const [correctLog, setCorrectLog] = useState<WorkLogRecord | null>(null);
  const [auditLogId, setAuditLogId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const employeesQuery = useQuery({
    queryKey: ["employees", "filter-list"],
    queryFn: () => employeesService.listForFilter(),
  });

  const logsQuery = useQuery({
    queryKey: ["work-logs", "owner-list", page, employeeId, fromDate, toDate, statusFilter],
    queryFn: () =>
      workLogsService.list({
        page,
        limit: 10,
        ...(employeeId ? { employeeId } : {}),
        ...(fromDate ? { from: fromDate } : {}),
        ...(toDate ? { to: toDate } : {}),
        ...(statusFilter ? { status: statusFilter as WorkLogStatus } : {}),
      }),
  });

  const auditsQuery = useQuery({
    queryKey: ["work-logs", "audits", auditLogId],
    queryFn: () => workLogsService.getAudits(auditLogId!),
    enabled: Boolean(auditLogId),
  });

  const reqFixForm = useForm<z.infer<typeof requestCorrectionSchema>>({
    resolver: zodResolver(requestCorrectionSchema),
  });

  const correctForm = useForm<
    z.input<typeof correctWorkLogSchema>,
    unknown,
    z.output<typeof correctWorkLogSchema>
  >({
    resolver: zodResolver(correctWorkLogSchema),
  });

  const [corrStart, corrEnd] = useWatch({
    control: correctForm.control,
    name: ["startTime", "endTime"],
  });

  const onErrorToast = (error: unknown) => {
    toast.error(
      getTranslatedErrorMessage(
        error,
        (k) => tErr(k),
        (k) => tErr.has(k),
      ),
    );
  };

  const invalidateAll = () => {
    void invalidateWorkLogs(queryClient);
  };

  const approveMutation = useMutation({
    mutationFn: (id: string) => workLogsService.review(id, { decision: "APPROVE" }),
    onSuccess: (record) => {
      toast.success(t("approvedToast"));
      useWorkLogsStore.getState().upsert(record);
      setSelectedLog(null);
      invalidateAll();
    },
    onError: onErrorToast,
  });

  const reqFixMutation = useMutation({
    mutationFn: ({ id, reviewerNote }: { id: string; reviewerNote: string }) =>
      workLogsService.review(id, { decision: "REQUEST_CORRECTION", reviewerNote }),
    onSuccess: (record) => {
      toast.success(t("correctionRequestedToast"));
      useWorkLogsStore.getState().upsert(record);
      setReqFixLog(null);
      setSelectedLog(null);
      reqFixForm.reset();
      invalidateAll();
    },
    onError: onErrorToast,
  });

  const correctMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: z.output<typeof correctWorkLogSchema> }) =>
      workLogsService.review(id, {
        decision: "CORRECT",
        workDate: values.workDate,
        startTime: values.startTime,
        endTime: values.endTime,
        unpaidBreakMinutes: 0,
        ...(values.reviewerNote ? { reviewerNote: values.reviewerNote } : {}),
      }),
    onSuccess: (record) => {
      toast.success(t("correctedToast"));
      useWorkLogsStore.getState().upsert(record);
      setCorrectLog(null);
      setSelectedLog(null);
      invalidateAll();
    },
    onError: onErrorToast,
  });

  const openCorrectDialog = (log: WorkLogRecord) => {
    correctForm.reset({
      workDate: log.workDate,
      startTime: log.startTime,
      endTime: log.endTime,
      reviewerNote: log.reviewerNote ?? "",
    });
    setCorrectLog(log);
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("subtitle")} />
      <button
        type="button"
        onClick={() => setAddOpen(true)}
        disabled={!employeesQuery.data?.length}
        aria-label={tWork("addWork")}
        title={tWork("addWork")}
        className="fixed right-5 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-30 flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-[#2563EB] text-white shadow-xl transition-transform hover:bg-[#1D4ED8] active:scale-95 disabled:pointer-events-none disabled:opacity-50 sm:right-8 sm:bottom-8"
      >
        <Plus className="h-6 w-6" aria-hidden="true" />
      </button>
      <WorkRecordFormDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        initialDate={getCurrentKstDateStr()}
        editingRecord={null}
        employeeOptions={employeesQuery.data ?? []}
        defaultEmployeeId={employeeId}
      />

      <Card className="p-3 sm:p-4">
        <div className="grid grid-cols-10 gap-2.5 lg:grid-cols-12 lg:gap-3">
          <div className="col-span-7 order-1 min-w-0 lg:col-span-4">
            <Label htmlFor="wl-emp">{t("employee")}</Label>
            <Select
              id="wl-emp"
              value={employeeId}
              onChange={(e) => {
                setEmployeeId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{tCommon("all")}</option>
              {employeesQuery.data?.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </Select>
          </div>
          <div className="col-span-5 order-3 min-w-0 lg:order-2 lg:col-span-3">
            <Label htmlFor="wl-from">{t("fromDate")}</Label>
            <Input
              id="wl-from"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-span-5 order-4 min-w-0 lg:order-3 lg:col-span-3">
            <Label htmlFor="wl-to">{t("toDate")}</Label>
            <Input
              id="wl-to"
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-span-3 order-2 min-w-0 lg:order-4 lg:col-span-2">
            <Label htmlFor="wl-status">{t("status")}</Label>
            <Select
              id="wl-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{tCommon("all")}</option>
              <option value={WorkLogStatus.PENDING}>{tStatus("pending")}</option>
              <option value={WorkLogStatus.APPROVED}>{tStatus("approved")}</option>
              <option value={WorkLogStatus.CORRECTION_REQUESTED}>
                {tStatus("needsCorrection")}
              </option>
            </Select>
          </div>
        </div>
      </Card>

      {logsQuery.isLoading ? (
        <TableSkeleton rows={5} />
      ) : logsQuery.isError ? (
        <ErrorState onRetry={() => void logsQuery.refetch()} />
      ) : (logsQuery.data?.items.length ?? 0) === 0 ? (
        <EmptyState title={tCommon("noData")} />
      ) : (
        <>
          {/* Desktop table */}
          <Card className="hidden overflow-hidden p-0 lg:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase text-[#64748B]">
                  <tr>
                    <th className="px-4 py-3.5">{t("employee")}</th>
                    <th className="px-4 py-3.5">{t("date")}</th>
                    <th className="px-4 py-3.5">{t("timeRange")}</th>
                    <th className="px-4 py-3.5">{t("duration")}</th>
                    <th className="px-4 py-3.5">{t("estimatedWage")}</th>
                    <th className="px-4 py-3.5">{t("status")}</th>
                    <th className="px-4 py-3.5 text-right">{tCommon("actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {logsQuery.data?.items.map((log) => (
                    <tr key={log.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3.5 font-medium text-[#172033]">
                        {log.employee?.fullName ?? log.userId}
                      </td>
                      <td className="px-4 py-3.5 text-[#172033]">{log.workDate}</td>
                      <td className="px-4 py-3.5 text-[#64748B]">
                        {log.startTime}–{log.endTime}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-[#172033]">
                        {formatDurationMinutes(log.workingMinutes, locale)}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-[#059669]">
                        {formatKrw(log.estimatedBaseWage, locale)}
                      </td>
                      <td className="px-4 py-3.5">
                        <WorkLogStatusBadge status={log.status} isLocked={log.isLocked} />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => setSelectedLog(log)}>
                            {tCommon("viewDetails")}
                          </Button>
                          {!log.isLocked && log.status !== "APPROVED" ? (
                            <Button
                              size="sm"
                              onClick={() => approveMutation.mutate(log.id)}
                              isLoading={approveMutation.isPending}
                            >
                              {t("approve")}
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile cards */}
          <div className="space-y-3 lg:hidden">
            {logsQuery.data?.items.map((log) => (
              <Card key={log.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-[#172033]">
                      {log.employee?.fullName ?? log.userId}
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      {log.workDate} · {log.startTime}–{log.endTime}
                    </p>
                  </div>
                  <WorkLogStatusBadge status={log.status} isLocked={log.isLocked} />
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-[#E2E8F0] pt-3">
                  <div>
                    <p className="text-sm font-semibold text-[#059669]">
                      {formatKrw(log.estimatedBaseWage, locale)}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {formatDurationMinutes(log.workingMinutes, locale)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setSelectedLog(log)}>
                      {tCommon("viewDetails")}
                    </Button>
                    {!log.isLocked && log.status !== "APPROVED" ? (
                      <Button size="sm" onClick={() => approveMutation.mutate(log.id)}>
                        {t("approve")}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      <PaginationControls meta={logsQuery.data?.meta} onPageChange={setPage} />

      {/* Detail & Review Dialog */}
      <Dialog
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={selectedLog?.employee?.fullName ?? t("title")}
        variant="sheet"
      >
        {selectedLog ? (
          <div className="space-y-4 text-sm">
            {selectedLog.isLocked ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F4F6FA] p-3 text-xs text-[#64748B]">
                <Lock className="h-4 w-4 shrink-0" />
                <span>{t("finalizedReadOnly")}</span>
              </div>
            ) : null}

            {/* Summary Strip */}
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#64748B]">{selectedLog.workDate}</p>
                  <p className="text-sm font-semibold text-[#172033]">
                    {selectedLog.startTime} – {selectedLog.endTime}
                  </p>
                </div>
                <WorkLogStatusBadge status={selectedLog.status} isLocked={selectedLog.isLocked} />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[11px] font-medium text-[#64748B]">{t("estimatedWage")}</p>
                  <p className="mt-0.5 text-lg font-bold text-[#059669]">
                    {formatKrw(selectedLog.estimatedBaseWage, locale)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#64748B]">{t("duration")}</p>
                  <p className="mt-0.5 text-base font-semibold text-[#172033]">
                    {formatDurationMinutes(selectedLog.workingMinutes, locale)}
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    {t("rate")}: {formatKrw(selectedLog.hourlyWageSnapshot, locale)}
                  </p>
                </div>
              </div>
            </div>

            {selectedLog.employeeNote ? (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
                <p className="text-xs font-medium text-[#64748B]">{t("employeeNote")}</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-[#172033]">
                  {selectedLog.employeeNote}
                </p>
              </div>
            ) : null}

            {selectedLog.reviewerNote ? (
              <div className="rounded-xl border border-amber-200 bg-[#FEF3C7]/60 p-3">
                <p className="text-xs font-medium text-[#92400E]">{t("reviewerNote")}</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-[#92400E]">
                  {selectedLog.reviewerNote}
                </p>
              </div>
            ) : null}

            <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
              {!selectedLog.isLocked && selectedLog.status !== "APPROVED" ? (
                <Button
                  className="w-full"
                  onClick={() => approveMutation.mutate(selectedLog.id)}
                  isLoading={approveMutation.isPending}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {t("approve")}
                </Button>
              ) : null}

              {!selectedLog.isLocked ? (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    className="w-full px-2 text-xs sm:text-sm"
                    onClick={() => openCorrectDialog(selectedLog)}
                  >
                    <Pencil className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{t("correct")}</span>
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full px-2 text-xs text-amber-700 hover:bg-amber-50 sm:text-sm"
                    onClick={() => {
                      reqFixForm.reset({ reviewerNote: "" });
                      setReqFixLog(selectedLog);
                    }}
                  >
                    <MessageSquareWarning className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{t("requestCorrection")}</span>
                  </Button>
                </div>
              ) : null}

              <Button
                variant="outline"
                className="w-full text-[#64748B]"
                onClick={() => setAuditLogId(selectedLog.id)}
              >
                <History className="h-4 w-4" />
                {t("auditHistory")}
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>

      {/* Request Correction Dialog */}
      <Dialog
        open={Boolean(reqFixLog)}
        onClose={() => setReqFixLog(null)}
        title={t("requestCorrection")}
      >
        <form
          onSubmit={reqFixForm.handleSubmit((v) => {
            if (reqFixLog) {
              reqFixMutation.mutate({ id: reqFixLog.id, reviewerNote: v.reviewerNote });
            }
          })}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="req-fix-note">{t("reviewerNote")}</Label>
            <Textarea id="req-fix-note" {...reqFixForm.register("reviewerNote")} />
            {reqFixForm.formState.errors.reviewerNote ? (
              <p className="mt-1 text-xs text-red-600">{tVal("reviewerNoteRequired")}</p>
            ) : null}
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setReqFixLog(null)}>
              {tCommon("cancel")}
            </Button>
            <Button type="submit" isLoading={reqFixMutation.isPending}>
              {tCommon("confirm")}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Direct Correction Dialog */}
      <Dialog open={Boolean(correctLog)} onClose={() => setCorrectLog(null)} title={t("correct")}>
        <form
          onSubmit={correctForm.handleSubmit((v) => {
            if (correctLog) {
              correctMutation.mutate({ id: correctLog.id, values: v });
            }
          })}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="corr-date">{t("date")}</Label>
            <Input id="corr-date" type="date" {...correctForm.register("workDate")} />
          </div>
          <div className="grid grid-cols-2 gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3">
            <TimePickerField
              id="corr-start"
              label={tWork("startTime")}
              value={corrStart ?? "09:00"}
              onChange={(next) =>
                correctForm.setValue("startTime", next, {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
            />
            <TimePickerField
              id="corr-end"
              label={tWork("endTime")}
              value={corrEnd ?? "18:00"}
              onChange={(next) =>
                correctForm.setValue("endTime", next, {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
            />
          </div>
          <div>
            <Label htmlFor="corr-note">{t("reviewerNote")}</Label>
            <Textarea id="corr-note" {...correctForm.register("reviewerNote")} />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setCorrectLog(null)}>
              {tCommon("cancel")}
            </Button>
            <Button type="submit" isLoading={correctMutation.isPending}>
              {tCommon("save")}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Audit History Dialog */}
      <Dialog
        open={Boolean(auditLogId)}
        onClose={() => setAuditLogId(null)}
        title={t("auditHistory")}
      >
        {auditsQuery.isLoading ? (
          <TableSkeleton rows={3} />
        ) : auditsQuery.isError ? (
          <ErrorState onRetry={() => void auditsQuery.refetch()} />
        ) : (auditsQuery.data?.length ?? 0) === 0 ? (
          <EmptyState title={tCommon("noData")} />
        ) : (
          <div className="space-y-3">
            {auditsQuery.data?.map((entry) => (
              <div key={entry.id} className="rounded-xl border border-[#E2E8F0] p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="blue">{entry.action}</Badge>
                  <span className="text-xs text-[#64748B]">
                    {new Date(entry.createdAt).toLocaleString(locale === "ko" ? "ko-KR" : "en-US", {
                      timeZone: "Asia/Seoul",
                    })}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#64748B]">
                  {entry.actor.fullName} (@{entry.actor.username})
                </p>
                {entry.note ? <p className="mt-1 text-sm text-[#172033]">{entry.note}</p> : null}
              </div>
            ))}
          </div>
        )}
      </Dialog>
    </div>
  );
}
