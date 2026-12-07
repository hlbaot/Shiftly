"use client";

import { useEffect, useState } from "react";
import { useApiLoadingStore } from "@/lib/api-loading-store";

/**
 * Global circular spinning loader shown while API calls are in flight:
 * - Mutations (POST/PATCH/DELETE): immediate centered circular spinner with light backdrop.
 * - Queries (GET): non-blocking floating circular spinner after a short delay to avoid flicker.
 */
export function GlobalApiLoader() {
  const activeMutations = useApiLoadingStore((state) => state.activeMutations);
  const activeQueries = useApiLoadingStore((state) => state.activeQueries);
  const [showQuerySpinner, setShowQuerySpinner] = useState(false);

  const isQueryingOnly = activeMutations === 0 && activeQueries > 0;

  useEffect(() => {
    if (!isQueryingOnly) {
      const raf = requestAnimationFrame(() => setShowQuerySpinner(false));
      return () => cancelAnimationFrame(raf);
    }

    const timer = window.setTimeout(() => {
      setShowQuerySpinner(true);
    }, 120);

    return () => window.clearTimeout(timer);
  }, [isQueryingOnly]);

  if (activeMutations > 0) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading"
        className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0F172A]/15 backdrop-blur-[1px]"
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
          <span
            aria-hidden="true"
            className="h-9 w-9 animate-spin rounded-full border-[3px] border-[#DBEAFE] border-t-[#2563EB]"
          />
        </div>
      </div>
    );
  }

  if (showQuerySpinner) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading"
        className="pointer-events-none fixed top-4 left-1/2 z-[75] -translate-x-1/2"
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E2E8F0] bg-white/95 shadow-md backdrop-blur-xs">
          <span
            aria-hidden="true"
            className="h-5 w-5 animate-spin rounded-full border-[2.5px] border-[#DBEAFE] border-t-[#2563EB]"
          />
        </div>
      </div>
    );
  }

  return null;
}
