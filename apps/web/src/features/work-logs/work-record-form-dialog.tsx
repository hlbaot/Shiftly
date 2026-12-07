"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Moon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import { TimePickerField } from "@/components/ui/time-picker-field";
import { cn } from "@/lib/utils";
import { getTranslatedErrorMessage } from "@/lib/error-helper";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import { getCurrentKstDateStr, previewShiftCalculation } from "@/lib/kst";
import { workLogsService } from "./work-logs.service";
import { invalidateWorkLogs } from "./invalidate-work-logs";
import { useWorkLogsStore } from "./work-logs-store";
import type { WorkLogRecord } from "@/types/api.types";

const workRecordSchema = z.object({
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  unpaidBreakMinutes: z.number().int().min(0).max(1439),
  employeeNote: z.string().max(500).optional(),
});

type WorkRecordFormInput = z.input<typeof workRecordSchema>;
type WorkRecordFormValues = z.output<typeof workRecordSchema>;

export function WorkRecordFormDialog({
  open,
  onClose,
  initialDate,
  editingRecord,
  employeeOptions,
  defaultEmployeeId,
}: {
  open: boolean;
  onClose: () => void;
  initialDate: string;
  editingRecord: WorkLogRecord | null;
  /** Owner mode: lets the manager pick which employee the record is created for. */
  employeeOptions?: Array<{ id: string; fullName: string }>;
  defaultEmployeeId?: string;
}) {
  const t = useTranslations("employee.work");
  const tOwner = useTranslations("owner.workLogs");
  const tCommon = useTranslations("common");
  const tVal = useTranslations("validation");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "en" | "ko";
  const queryClient = useQueryClient();
  const todayKst = getCurrentKstDateStr();
  const isOwnerMode = Boolean(employeeOptions) && !editingRecord;
  const [pickedEmployeeId, setPickedEmployeeId] = useState("");
  const targetEmployeeId = isOwnerMode
    ? pickedEmployeeId || defaultEmployeeId || employeeOptions?.[0]?.id || ""
    : "";

  const {
    register,
    handleSubmit,
    control,
    reset,
    setValue,
    formState: { errors },
  } = useForm<WorkRecordFormInput, unknown, WorkRecordFormValues>({
    resolver: zodResolver(workRecordSchema),
    defaultValues: {
      workDate: initialDate,
      startTime: "09:00",
      endTime: "18:00",
      unpaidBreakMinutes: 0,
      employeeNote: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingRecord) {
      reset({
        workDate: editingRecord.workDate,
        startTime: editingRecord.startTime,
        endTime: editingRecord.endTime,
        unpaidBreakMinutes: editingRecord.unpaidBreakMinutes,
        employeeNote: editingRecord.employeeNote ?? "",
      });
    } else {
      reset({
        workDate: initialDate,
        startTime: "09:00",
        endTime: "18:00",
        unpaidBreakMinutes: 0,
        employeeNote: "",
      });
    }
  }, [open, editingRecord, initialDate, reset]);

  const [workDate, watchedStart, watchedEnd, watchedBreak] = useWatch({
    control,
    name: ["workDate", "startTime", "endTime", "unpaidBreakMinutes"],
  });
  const breakVal = Number.isFinite(watchedBreak) ? (watchedBreak ?? 0) : 0;
  const startTimeVal = watchedStart ?? "09:00";
  const endTimeVal = watchedEnd ?? "18:00";

  const isLocked = Boolean(editingRecord?.isLocked || editingRecord?.status === "APPROVED");
  const rateQuery = useQuery({
    queryKey: ["work-logs", "hourly-wage", workDate, startTimeVal, targetEmployeeId],
    queryFn: ({ signal }) =>
      workLogsService.getHourlyWage(
        {
          workDate,
          startTime: startTimeVal,
          ...(targetEmployeeId ? { userId: targetEmployeeId } : {}),
        },
        signal,
      ),
    enabled:
      open &&
      !isLocked &&
      (!isOwnerMode || Boolean(targetEmployeeId)) &&
      /^\d{4}-\d{2}-\d{2}$/.test(workDate) &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(startTimeVal),
  });
  const hourlyWage = isLocked ? editingRecord?.hourlyWageSnapshot : rateQuery.data;
  const preview = previewShiftCalculation(startTimeVal, endTimeVal, breakVal, hourlyWage ?? null);

  const mutation = useMutation({
    mutationFn: (values: WorkRecordFormValues) => {
      if (editingRecord) {
        return workLogsService.update(editingRecord.id, {
          workDate: values.workDate,
          startTime: values.startTime,
          endTime: values.endTime,
          unpaidBreakMinutes: values.unpaidBreakMinutes,
          employeeNote: values.employeeNote?.trim() ?? "",
        });
      }
      return workLogsService.create({
        ...(targetEmployeeId ? { userId: targetEmployeeId } : {}),
        workDate: values.workDate,
        startTime: values.startTime,
        endTime: values.endTime,
        unpaidBreakMinutes: values.unpaidBreakMinutes,
        ...(values.employeeNote?.trim() ? { employeeNote: values.employeeNote.trim() } : {}),
      });
    },
    onSuccess: (record) => {
      toast.success(t("savedToast"));
      useWorkLogsStore.getState().upsert(record);
      onClose();
      void invalidateWorkLogs(queryClient);
    },
    onError: (error) => {
      toast.error(
        getTranslatedErrorMessage(
          error,
          (k) => tErr(k),
          (k) => tErr.has(k),
        ),
      );
    },
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editingRecord ? t("editWork") : t("addWork")}
      variant="sheet"
      compact
    >
      <form
        onSubmit={handleSubmit((values) => {
          if (isLocked) return;
          if (!preview.valid) {
            toast.error(startTimeVal === endTimeVal ? tVal("sameStartEnd") : tVal("invalidBreak"));
            return;
          }
          mutation.mutate(values);
        })}
        className="space-y-3"
        noValidate
      >
        {isLocked ? (
          <div className="flex items-start gap-2 rounded-xl border border-[#E2E8F0] bg-[#F4F6FA] p-2.5 text-xs text-[#64748B]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{editingRecord?.isLocked ? t("lockedNotice") : tErr("WORK_LOG_APPROVED")}</span>
          </div>
        ) : null}

        <div className={cn("grid gap-3", isOwnerMode ? "grid-cols-2" : "grid-cols-1")}>
          {isOwnerMode ? (
            <div className="min-w-0">
              <Label htmlFor="wl-employee">{tOwner("employee")}</Label>
              <Select
                id="wl-employee"
                value={targetEmployeeId}
                onChange={(e) => setPickedEmployeeId(e.target.value)}
              >
                {employeeOptions?.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
          <div className="min-w-0">
            <Label htmlFor="wl-work-date">{t("workDate")}</Label>
            <Input
              id="wl-work-date"
              type="date"
              max={todayKst}
              disabled={isLocked}
              {...register("workDate")}
            />
            {errors.workDate ? (
              <p className="mt-1 text-xs text-red-600">{tVal("required")}</p>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-2.5">
          <TimePickerField
            id="wl-start"
            label={t("startTime")}
            value={startTimeVal}
            disabled={isLocked}
            onChange={(next) =>
              setValue("startTime", next, { shouldDirty: true, shouldValidate: true })
            }
          />
          <TimePickerField
            id="wl-end"
            label={t("endTime")}
            value={endTimeVal}
            disabled={isLocked}
            onChange={(next) =>
              setValue("endTime", next, { shouldDirty: true, shouldValidate: true })
            }
          />
        </div>

        <div className="grid grid-cols-2 gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-2.5">
          <div className="min-w-0 border-b border-[#E2E8F0] pb-2">
            <label htmlFor="wl-break" className="block text-xs font-medium text-[#64748B]">
              {t("unpaidBreak")}
            </label>
            <input
              id="wl-break"
              type="number"
              inputMode="numeric"
              min={0}
              max={1439}
              disabled={isLocked}
              aria-invalid={errors.unpaidBreakMinutes ? true : undefined}
              className="mt-1 w-full bg-transparent text-xl font-bold text-[#172033] outline-none disabled:opacity-60"
              {...register("unpaidBreakMinutes", { valueAsNumber: true })}
            />
          </div>
          <div className="min-w-0 border-b border-[#E2E8F0] pb-2">
            <p className="text-xs font-medium text-[#64748B]">{t("hourlyWage")}</p>
            <p className="mt-1 truncate text-xl font-bold text-[#172033]">
              {hourlyWage ? formatKrw(hourlyWage, locale) : "—"}
            </p>
          </div>
        </div>

        <Input
          id="wl-notes"
          aria-label={t("notes")}
          placeholder={`${t("notes")} (${tCommon("optional")})`}
          disabled={isLocked}
          {...register("employeeNote")}
        />

        {/* Live preview (the backend stays authoritative) */}
        <div
          className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F4F6FA] px-3.5 py-2.5 text-sm"
          title={t("backendAuthoritative")}
        >
          <span className="flex items-center gap-1.5 font-semibold text-[#172033]">
            {preview.valid ? formatDurationMinutes(preview.workingMinutes, locale) : "—"}
            {preview.isOvernight ? (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-[#DBEAFE] px-2 py-0.5 text-[11px] font-medium text-[#2563EB]">
                <Moon className="h-3 w-3" />
                +1d
              </span>
            ) : null}
          </span>
          <span className="text-base font-bold text-[#2563EB]">
            {preview.valid && hourlyWage ? formatKrw(preview.estimatedWage, locale) : "—"}
          </span>
        </div>
        {rateQuery.isError || errors.unpaidBreakMinutes ? (
          <p role="status" className="text-xs text-red-600">
            {errors.unpaidBreakMinutes
              ? tVal("invalidBreak")
              : getTranslatedErrorMessage(rateQuery.error, tErr, tErr.has)}
          </p>
        ) : null}

        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onClose}>
            {tCommon("cancel")}
          </Button>
          {!isLocked ? (
            <Button type="submit" className="flex-1" isLoading={mutation.isPending}>
              {mutation.isPending ? tCommon("saving") : tCommon("save")}
            </Button>
          ) : null}
        </div>
      </form>
    </Dialog>
  );
}
