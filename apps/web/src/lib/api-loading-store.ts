import { create } from "zustand";

export type ApiRequestKind = "query" | "mutation";

interface ApiLoadingState {
  activeQueries: number;
  activeMutations: number;
  start: (kind: ApiRequestKind) => void;
  finish: (kind: ApiRequestKind) => void;
}

export const useApiLoadingStore = create<ApiLoadingState>((set) => ({
  activeQueries: 0,
  activeMutations: 0,
  start: (kind) =>
    set((state) =>
      kind === "mutation"
        ? { activeMutations: state.activeMutations + 1 }
        : { activeQueries: state.activeQueries + 1 },
    ),
  finish: (kind) =>
    set((state) =>
      kind === "mutation"
        ? { activeMutations: Math.max(0, state.activeMutations - 1) }
        : { activeQueries: Math.max(0, state.activeQueries - 1) },
    ),
}));
