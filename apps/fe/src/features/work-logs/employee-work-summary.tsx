import { Clock, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import type { EmployeePayrollSummary } from "@/types/api.types";

export function EmployeeWorkSummary({
  summary,
  loading,
  onRetry,
}: {
  summary?: EmployeePayrollSummary;
  loading: boolean;
  onRetry?: () => void;
}) {
  const t = useTranslations("employee.work");
  const tCommon = useTranslations("common");
  const locale = useLocale() as "en" | "ko";

  return (
    <div
      className="mx-2 mb-2 shrink-0 rounded-xl border border-slate-200 bg-slate-50 sm:mx-4 sm:mb-3"
      aria-busy={loading}
    >
      {onRetry ? (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 sm:px-3">
          <p className="text-xs text-red-700" role="status">
            {tCommon("loadError")}
          </p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            {tCommon("retry")}
          </Button>
        </div>
      ) : (
        <>
          {/* Mobile: compact 1-line summary bar (≤ 44px) */}
          <div className="flex h-10 items-center justify-between gap-2 px-3 text-xs sm:hidden">
            {loading ? (
              <Skeleton className="h-4 w-full max-w-[240px]" />
            ) : (
              <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                <span className="truncate text-slate-600 tabular-nums">
                  {t("summaryHoursShort")}:{" "}
                  <strong className="font-semibold text-slate-900">
                    {formatDurationMinutes(summary?.estimatedTotalMinutes ?? 0, locale)}
                  </strong>
                </span>
                <span className="truncate whitespace-nowrap text-slate-600 tabular-nums">
                  {t("summaryWageShort")}:{" "}
                  <strong className="font-bold text-emerald-700">
                    {formatKrw(summary?.estimatedTotalBaseWage ?? 0, locale)}
                  </strong>
                </span>
              </div>
            )}
          </div>

          {/* Tablet & Desktop: standard 2-column summary bar */}
          <dl className="hidden grid-cols-2 divide-x divide-slate-200 sm:grid">
            <div className="relative min-w-0 px-2 py-2 pr-3 pl-[3.375rem]">
              <dt className="text-xs leading-tight font-medium text-slate-600">
                <span
                  className="absolute top-1/2 left-3 grid size-8 -translate-y-1/2 place-items-center rounded-lg bg-emerald-100 text-emerald-700"
                  aria-hidden="true"
                >
                  <Wallet className="size-4" />
                </span>
                {t("monthlySummaryWage")}
              </dt>
              <dd className="mt-0.5 text-lg leading-5 font-bold break-words text-emerald-700 tabular-nums">
                {loading ? (
                  <Skeleton className="my-0.5 h-4 w-14" />
                ) : (
                  formatKrw(summary?.estimatedTotalBaseWage ?? 0, locale)
                )}
              </dd>
            </div>
            <div className="relative min-w-0 px-2 py-2 pr-3 pl-[3.375rem]">
              <dt className="text-xs leading-tight font-medium text-slate-600">
                <span
                  className="absolute top-1/2 left-3 grid size-8 -translate-y-1/2 place-items-center rounded-lg bg-blue-100 text-blue-700"
                  aria-hidden="true"
                >
                  <Clock className="size-4" />
                </span>
                {t("monthlySummaryHours")}
              </dt>
              <dd className="mt-0.5 text-lg leading-5 font-bold break-words text-slate-900 tabular-nums">
                {loading ? (
                  <Skeleton className="my-0.5 h-4 w-14" />
                ) : (
                  formatDurationMinutes(summary?.estimatedTotalMinutes ?? 0, locale)
                )}
              </dd>
            </div>
          </dl>
        </>
      )}
    </div>
  );
}
