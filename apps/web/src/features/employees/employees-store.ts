import { useMemo } from "react";
import { create } from "zustand";
import type { EmployeeSummary } from "@/types/api.types";

type EmployeePatch = Partial<
  Pick<EmployeeSummary, "fullName" | "phone" | "email" | "locale" | "isActive" | "hourlyWage">
>;

interface EmployeesOverlayState {
  patched: Record<string, EmployeePatch>;
  patch: (id: string, data: EmployeePatch, broadcast?: boolean) => void;
  clear: (id?: string) => void;
}

const CHANNEL_NAME = "shiftly-employees-sync";
const channel =
  typeof window !== "undefined" && "BroadcastChannel" in window
    ? new BroadcastChannel(CHANNEL_NAME)
    : null;

export const useEmployeesStore = create<EmployeesOverlayState>((set) => ({
  patched: {},
  patch: (id, data, broadcast = true) => {
    set((state) => ({
      patched: {
        ...state.patched,
        [id]: { ...state.patched[id], ...data },
      },
    }));
    if (broadcast && channel) {
      channel.postMessage({ type: "patch", id, data });
    }
  },
  clear: (id) =>
    set((state) => {
      if (!id) return { patched: {} };
      const { [id]: _removed, ...rest } = state.patched;
      void _removed;
      return { patched: rest };
    }),
}));

if (channel) {
  channel.addEventListener("message", (event: MessageEvent) => {
    const msg = event.data as { type?: string; id?: string; data?: EmployeePatch } | null;
    if (msg?.type === "patch" && msg.id && msg.data) {
      useEmployeesStore.getState().patch(msg.id, msg.data, false);
    }
  });
}

export function useEmployeesListWithOverlay(
  items: EmployeeSummary[] | undefined,
): EmployeeSummary[] {
  const patched = useEmployeesStore((state) => state.patched);

  return useMemo(() => {
    if (!items) return [];
    return items.map((emp) => {
      const overlay = patched[emp.id];
      return overlay ? { ...emp, ...overlay } : emp;
    });
  }, [items, patched]);
}

export function useEmployeeWithOverlay(
  employee: EmployeeSummary | undefined,
): EmployeeSummary | undefined {
  const overlay = useEmployeesStore((state) =>
    employee ? state.patched[employee.id] : undefined,
  );

  return useMemo(() => {
    if (!employee) return undefined;
    return overlay ? { ...employee, ...overlay } : employee;
  }, [employee, overlay]);
}
