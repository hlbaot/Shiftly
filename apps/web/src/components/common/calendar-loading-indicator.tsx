"use client";

import { useTranslations } from "next-intl";

export function CalendarLoadingIndicator({ fetching }: { fetching: boolean }) {
  const t = useTranslations("common");
  if (!fetching) return null;

  return (
    <div
      role="status"
      className="pointer-events-none absolute inset-x-5 top-0.5 h-0.5 rounded bg-blue-400 motion-safe:animate-pulse"
    >
      <span className="sr-only">{t("loading")}</span>
    </div>
  );
}
