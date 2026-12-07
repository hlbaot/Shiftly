import { useMemo } from "react";
import { create } from "zustand";
import type { WorkLogRecord } from "@/types/api.types";

interface WorkLogsOverlayState {
  /** Records created/edited locally that the cached calendar response may not contain yet. */
  upserted: Record<string, WorkLogRecord>;
  /** Records deleted locally that the cached calendar response may still contain. */
  removed: Record<string, true>;
  upsert: (record: WorkLogRecord) => void;
  remove: (id: string) => void;
  /** Called once the server data has been refetched and is the source of truth again. */
  reset: () => void;
}

/**
 * Instant (non-realtime) calendar updates: after a successful mutation the returned record is
 * pushed here and merged over the cached calendar so the UI changes immediately, while the
 * regular query invalidation reconciles with the server in the background.
 */
export const useWorkLogsStore = create<WorkLogsOverlayState>((set) => ({
  upserted: {},
  removed: {},
  upsert: (record) =>
    set((state) => {
      const { [record.id]: _removed, ...removed } = state.removed;
      void _removed;
      return { upserted: { ...state.upserted, [record.id]: record }, removed };
    }),
  remove: (id) =>
    set((state) => {
      const { [id]: _upserted, ...upserted } = state.upserted;
      void _upserted;
      return { upserted, removed: { ...state.removed, [id]: true } };
    }),
  reset: () => set({ upserted: {}, removed: {} }),
}));

/** Merges the locally-applied changes over the fetched calendar records for a date range. */
export function useCalendarRecordsWithOverlay(
  fetched: WorkLogRecord[] | undefined,
  range: { from: string; to: string; employeeId?: string },
): WorkLogRecord[] {
  const upserted = useWorkLogsStore((state) => state.upserted);
  const removed = useWorkLogsStore((state) => state.removed);
  const { from, to, employeeId } = range;

  return useMemo(() => {
    const base = fetched ?? [];
    const merged = new Map<string, WorkLogRecord>();
    for (const record of base) {
      if (removed[record.id]) continue;
      merged.set(record.id, upserted[record.id] ?? record);
    }
    for (const record of Object.values(upserted)) {
      if (merged.has(record.id)) continue;
      if (record.workDate < from || record.workDate > to) continue;
      if (employeeId && record.userId !== employeeId) continue;
      merged.set(record.id, record);
    }
    return [...merged.values()];
  }, [fetched, upserted, removed, from, to, employeeId]);
}
