"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, type ReactNode } from "react";
import { useDialogFocus } from "./use-dialog-focus";
import { cn } from "@/lib/utils";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  variant?: "modal" | "sheet";
  maxWidthClass?: string;
  /** Tighter padding/header spacing so short forms fit on one screen. */
  compact?: boolean;
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  variant = "modal",
  maxWidthClass = "max-w-lg",
  compact = false,
}: DialogProps) {
  const t = useTranslations("common");
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(open, dialogRef, onClose);

  if (!open) return null;

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#172033]/40 p-0 sm:items-center sm:p-4"
      role="dialog"
      tabIndex={-1}
      aria-modal="true"
      aria-label={title}
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div
        className={cn(
          "relative z-10 w-full bg-white shadow-xl border border-[#E2E8F0] max-h-[92vh] overflow-y-auto",
          compact
            ? "rounded-t-2xl sm:rounded-2xl p-4"
            : variant === "sheet"
              ? "rounded-t-2xl sm:rounded-2xl p-5 sm:p-6"
              : "rounded-t-2xl sm:rounded-2xl p-5 sm:p-6",
          maxWidthClass,
        )}
      >
        <div className={cn("flex items-start justify-between gap-3", compact ? "mb-2" : "mb-4")}>
          <div>
            <h2 className="text-lg font-semibold text-[#172033]">{title}</h2>
            {description ? <p className="mt-1 text-sm text-[#64748B]">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className={cn(
              "inline-flex shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F4F6FA] hover:text-[#172033] cursor-pointer",
              compact ? "h-9 w-9" : "h-10 w-10",
            )}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
