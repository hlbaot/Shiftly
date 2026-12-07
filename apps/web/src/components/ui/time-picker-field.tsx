"use client";

import { ChevronRight, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useDialogFocus } from "./use-dialog-focus";

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));
const QUICK_MINUTES = ["00", "15", "30", "45"] as const;
const VALID_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function normalizeManualTime(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.includes(":")) {
    const parts = trimmed.split(":");
    if (parts.length !== 2) return null;
    const h = Number(parts[0]);
    const m = Number(parts[1] === "" ? "0" : parts[1]);
    if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
      return null;
    }
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 1 || digits.length === 2) {
    const h = Number(digits);
    if (h >= 0 && h <= 23) return `${String(h).padStart(2, "0")}:00`;
    return null;
  }
  if (digits.length === 3) {
    const h = Number(digits.slice(0, 1));
    const m = Number(digits.slice(1));
    if (h >= 0 && h <= 9 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    }
    return null;
  }
  if (digits.length === 4) {
    const h = Number(digits.slice(0, 2));
    const m = Number(digits.slice(2));
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    }
    return null;
  }

  return null;
}

interface TimePickerFieldProps {
  id?: string;
  label: string;
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  className?: string;
}

export function TimePickerField({
  id,
  label,
  value,
  onChange,
  disabled = false,
  className,
}: TimePickerFieldProps) {
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [draftText, setDraftText] = useState<string | null>(null);
  const displayText = draftText ?? value;

  const [parsedHour = "09", parsedMinute = "00"] = VALID_TIME_RE.test(value)
    ? value.split(":")
    : ["09", "00"];

  const [draftHour, setDraftHour] = useState(parsedHour);
  const [draftMinute, setDraftMinute] = useState(parsedMinute);

  const hourListRef = useRef<HTMLDivElement | null>(null);
  const minuteListRef = useRef<HTMLDivElement | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);
  useDialogFocus(open, pickerRef, () => setOpen(false));

  const openPicker = () => {
    if (disabled) return;
    const normalized = normalizeManualTime(displayText) ?? value;
    const [h = "09", m = "00"] = VALID_TIME_RE.test(normalized)
      ? normalized.split(":")
      : ["09", "00"];
    setDraftHour(h);
    setDraftMinute(m);
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (!open) return;

    const raf = requestAnimationFrame(() => {
      hourListRef.current
        ?.querySelector(`[data-value="${draftHour}"]`)
        ?.scrollIntoView({ block: "center" });
      minuteListRef.current
        ?.querySelector(`[data-value="${draftMinute}"]`)
        ?.scrollIntoView({ block: "center" });
    });

    return () => cancelAnimationFrame(raf);
    // Scroll to the selected values when the picker opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleInlineChange = (raw: string) => {
    const cleaned = raw.replace(/[^\d:]/g, "");
    let nextDisplay = cleaned;

    // Auto-insert colon when typing 4 continuous digits (e.g. 1530 -> 15:30)
    if (!cleaned.includes(":") && cleaned.length === 4) {
      nextDisplay = `${cleaned.slice(0, 2)}:${cleaned.slice(2)}`;
    }

    setDraftText(nextDisplay);
    if (VALID_TIME_RE.test(nextDisplay)) {
      onChange(nextDisplay);
    }
  };

  const handleInlineBlur = () => {
    const normalized = normalizeManualTime(displayText);
    setDraftText(null);
    if (normalized && normalized !== value) {
      onChange(normalized);
    }
  };

  const confirmSelection = () => {
    const nextHour = String(Math.min(23, Math.max(0, Number(draftHour) || 0))).padStart(2, "0");
    const nextMinute = String(Math.min(59, Math.max(0, Number(draftMinute) || 0))).padStart(2, "0");
    const next = `${nextHour}:${nextMinute}`;
    setDraftText(null);
    onChange(next);
    setOpen(false);
  };

  return (
    <>
      <div
        className={cn(
          "w-full border-b border-[#E2E8F0] pb-2 transition-colors focus-within:border-[#2563EB]",
          disabled && "opacity-60",
          className,
        )}
      >
        <label htmlFor={id} className="block text-xs font-medium text-[#64748B]">
          {label}
        </label>
        <div className="mt-1 flex items-center justify-between gap-1">
          <input
            id={id}
            type="text"
            inputMode="numeric"
            maxLength={5}
            disabled={disabled}
            value={displayText}
            placeholder="00:00"
            onFocus={(e) => {
              setDraftText(value);
              e.currentTarget.select();
            }}
            onChange={(e) => handleInlineChange(e.target.value)}
            onBlur={handleInlineBlur}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleInlineBlur();
              }
            }}
            className="min-w-0 flex-1 bg-transparent text-xl font-bold tracking-tight text-[#172033] tabular-nums placeholder:text-[#CBD5E1] focus:outline-none disabled:cursor-not-allowed"
          />
          <button
            type="button"
            disabled={disabled}
            onClick={openPicker}
            aria-label={`${label} picker`}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-[#F4F6FA] hover:text-[#172033] disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {open ? (
        <div
          ref={pickerRef}
          className="fixed inset-0 z-[60] flex items-end justify-center bg-[#172033]/40 p-0 sm:items-center sm:p-4"
          role="dialog"
          tabIndex={-1}
          aria-modal="true"
          aria-label={label}
        >
          <div className="fixed inset-0" onClick={() => setOpen(false)} />
          <div className="relative z-10 w-full max-w-sm rounded-t-2xl border border-[#E2E8F0] bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-[#172033]">{label}</p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={tCommon("close")}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F4F6FA] hover:text-[#172033] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Direct keyboard input for Hour : Minute inside modal */}
            <div className="mb-3 flex items-center justify-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                aria-label={tCommon("hour")}
                value={draftHour}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 2);
                  if (digits === "" || Number(digits) <= 23) {
                    setDraftHour(digits);
                    if (digits.length === 2) {
                      hourListRef.current
                        ?.querySelector(`[data-value="${digits}"]`)
                        ?.scrollIntoView({ block: "center", behavior: "smooth" });
                    }
                  }
                }}
                onBlur={() => setDraftHour((prev) => prev.padStart(2, "0"))}
                className="h-12 w-16 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-center text-2xl font-bold text-[#2563EB] tabular-nums focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
              <span className="text-2xl font-bold text-[#64748B]">:</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                aria-label={tCommon("minute")}
                value={draftMinute}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 2);
                  if (digits === "" || Number(digits) <= 59) {
                    setDraftMinute(digits);
                    if (digits.length === 2) {
                      minuteListRef.current
                        ?.querySelector(`[data-value="${digits}"]`)
                        ?.scrollIntoView({ block: "center", behavior: "smooth" });
                    }
                  }
                }}
                onBlur={() => setDraftMinute((prev) => prev.padStart(2, "0"))}
                className="h-12 w-16 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-center text-2xl font-bold text-[#2563EB] tabular-nums focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
            </div>

            {/* Quick minute pills */}
            <div className="mb-3 grid grid-cols-4 gap-1.5">
              {QUICK_MINUTES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setDraftMinute(m);
                    minuteListRef.current
                      ?.querySelector(`[data-value="${m}"]`)
                      ?.scrollIntoView({ block: "center", behavior: "smooth" });
                  }}
                  className={cn(
                    "min-h-[34px] rounded-lg border text-xs font-semibold transition-colors cursor-pointer",
                    draftMinute.padStart(2, "0") === m
                      ? "border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                      : "border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]",
                  )}
                >
                  :{m}
                </button>
              ))}
            </div>

            {/* 24h Hour & Minute columns */}
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2">
              <div>
                <p className="mb-1 text-center text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  {tCommon("hour")}
                </p>
                <div ref={hourListRef} className="h-48 space-y-1 overflow-y-auto px-1 py-1">
                  {HOURS.map((h) => {
                    const active = draftHour.padStart(2, "0") === h;
                    return (
                      <button
                        key={h}
                        type="button"
                        data-value={h}
                        onClick={() => setDraftHour(h)}
                        className={cn(
                          "flex min-h-[40px] w-full items-center justify-center rounded-lg text-sm font-semibold tabular-nums transition-colors cursor-pointer",
                          active
                            ? "bg-[#2563EB] text-white shadow-sm"
                            : "text-[#172033] hover:bg-white",
                        )}
                      >
                        {h}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-1 text-center text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  {tCommon("minute")}
                </p>
                <div ref={minuteListRef} className="h-48 space-y-1 overflow-y-auto px-1 py-1">
                  {MINUTES.map((m) => {
                    const active = draftMinute.padStart(2, "0") === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        data-value={m}
                        onClick={() => setDraftMinute(m)}
                        className={cn(
                          "flex min-h-[40px] w-full items-center justify-center rounded-lg text-sm font-semibold tabular-nums transition-colors cursor-pointer",
                          active
                            ? "bg-[#2563EB] text-white shadow-sm"
                            : "text-[#172033] hover:bg-white",
                        )}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => setOpen(false)}>
                {tCommon("cancel")}
              </Button>
              <Button onClick={confirmSelection}>{tCommon("confirm")}</Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
