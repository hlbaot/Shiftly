import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmployeeWorkSummary } from "./employee-work-summary";

export function EmployeeCalendarPlaceholder({ year, month }: { year?: number; month?: number }) {
  const weeks =
    year === undefined || month === undefined
      ? 5
      : Math.ceil(
          (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() +
            new Date(Date.UTC(year, month, 0)).getUTCDate()) /
            7,
        );

  return (
    <div
      aria-hidden="true"
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 sm:h-auto"
    >
      <div className="h-[30px] shrink-0 bg-white sm:bg-slate-50" />
      {Array.from({ length: weeks }, (_, week) => (
        <div
          key={week}
          className="employee-calendar-placeholder-week grid min-h-0 flex-1 grid-cols-7 divide-x divide-slate-200 border-t border-slate-200 sm:flex-none"
        >
          {Array.from({ length: 7 }, (_, day) => (
            <div key={day} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmployeeWorkPlaceholder() {
  return (
    <Card
      className="flex h-[calc(100dvh-7.85rem-env(safe-area-inset-bottom))] flex-col overflow-hidden rounded-xl p-0 shadow-none sm:block sm:h-auto sm:rounded-2xl"
      aria-busy="true"
    >
      <div className="flex h-[52px] shrink-0 items-center justify-between px-2.5 sm:h-[58px] sm:px-4">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-8 w-24" />
      </div>
      <EmployeeWorkSummary loading />
      <div className="min-h-0 flex-1 px-2 pb-2 sm:flex-none sm:px-4 sm:pb-4">
        <EmployeeCalendarPlaceholder />
      </div>
    </Card>
  );
}
