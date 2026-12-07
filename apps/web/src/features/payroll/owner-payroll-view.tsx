"use client";

import { PayrollPeriodStatus } from "@shiftly/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Inbox,
  Lock,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PaginationControls } from "@/components/common/pagination-controls";
import { PageHeader } from "@/components/common/page-header";
import { PayrollStatusBadge, WorkLogStatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import { CardSkeleton, Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { buildEmployeeColorMap } from "@/lib/employee-colors";
import { getTranslatedErrorMessage } from "@/lib/error-helper";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import { formatMonthYearLabel, getCurrentKstYearMonth, getMonthBoundsYmd } from "@/lib/kst";
import { cn } from "@/lib/utils";
import { workLogsService } from "@/features/work-logs/work-logs.service";
import { payrollService } from "./payroll.service";
import type { PayrollItemRecord } from "@/types/api.types";

function MobileInlineEmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-6 text-center sm:hidden">
      <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-[#EFF6FF] text-[#2563EB]">
        <Inbox className="h-4 w-4" aria-hidden="true" />
      </div>
      <p className="text-sm font-medium text-[#172033]">{title}</p>
      <p className="mt-0.5 max-w-xs text-xs text-[#64748B]">{description}</p>
    </div>
  );
}

export function OwnerPayrollView() {
  const t = useTranslations("owner.payroll");
  const tCommon = useTranslations("common");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "en" | "ko";
  const queryClient = useQueryClient();

  const currentKst = getCurrentKstYearMonth();
  const [page, setPage] = useState(1);
  const [selectedPeriod, setSelectedPeriod] = useState(
    `${currentKst.year}-${String(currentKst.month).padStart(2, "0")}`,
  );
  const [selYear, selMonth] = selectedPeriod.split("-").map(Number);
  const year = selYear ?? currentKst.year;
  const month = selMonth ?? currentKst.month;

  const [finalizeOpen, setFinalizeOpen] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [payTarget, setPayTarget] = useState<PayrollItemRecord | null>(null);
  const [paymentNote, setPaymentNote] = useState("");
  const [warningExpanded, setWarningExpanded] = useState(false);

  const monthOptions = Array.from({ length: 12 }).map((_, idx) => {
    const d = new Date(Date.UTC(currentKst.year, currentKst.month - 1 - idx, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    return {
      value: `${y}-${String(m).padStart(2, "0")}`,
      label: formatMonthYearLabel(y, m, locale),
    };
  });

  const summaryQuery = useQuery({
    queryKey: ["payroll", "owner-summary", year, month],
    queryFn: () => payrollService.getOwnerSummary({ year, month }),
  });

  const historyQuery = useQuery({
    queryKey: ["payroll", "list-all", page],
    queryFn: () => payrollService.list({ page, limit: 30 }),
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

  const finalizeMutation = useMutation({
    mutationFn: () => payrollService.finalize({ year, month }),
    onSuccess: () => {
      toast.success(t("finalizedToast"));
      setFinalizeOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["payroll"] });
      void queryClient.invalidateQueries({ queryKey: ["work-logs"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: onErrorToast,
  });

  const finalizeEmployeeMutation = useMutation({
    mutationFn: (employeeId: string) => payrollService.finalize({ year, month, employeeId }),
    onSuccess: () => {
      toast.success(t("finalizeEmployeeToast"));
      setSelectedEmployeeId(null);
      void queryClient.invalidateQueries({ queryKey: ["payroll"] });
      void queryClient.invalidateQueries({ queryKey: ["work-logs"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: onErrorToast,
  });

  const bounds = useMemo(() => getMonthBoundsYmd(year, month), [year, month]);

  const selectedEmployeeLogsQuery = useQuery({
    queryKey: ["work-logs", "payroll-employee-detail", selectedEmployeeId, bounds.from, bounds.to],
    queryFn: ({ signal }) =>
      workLogsService.calendar(
        { from: bounds.from, to: bounds.to, employeeId: selectedEmployeeId! },
        signal,
      ),
    enabled: Boolean(selectedEmployeeId),
  });

  const markPaidMutation = useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      payrollService.markPaid(id, note || undefined),
    onSuccess: () => {
      toast.success(t("paidToast"));
      setPayTarget(null);
      setPaymentNote("");
      void queryClient.invalidateQueries({ queryKey: ["payroll"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: onErrorToast,
  });

  const summary = summaryQuery.data;
  const pendingMinutes =
    (summary?.pendingMinutes ?? 0) + (summary?.correctionRequestedMinutes ?? 0);
  const isOpenPeriod = summary?.periodStatus === PayrollPeriodStatus.OPEN;
  const finalizeDisabled = pendingMinutes > 0 || (summary?.employees.length ?? 0) === 0;
  const selectedPeriodLabel = formatMonthYearLabel(year, month, locale);

  const employeeColorMap = useMemo(
    () => buildEmployeeColorMap((summary?.employees ?? []).map((entry) => entry.employee.id)),
    [summary?.employees],
  );

  const selectedEntry = useMemo(
    () => summary?.employees.find((entry) => entry.employee.id === selectedEmployeeId) ?? null,
    [summary?.employees, selectedEmployeeId],
  );
  const selectedEntryPendingMinutes =
    (selectedEntry?.pendingMinutes ?? 0) + (selectedEntry?.correctionRequestedMinutes ?? 0);
  const selectedEntryLogs = useMemo(
    () =>
      [...(selectedEmployeeLogsQuery.data ?? [])].sort(
        (a, b) => a.workDate.localeCompare(b.workDate) || a.startTime.localeCompare(b.startTime),
      ),
    [selectedEmployeeLogsQuery.data],
  );

  return (
    <div className="space-y-3 pb-24 sm:space-y-6 sm:pb-0">
      {/* Mobile Header (< 640px) */}
      <div className="space-y-2.5 sm:hidden">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#172033]">{t("title")}</h1>
          <p className="mt-0.5 hidden line-clamp-1 text-xs text-[#64748B] min-[380px]:block">
            {t("subtitle")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Select
              aria-label="Select payroll month"
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="min-h-[42px] rounded-xl text-sm font-medium"
            >
              {monthOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
          {isOpenPeriod ? (
            <Button
              size="icon"
              onClick={() => setFinalizeOpen(true)}
              disabled={finalizeDisabled}
              aria-label={t("finalize")}
              title={t("finalize")}
              className="h-[42px] w-[42px] shrink-0 rounded-xl"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>

      {/* Tablet & Desktop Header (>= 640px) */}
      <div className="hidden sm:block">
        <PageHeader
          title={t("title")}
          description={t("subtitle")}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-48">
                <Select
                  aria-label="Select payroll month"
                  value={selectedPeriod}
                  onChange={(e) => setSelectedPeriod(e.target.value)}
                >
                  {monthOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>
              {isOpenPeriod ? (
                <Button onClick={() => setFinalizeOpen(true)} disabled={finalizeDisabled}>
                  <Lock className="h-4 w-4" />
                  {t("finalize")}
                </Button>
              ) : null}
            </div>
          }
        />
      </div>

      {/* Base wage compliance disclaimer — collapsible on mobile, full on tablet/desktop */}
      <div className="rounded-xl border border-amber-200/80 bg-[#FEF3C7]/60 px-3.5 py-2.5 text-[#92400E] sm:hidden">
        <button
          type="button"
          onClick={() => setWarningExpanded((prev) => !prev)}
          aria-expanded={warningExpanded}
          aria-controls="payroll-compliance-details"
          className="flex min-h-[28px] w-full cursor-pointer items-center justify-between gap-2 text-left text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
        >
          <span className="flex min-w-0 items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t("complianceShort")}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold">
            {warningExpanded ? t("hideDetails") : t("details")}
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 transition-transform duration-150",
                warningExpanded && "rotate-180",
              )}
              aria-hidden="true"
            />
          </span>
        </button>
        {warningExpanded ? (
          <p
            id="payroll-compliance-details"
            className="mt-2 border-t border-amber-200/70 pt-2 text-xs leading-relaxed text-[#92400E]"
          >
            {t("complianceWarning")}
          </p>
        ) : null}
      </div>

      <div className="hidden items-start gap-3 rounded-2xl border border-amber-200 bg-[#FEF3C7]/70 p-4 text-sm text-[#92400E] sm:flex">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p>{t("complianceWarning")}</p>
      </div>

      {summaryQuery.isLoading ? (
        <>
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:hidden">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Skeleton className="h-3 w-20" />
                <Skeleton className="mt-1.5 h-6 w-16" />
              </div>
              <div>
                <Skeleton className="h-3 w-20" />
                <Skeleton className="mt-1.5 h-6 w-16" />
              </div>
            </div>
          </div>
          <div className="hidden gap-4 sm:grid sm:grid-cols-3">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
        </>
      ) : summaryQuery.isError || !summary ? (
        <ErrorState onRetry={() => void summaryQuery.refetch()} />
      ) : (
        <>
          {/* Mobile Unified KPI Block (< 640px) */}
          <section
            aria-label={t("periodStatus")}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:hidden"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#64748B]">{t("periodStatus")}</span>
              <PayrollStatusBadge status={summary.periodStatus} compact />
            </div>
            <div className="grid grid-cols-2 divide-x divide-[#E2E8F0] border-t border-[#E2E8F0] pt-3">
              <div className="min-w-0 pr-3">
                <p className="truncate text-xs text-[#64748B]">{t("workingHoursShort")}</p>
                <p className="mt-0.5 truncate text-lg font-semibold tabular-nums text-[#172033]">
                  {formatDurationMinutes(summary.estimatedTotalMinutes, locale)}
                </p>
              </div>
              <div className="min-w-0 pl-3">
                <p className="truncate text-xs text-[#64748B]">{t("pendingShort")}</p>
                <p
                  className={cn(
                    "mt-0.5 truncate text-lg font-semibold tabular-nums",
                    pendingMinutes > 0 ? "text-[#B45309]" : "text-[#172033]",
                  )}
                >
                  {formatDurationMinutes(pendingMinutes, locale)}
                </p>
              </div>
            </div>
          </section>

          {/* Tablet & Desktop KPI Cards (>= 640px) */}
          <div className="hidden gap-4 sm:grid sm:grid-cols-3">
            <Card>
              <p className="text-xs font-medium text-[#64748B]">{t("totalHours")}</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#172033]">
                {formatDurationMinutes(summary.estimatedTotalMinutes, locale)}
              </p>
            </Card>
            <Card>
              <p className="text-xs font-medium text-[#64748B]">{t("pendingHours")}</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#172033]">
                {formatDurationMinutes(pendingMinutes, locale)}
              </p>
            </Card>
            <Card>
              <p className="text-xs font-medium text-[#64748B]">{t("periodStatus")}</p>
              <div className="mt-2">
                <PayrollStatusBadge status={summary.periodStatus} />
              </div>
            </Card>
          </div>

          {/* Employee Payroll List */}
          <Card className="p-4 shadow-none sm:p-5 sm:shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4">
              <h2 className="text-base font-semibold text-[#172033]">{selectedPeriodLabel}</h2>
              <span className="shrink-0 text-xs font-medium text-[#64748B]">
                {t("employeeCount", { count: summary.employees.length })}
              </span>
            </div>

            {summary.employees.length === 0 ? (
              <>
                <MobileInlineEmptyState
                  title={tCommon("noData")}
                  description={t("emptyEmployeesDesc")}
                />
                <div className="hidden sm:block">
                  <EmptyState title={tCommon("noData")} />
                </div>
              </>
            ) : (
              <div className="divide-y divide-[#E2E8F0]">
                {summary.employees.map((entry) => {
                  const finalized = entry.finalizedItem;
                  const amount = finalized
                    ? finalized.baseWageAmount
                    : entry.estimatedTotalBaseWage;
                  const itemStatus = finalized
                    ? finalized.paymentStatus === "PAID"
                      ? PayrollPeriodStatus.PAID
                      : PayrollPeriodStatus.FINALIZED
                    : PayrollPeriodStatus.OPEN;
                  const avatarColor = employeeColorMap.get(entry.employee.id);
                  const initial = (entry.employee.fullName || "?").slice(0, 1).toUpperCase();

                  return (
                    <div key={entry.employee.id}>
                      {/* Mobile compact row (< 640px) — tap to inspect shifts & finalize */}
                      <div className="sm:hidden">
                        <button
                          type="button"
                          onClick={() => setSelectedEmployeeId(entry.employee.id)}
                          className="-mx-4 flex min-h-[64px] w-[calc(100%+2rem)] cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors active:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB]"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <span
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                              style={{
                                backgroundColor: avatarColor?.bg ?? "#EFF6FF",
                                color: avatarColor?.text ?? "#1E40AF",
                              }}
                              aria-hidden="true"
                            >
                              {initial}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-[#172033]">
                                {entry.employee.fullName}
                              </p>
                              <p className="truncate text-xs text-[#64748B]">
                                {formatDurationMinutes(entry.estimatedTotalMinutes, locale)} ·{" "}
                                {t("daysShort", { count: entry.totalWorkingDays })}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <div className="flex flex-col items-end gap-1 text-right">
                              <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-[#172033]">
                                {formatKrw(amount, locale)}
                              </span>
                              <PayrollStatusBadge status={itemStatus} compact />
                            </div>
                            <ChevronRight
                              className="h-4 w-4 shrink-0 text-[#94A3B8]"
                              aria-hidden="true"
                            />
                          </div>
                        </button>
                      </div>

                      {/* Tablet & Desktop row (>= 640px) */}
                      <div className="hidden items-center justify-between gap-3 py-4 sm:flex">
                        <button
                          type="button"
                          onClick={() => setSelectedEmployeeId(entry.employee.id)}
                          className="min-w-0 flex-1 cursor-pointer rounded-lg text-left transition-colors hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                        >
                          <p className="truncate font-semibold text-[#172033]">
                            {entry.employee.fullName}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {formatDurationMinutes(entry.estimatedTotalMinutes, locale)} ·{" "}
                            {entry.totalWorkingDays} {t("workingDays")}
                          </p>
                        </button>
                        <div className="flex shrink-0 flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setSelectedEmployeeId(entry.employee.id)}
                            className="cursor-pointer text-right transition-colors hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                          >
                            <p className="whitespace-nowrap text-base font-bold tabular-nums text-[#172033]">
                              {formatKrw(amount, locale)}
                            </p>
                            <PayrollStatusBadge status={itemStatus} />
                          </button>

                          {finalized ? (
                            <div className="flex gap-2">
                              <Link
                                href={`/owner/payroll/${finalized.id}`}
                                className="inline-flex min-h-[38px] items-center rounded-lg border border-[#E2E8F0] px-3 text-xs font-medium text-[#172033] hover:bg-[#F4F6FA]"
                              >
                                {tCommon("viewDetails")}
                              </Link>
                              {finalized.paymentStatus !== "PAID" ? (
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    setPaymentNote("");
                                    setPayTarget(finalized);
                                  }}
                                >
                                  <CheckCircle2 className="h-4 w-4" />
                                  {t("markPaid")}
                                </Button>
                              ) : null}
                            </div>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedEmployeeId(entry.employee.id)}
                            >
                              <Lock className="h-3.5 w-3.5" />
                              {t("finalizeShort")}
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </>
      )}

      {/* Historical Payroll Records */}
      <Card className="p-4 shadow-none sm:p-5 sm:shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <h2 className="mb-3 text-base font-semibold text-[#172033] sm:mb-4">{t("history")}</h2>
        {historyQuery.isLoading ? (
          <TableSkeleton rows={4} />
        ) : historyQuery.isError ? (
          <ErrorState onRetry={() => void historyQuery.refetch()} />
        ) : (historyQuery.data?.items.length ?? 0) === 0 ? (
          <>
            <MobileInlineEmptyState
              title={t("emptyHistoryTitle")}
              description={t("emptyHistoryDesc")}
            />
            <div className="hidden sm:block">
              <EmptyState title={tCommon("noData")} />
            </div>
          </>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {historyQuery.data?.items.map((item) => {
              const historyStatus =
                item.paymentStatus === "PAID"
                  ? PayrollPeriodStatus.PAID
                  : PayrollPeriodStatus.FINALIZED;
              const finalizedDate = item.createdAt ? item.createdAt.slice(0, 10) : "";

              return (
                <div key={item.id}>
                  {/* Mobile compact history row (< 640px) */}
                  <Link
                    href={`/owner/payroll/${item.id}`}
                    className="-mx-4 flex min-h-[64px] items-center justify-between gap-3 px-4 py-2.5 transition-colors active:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] sm:hidden"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#172033]">
                        {formatMonthYearLabel(item.year, item.month, locale)} ·{" "}
                        {item.user?.fullName ?? item.userId}
                      </p>
                      <p className="truncate text-xs text-[#64748B]">
                        {formatDurationMinutes(item.totalWorkingMinutes, locale)}
                        {finalizedDate ? ` · ${finalizedDate}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <div className="flex flex-col items-end gap-1 text-right">
                        <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-[#172033]">
                          {formatKrw(item.baseWageAmount, locale)}
                        </span>
                        <PayrollStatusBadge status={historyStatus} compact />
                      </div>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-[#94A3B8]"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>

                  {/* Tablet & Desktop history row (>= 640px) */}
                  <div className="hidden flex-wrap items-center justify-between gap-3 py-3 sm:flex">
                    <div>
                      <p className="text-sm font-semibold text-[#172033]">
                        {formatMonthYearLabel(item.year, item.month, locale)} ·{" "}
                        {item.user?.fullName ?? item.userId}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {formatDurationMinutes(item.totalWorkingMinutes, locale)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="whitespace-nowrap text-sm font-bold tabular-nums text-[#172033]">
                        {formatKrw(item.baseWageAmount, locale)}
                      </span>
                      <PayrollStatusBadge status={historyStatus} />
                      <Link
                        href={`/owner/payroll/${item.id}`}
                        className="text-xs font-medium text-[#2563EB] hover:underline"
                      >
                        {tCommon("viewDetails")}
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <PaginationControls meta={historyQuery.data?.meta} onPageChange={setPage} />

      {/* Mobile Sticky Bottom Finalize Bar (< 640px) */}
      {summary && isOpenPeriod ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E2E8F0] bg-white/95 backdrop-blur-sm sm:hidden">
          <div className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
            <div className="min-w-0">
              <p className="truncate text-[11px] font-medium text-[#64748B]">
                {selectedPeriodLabel}
              </p>
              <p className="truncate text-sm font-semibold tabular-nums text-[#172033]">
                {formatDurationMinutes(summary.estimatedTotalMinutes, locale)}
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => setFinalizeOpen(true)}
              disabled={finalizeDisabled}
              className="min-h-[44px] shrink-0 rounded-xl px-4 text-sm"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              {t("finalizeShort")}
            </Button>
          </div>
        </div>
      ) : null}

      {/* Employee Payroll Detail & Individual Finalize Dialog */}
      <Dialog
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEmployeeId(null)}
        title={selectedEntry?.employee.fullName ?? ""}
        description={
          selectedEntry
            ? `@${selectedEntry.employee.username} · ${selectedPeriodLabel}`
            : undefined
        }
        variant="sheet"
      >
        {selectedEntry ? (
          <div className="space-y-4">
            {/* Summary Strip */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#64748B]">{t("workingHoursShort")}</p>
                <p className="mt-0.5 text-base font-semibold tabular-nums text-[#172033]">
                  {formatDurationMinutes(selectedEntry.estimatedTotalMinutes, locale)} ·{" "}
                  {t("daysShort", { count: selectedEntry.totalWorkingDays })}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                <span className="whitespace-nowrap text-xl font-bold tabular-nums text-[#2563EB]">
                  {formatKrw(
                    selectedEntry.finalizedItem
                      ? selectedEntry.finalizedItem.baseWageAmount
                      : selectedEntry.estimatedTotalBaseWage,
                    locale,
                  )}
                </span>
                <PayrollStatusBadge
                  status={
                    selectedEntry.finalizedItem
                      ? selectedEntry.finalizedItem.paymentStatus === "PAID"
                        ? PayrollPeriodStatus.PAID
                        : PayrollPeriodStatus.FINALIZED
                      : PayrollPeriodStatus.OPEN
                  }
                  compact
                />
              </div>
            </div>

            {/* Daily Work Breakdown */}
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                {t("dailyBreakdown")}
              </h3>
              {selectedEmployeeLogsQuery.isLoading ? (
                <TableSkeleton rows={3} />
              ) : selectedEmployeeLogsQuery.isError ? (
                <ErrorState onRetry={() => void selectedEmployeeLogsQuery.refetch()} />
              ) : selectedEntryLogs.length === 0 ? (
                <p className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-6 text-center text-xs text-[#64748B]">
                  {t("noWorkLogsForEmployee")}
                </p>
              ) : (
                <div className="max-h-60 divide-y divide-[#E2E8F0] overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white">
                  {selectedEntryLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium tabular-nums text-[#172033]">
                          {log.workDate}
                        </p>
                        <p className="text-xs tabular-nums text-[#64748B]">
                          {log.startTime}–{log.endTime} ·{" "}
                          {formatDurationMinutes(log.workingMinutes, locale)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                        <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-[#172033]">
                          {formatKrw(log.estimatedBaseWage, locale)}
                        </span>
                        <WorkLogStatusBadge status={log.status} isLocked={log.isLocked} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Pending warning if unfinalized */}
            {!selectedEntry.finalizedItem && selectedEntryPendingMinutes > 0 ? (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-[#FEF3C7]/70 p-3 text-xs text-[#92400E]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t("pendingBlockedEmployee")}</span>
              </div>
            ) : null}

            {/* Actions */}
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => setSelectedEmployeeId(null)}>
                {tCommon("close")}
              </Button>
              {selectedEntry.finalizedItem ? (
                <>
                  <Link
                    href={`/owner/payroll/${selectedEntry.finalizedItem.id}`}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-4 text-sm font-medium text-[#172033] hover:bg-[#F4F6FA]"
                  >
                    {tCommon("viewDetails")}
                  </Link>
                  {selectedEntry.finalizedItem.paymentStatus !== "PAID" ? (
                    <Button
                      onClick={() => {
                        const target = selectedEntry.finalizedItem!;
                        setSelectedEmployeeId(null);
                        setPaymentNote("");
                        setPayTarget(target);
                      }}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {t("markPaid")}
                    </Button>
                  ) : null}
                </>
              ) : (
                <Button
                  onClick={() => finalizeEmployeeMutation.mutate(selectedEntry.employee.id)}
                  disabled={
                    selectedEntryPendingMinutes > 0 || selectedEntry.approvedMinutes === 0
                  }
                  isLoading={finalizeEmployeeMutation.isPending}
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  {t("finalizeEmployee")}
                </Button>
              )}
            </div>
          </div>
        ) : null}
      </Dialog>

      {/* Finalize Confirmation (bottom sheet on mobile) */}
      <ConfirmDialog
        open={finalizeOpen}
        onClose={() => setFinalizeOpen(false)}
        onConfirm={() => finalizeMutation.mutate()}
        title={t("finalizeTitle")}
        description={t("finalizeDesc", { period: selectedPeriodLabel })}
        confirmLabel={t("finalize")}
        isPending={finalizeMutation.isPending}
        variant="sheet"
      />

      {/* Mark Paid Dialog */}
      <Dialog
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={t("markPaidTitle")}
        description={
          payTarget
            ? t("markPaidDesc", {
                name: payTarget.user?.fullName ?? "",
                amount: formatKrw(payTarget.baseWageAmount, locale),
              })
            : undefined
        }
        variant="sheet"
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="pay-note">{t("paymentNote")}</Label>
            <Input
              id="pay-note"
              value={paymentNote}
              onChange={(e) => setPaymentNote(e.target.value)}
            />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setPayTarget(null)}>
              {tCommon("cancel")}
            </Button>
            <Button
              onClick={() => {
                if (payTarget) {
                  markPaidMutation.mutate({ id: payTarget.id, note: paymentNote });
                }
              }}
              isLoading={markPaidMutation.isPending}
            >
              {t("markPaid")}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
