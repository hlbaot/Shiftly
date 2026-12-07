import type { QueryClient } from "@tanstack/react-query";
import { useWorkLogsStore } from "./work-logs-store";

/** Refetches server data, then drops the local overlay now that the server is authoritative. */
export async function invalidateWorkLogs(queryClient: QueryClient) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["work-logs"] }),
    queryClient.invalidateQueries({ queryKey: ["payroll"] }),
    queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
  ]);
  useWorkLogsStore.getState().reset();
}
