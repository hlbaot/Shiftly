import { queryOptions } from "@tanstack/react-query";
import { workLogsService } from "./work-logs.service";

export function calendarQueryOptions(
  scope: "owner" | "employee",
  range: { from: string; to: string; employeeId?: string },
) {
  return queryOptions({
    queryKey: ["work-logs", "calendar", scope, range],
    queryFn: ({ signal }) => workLogsService.calendar(range, signal),
    staleTime: 30_000,
  });
}
