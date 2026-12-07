"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { PaginationMeta } from "@/types/api.types";

export function PaginationControls({
  meta,
  onPageChange,
}: {
  meta: PaginationMeta | undefined;
  onPageChange: (page: number) => void;
}) {
  const t = useTranslations("common");
  if (!meta || (meta.page === 1 && meta.totalPages === 1)) return null;

  return (
    <nav
      aria-label={t("pagination")}
      className="flex items-center justify-between gap-3 py-2 sm:justify-end"
    >
      <Button
        variant="outline"
        size="sm"
        disabled={meta.page <= 1}
        onClick={() => onPageChange(meta.page - 1)}
      >
        {t("previous")}
      </Button>
      <span className="text-xs font-medium text-[#64748B]">
        {t("pageCount", { page: meta.page, total: meta.totalPages })}
      </span>
      <Button
        variant="outline"
        size="sm"
        disabled={meta.page >= meta.totalPages}
        onClick={() => onPageChange(meta.page + 1)}
      >
        {t("next")}
      </Button>
    </nav>
  );
}
