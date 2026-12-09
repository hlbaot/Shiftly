"use client";

import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from "lucide-react";
import toast, { type Toast } from "react-hot-toast";

export type NotificationVariant = "success" | "error" | "warning" | "info" | "loading";

export interface NotificationOptions {
  /** Reuse an existing toast id (e.g. to transition loading -> success/error without duplicating). */
  id?: string;
  /** Override default auto-dismiss duration in milliseconds. */
  duration?: number;
  /** Accessible label for the close button. */
  closeLabel?: string;
}

const DEFAULT_DURATIONS: Record<NotificationVariant, number> = {
  success: 3000,
  error: 5000,
  warning: 4000,
  info: 3000,
  loading: Number.POSITIVE_INFINITY,
};

const VARIANT_STYLES: Record<
  NotificationVariant,
  {
    container: string;
    iconBg: string;
    iconColor: string;
    role: "status" | "alert";
    live: "polite" | "assertive";
  }
> = {
  success: {
    container: "border-emerald-200/90 bg-white text-[#172033]",
    iconBg: "bg-[#DCFCE7]",
    iconColor: "text-[#059669]",
    role: "status",
    live: "polite",
  },
  error: {
    container: "border-red-200/90 bg-white text-[#172033]",
    iconBg: "bg-red-50",
    iconColor: "text-red-600",
    role: "alert",
    live: "assertive",
  },
  warning: {
    container: "border-amber-200/90 bg-white text-[#172033]",
    iconBg: "bg-[#FEF3C7]",
    iconColor: "text-[#D97706]",
    role: "alert",
    live: "polite",
  },
  info: {
    container: "border-blue-200/90 bg-white text-[#172033]",
    iconBg: "bg-[#DBEAFE]",
    iconColor: "text-[#2563EB]",
    role: "status",
    live: "polite",
  },
  loading: {
    container: "border-[#E2E8F0] bg-white text-[#172033]",
    iconBg: "bg-[#EFF6FF]",
    iconColor: "text-[#2563EB]",
    role: "status",
    live: "polite",
  },
};

function VariantIcon({ variant }: { variant: NotificationVariant }) {
  const { iconBg, iconColor } = VARIANT_STYLES[variant];
  return (
    <span
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${iconBg} ${iconColor}`}
      aria-hidden="true"
    >
      {variant === "success" ? (
        <CheckCircle2 className="h-4 w-4" />
      ) : variant === "error" ? (
        <XCircle className="h-4 w-4" />
      ) : variant === "warning" ? (
        <AlertTriangle className="h-4 w-4" />
      ) : variant === "info" ? (
        <Info className="h-4 w-4" />
      ) : (
        <Loader2 className="h-4 w-4 animate-spin" />
      )}
    </span>
  );
}

function renderNotificationToast(
  t: Toast,
  variant: NotificationVariant,
  message: string,
  closeLabel: string,
) {
  const style = VARIANT_STYLES[variant];
  return (
    <div
      role={style.role}
      aria-live={style.live}
      className={`pointer-events-auto flex w-full max-w-[calc(100vw-2rem)] items-center gap-2.5 rounded-xl border px-3.5 py-2.5 shadow-[0_8px_24px_-6px_rgba(23,32,51,0.14),0_2px_6px_rgba(23,32,51,0.06)] sm:w-auto sm:min-w-[280px] sm:max-w-[420px] ${style.container} ${
        t.visible ? "shiftly-toast-enter" : "shiftly-toast-exit"
      }`}
    >
      <VariantIcon variant={variant} />
      <p className="min-w-0 flex-1 break-words text-sm font-medium leading-snug text-[#172033]">
        {message}
      </p>
      {variant !== "loading" ? (
        <button
          type="button"
          onClick={() => toast.dismiss(t.id)}
          aria-label={closeLabel}
          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#94A3B8] transition-colors hover:bg-[#F4F6FA] hover:text-[#475569] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

function show(variant: NotificationVariant, message: string, options?: NotificationOptions): string {
  const trimmed = message.trim();
  if (!trimmed) return "";

  const duration = options?.duration ?? DEFAULT_DURATIONS[variant];
  const closeLabel = options?.closeLabel ?? "Close";
  // Deduplicate identical error toasts automatically unless caller supplied a custom id.
  const id = options?.id ?? (variant === "error" ? `err:${trimmed}` : undefined);

  return toast.custom((t) => renderNotificationToast(t, variant, trimmed, closeLabel), {
    id,
    duration,
  });
}

/**
 * Unified Shiftly Notification API backed by react-hot-toast.
 *
 * - `notify.success(msg)` — 3s auto-dismiss
 * - `notify.error(msg)`   — 5s auto-dismiss, auto-deduplicated
 * - `notify.warning(msg)` — 4s auto-dismiss
 * - `notify.info(msg)`    — 3s auto-dismiss
 * - `notify.loading(msg)` — persists until updated via `{ id }` or `notify.dismiss(id)`
 */
export const notify = {
  success(message: string, options?: NotificationOptions): string {
    return show("success", message, options);
  },

  error(message: string, options?: NotificationOptions): string {
    return show("error", message, options);
  },

  warning(message: string, options?: NotificationOptions): string {
    return show("warning", message, options);
  },

  info(message: string, options?: NotificationOptions): string {
    return show("info", message, options);
  },

  loading(message: string, options?: NotificationOptions): string {
    return show("loading", message, options);
  },

  async promise<T>(
    operation: Promise<T>,
    messages: {
      loading: string;
      success: string | ((data: T) => string);
      error: string | ((error: unknown) => string);
    },
    options?: NotificationOptions,
  ): Promise<T> {
    const id = show("loading", messages.loading, options);
    try {
      const result = await operation;
      const successMsg =
        typeof messages.success === "function" ? messages.success(result) : messages.success;
      show("success", successMsg, { ...options, id });
      return result;
    } catch (error) {
      const errorMsg =
        typeof messages.error === "function" ? messages.error(error) : messages.error;
      show("error", errorMsg, { ...options, id });
      throw error;
    }
  },

  dismiss(id?: string): void {
    toast.dismiss(id);
  },
};
