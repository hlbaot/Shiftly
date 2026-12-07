"use client";

import { CheckCircle2, Clock, Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function WorkLogStatusBadge({
  status,
  isLocked,
  compactOnMobile = false,
}: {
  status: "PENDING" | "CORRECTION_REQUESTED" | "APPROVED";
  isLocked?: boolean;
  compactOnMobile?: boolean;
}) {
  const t = useTranslations("status");
  const mobileCompactClass = compactOnMobile
    ? "px-2 py-0.5 text-[11px] leading-tight gap-1 sm:px-2.5 sm:text-xs"
    : "";

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {status === "APPROVED" ? (
        <Badge variant="mint" className={cn(mobileCompactClass)}>
          {compactOnMobile ? (
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600 sm:hidden"
              aria-hidden="true"
            />
          ) : null}
          {t("approved")}
        </Badge>
      ) : status === "CORRECTION_REQUESTED" ? (
        <Badge variant="rose" className={cn(mobileCompactClass)}>
          {compactOnMobile ? (
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-600 sm:hidden"
              aria-hidden="true"
            />
          ) : null}
          {t("needsCorrection")}
        </Badge>
      ) : (
        <Badge variant="amber" className={cn(mobileCompactClass)}>
          {compactOnMobile ? (
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-600 sm:hidden"
              aria-hidden="true"
            />
          ) : null}
          {t("pending")}
        </Badge>
      )}
      {isLocked ? (
        <Badge variant="neutral" className={cn(mobileCompactClass)}>
          <Lock className="h-3 w-3" aria-hidden="true" />
          {t("locked")}
        </Badge>
      ) : null}
    </span>
  );
}

export function PayrollStatusBadge({
  status,
  compact = false,
}: {
  status: "OPEN" | "FINALIZED" | "PAID";
  compact?: boolean;
}) {
  const t = useTranslations("status");
  const sizeClass = compact ? "px-2 py-0.5 text-[11px] leading-tight gap-1" : "";

  if (status === "PAID") {
    return (
      <Badge variant="mint" className={cn(sizeClass)}>
        {compact ? <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" /> : null}
        {t("paid")}
      </Badge>
    );
  }
  if (status === "FINALIZED") {
    return (
      <Badge variant="blue" className={cn(sizeClass)}>
        {compact ? <Lock className="h-3 w-3 shrink-0" aria-hidden="true" /> : null}
        {t("finalized")}
      </Badge>
    );
  }
  return (
    <Badge variant="amber" className={cn(sizeClass)}>
      {compact ? <Clock className="h-3 w-3 shrink-0" aria-hidden="true" /> : null}
      {t("estimated")}
    </Badge>
  );
}
