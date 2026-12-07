"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EmptyState } from "@/components/common/empty-state";
import { Card } from "@/components/ui/card";
import { TableSkeleton } from "@/components/ui/skeleton";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";

export interface EmployeeChartPoint {
  id: string;
  name: string;
  shortName: string;
  username: string;
  minutes: number;
  hours: number;
  wage: number;
  workingDays: number;
  color: string;
}

function EmployeeChartTooltip({
  active,
  payload,
  locale,
  hoursLabel,
  payLabel,
}: {
  active?: boolean;
  payload?: Array<{ payload?: EmployeeChartPoint }>;
  locale: "en" | "ko";
  hoursLabel: string;
  payLabel: string;
}) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs shadow-lg">
      <div className="mb-1.5 flex items-center gap-2">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: item.color }}
        />
        <div className="min-w-0">
          <p className="font-semibold text-[#172033]">{item.name}</p>
          <p className="text-[11px] text-[#64748B]">@{item.username}</p>
        </div>
      </div>
      <div className="space-y-1 border-t border-[#F1F5F9] pt-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#64748B]">{hoursLabel}</span>
          <span className="font-semibold text-[#172033]">
            {formatDurationMinutes(item.minutes, locale)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#64748B]">{payLabel}</span>
          <span className="font-semibold text-[#172033]">{formatKrw(item.wage, locale)}</span>
        </div>
      </div>
    </div>
  );
}

function EmployeeMetricChartCard({
  title,
  hint,
  monthLabel,
  data,
  dataKey,
  yAxisWidth,
  tickFormatter,
  isLoading,
  emptyTitle,
  locale,
  hoursLabel,
  payLabel,
}: {
  title: string;
  hint: string;
  monthLabel: string;
  data: EmployeeChartPoint[];
  dataKey: "hours" | "wage";
  yAxisWidth: number;
  tickFormatter: (value: number) => string;
  isLoading: boolean;
  emptyTitle: string;
  locale: "en" | "ko";
  hoursLabel: string;
  payLabel: string;
}) {
  return (
    <Card>
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[#172033]">{title}</h2>
          <p className="text-xs text-[#64748B]">{hint}</p>
        </div>
        <span className="shrink-0 rounded-full bg-[#F1F5F9] px-2.5 py-1 text-xs font-medium text-[#475569]">
          {monthLabel}
        </span>
      </div>
      {isLoading ? (
        <TableSkeleton rows={4} />
      ) : data.length === 0 ? (
        <EmptyState title={emptyTitle} />
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="shortName"
                interval={0}
                tick={{ fontSize: 12, fill: "#64748B" }}
                axisLine={{ stroke: "#CBD5E1" }}
                tickLine={false}
              />
              <YAxis
                width={yAxisWidth}
                tick={{ fontSize: 12, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={tickFormatter}
              />
              <Tooltip
                cursor={{ fill: "#F1F5F9" }}
                content={
                  <EmployeeChartTooltip
                    locale={locale}
                    hoursLabel={hoursLabel}
                    payLabel={payLabel}
                  />
                }
              />
              <Bar dataKey={dataKey} maxBarSize={48} radius={[6, 6, 0, 0]}>
                {data.map((entry) => (
                  <Cell key={entry.id} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

export function OwnerDashboardCharts({
  hoursTitle,
  hoursHint,
  payrollTitle,
  payrollHint,
  monthLabel,
  hoursByEmployee,
  earningsByEmployee,
  isLoading,
  emptyTitle,
  locale,
  hoursLabel,
  payLabel,
}: {
  hoursTitle: string;
  hoursHint: string;
  payrollTitle: string;
  payrollHint: string;
  monthLabel: string;
  hoursByEmployee: EmployeeChartPoint[];
  earningsByEmployee: EmployeeChartPoint[];
  isLoading: boolean;
  emptyTitle: string;
  locale: "en" | "ko";
  hoursLabel: string;
  payLabel: string;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <EmployeeMetricChartCard
        title={hoursTitle}
        hint={hoursHint}
        monthLabel={monthLabel}
        data={hoursByEmployee}
        dataKey="hours"
        yAxisWidth={52}
        tickFormatter={(value) => (locale === "ko" ? `${value}시간` : `${value}h`)}
        isLoading={isLoading}
        emptyTitle={emptyTitle}
        locale={locale}
        hoursLabel={hoursLabel}
        payLabel={payLabel}
      />
      <EmployeeMetricChartCard
        title={payrollTitle}
        hint={payrollHint}
        monthLabel={monthLabel}
        data={earningsByEmployee}
        dataKey="wage"
        yAxisWidth={80}
        tickFormatter={(value) => formatKrw(value, locale)}
        isLoading={isLoading}
        emptyTitle={emptyTitle}
        locale={locale}
        hoursLabel={hoursLabel}
        payLabel={payLabel}
      />
    </div>
  );
}
