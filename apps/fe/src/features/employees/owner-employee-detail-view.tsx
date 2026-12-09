"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AppLocale } from "@shiftly/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  KeyRound,
  Pencil,
  Trash2,
  UserCheck,
  UserX,
  Wallet,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { Link, useRouter } from "@/i18n/navigation";
import { formatKrw } from "@/lib/formatters";
import { notify } from "@/lib/notifications";
import { handleApiError } from "@/logs";
import { getCurrentKstDateStr } from "@/lib/kst";
import { employeesService } from "./employees.service";
import { useEmployeeWithOverlay, useEmployeesStore } from "./employees-store";
import { EmployeeWorkHistory } from "./employee-work-history";

const editSchema = z.object({
  fullName: z.string().trim().min(1),
  phone: z.string().trim().optional(),
  email: z.string().trim().email().optional().or(z.literal("")),
  locale: z.enum([AppLocale.EN, AppLocale.KO]),
});

const wageSchema = z.object({
  hourlyWage: z.coerce.number().int().min(1),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  note: z.string().trim().optional(),
});

const resetSchema = z.object({
  temporaryPassword: z.string().min(1),
});

export function OwnerEmployeeDetailView({ employeeId }: { employeeId: string }) {
  const t = useTranslations("owner.employees");
  const tStatus = useTranslations("status");
  const tCommon = useTranslations("common");
  const tVal = useTranslations("validation");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "en" | "ko";
  const router = useRouter();
  const queryClient = useQueryClient();

  const [editOpen, setEditOpen] = useState(false);
  const [wageOpen, setWageOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [statusConfirmOpen, setStatusConfirmOpen] = useState(false);
  const [deactivationReason, setDeactivationReason] = useState("");
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const employeeQuery = useQuery({
    queryKey: ["employees", employeeId],
    queryFn: () => employeesService.getById(employeeId),
  });

  const wageRatesQuery = useQuery({
    queryKey: ["employees", employeeId, "wage-rates"],
    queryFn: () => employeesService.getWageRates(employeeId),
  });

  const editForm = useForm<z.infer<typeof editSchema>>({
    resolver: zodResolver(editSchema),
  });

  const wageForm = useForm<z.input<typeof wageSchema>, unknown, z.output<typeof wageSchema>>({
    resolver: zodResolver(wageSchema),
  });

  const resetForm = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
  });

  const onErrorToast = (error: unknown) => {
    handleApiError(error, {
      translateError: (k) => tErr(k),
      hasErrorKey: (k) => tErr.has(k),
      context: "owner-employee-detail",
    });
  };

  const updateMutation = useMutation({
    mutationFn: (values: z.infer<typeof editSchema>) =>
      employeesService.update(employeeId, {
        fullName: values.fullName,
        phone: values.phone ?? "",
        ...(values.email ? { email: values.email } : {}),
        locale: values.locale,
      }),
    onSuccess: (updated) => {
      notify.success(t("updateSuccess"));
      useEmployeesStore.getState().patch(updated.id, {
        fullName: updated.fullName,
        phone: updated.phone,
        email: updated.email,
        locale: updated.locale,
      });
      setEditOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
    },
    onError: onErrorToast,
  });

  const wageMutation = useMutation({
    mutationFn: (values: z.output<typeof wageSchema>) =>
      employeesService.addWageRate(employeeId, {
        hourlyWage: values.hourlyWage,
        ...(values.effectiveFrom
          ? { effectiveFrom: `${values.effectiveFrom}T00:00:00+09:00` }
          : {}),
        ...(values.note ? { note: values.note } : {}),
      }),
    onSuccess: () => {
      notify.success(t("wageAdded"));
      setWageOpen(false);
      wageForm.reset();
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
    },
    onError: onErrorToast,
  });

  const resetMutation = useMutation({
    mutationFn: (values: z.infer<typeof resetSchema>) =>
      employeesService.resetPassword(employeeId, values.temporaryPassword),
    onSuccess: () => {
      notify.success(t("passwordResetSuccess"));
      setResetOpen(false);
      resetForm.reset();
      void queryClient.invalidateQueries({ queryKey: ["employees", employeeId] });
    },
    onError: onErrorToast,
  });

  const statusMutation = useMutation({
    mutationFn: ({ nextActive, reason }: { nextActive: boolean; reason?: string }) =>
      employeesService.updateStatus(employeeId, nextActive, reason),
    onSuccess: () => {
      notify.success(t("statusUpdated"));
      setStatusConfirmOpen(false);
      setDeactivationReason("");
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: onErrorToast,
  });

  const deleteMutation = useMutation({
    mutationFn: () => employeesService.remove(employeeId),
    onSuccess: () => {
      notify.success(t("deleteSuccess"));
      setDeleteConfirmOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.push("/owner/employees");
    },
    onError: onErrorToast,
  });

  const emp = useEmployeeWithOverlay(employeeQuery.data);

  if (employeeQuery.isLoading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <TableSkeleton rows={4} />
      </div>
    );
  }

  if (employeeQuery.isError || !emp) {
    return <ErrorState onRetry={() => void employeeQuery.refetch()} />;
  }

  const openEditDialog = () => {
    editForm.reset({
      fullName: emp.fullName,
      phone: emp.phone ?? "",
      email: emp.email ?? "",
      locale: emp.locale,
    });
    setEditOpen(true);
  };

  const openWageDialog = () => {
    wageForm.reset({
      hourlyWage: emp.hourlyWage,
      effectiveFrom: getCurrentKstDateStr(),
      note: "",
    });
    setWageOpen(true);
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/owner/employees"
          className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#172033]"
        >
          <ArrowLeft className="h-4 w-4" />
          {tCommon("back")}
        </Link>

        <PageHeader
          title={emp.fullName}
          description={`@${emp.username}`}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={openEditDialog}>
                <Pencil className="h-4 w-4" />
                {t("editEmployee")}
              </Button>
              <Button variant="outline" onClick={openWageDialog}>
                <Wallet className="h-4 w-4" />
                {t("updateWage")}
              </Button>
              <Button variant="outline" onClick={() => setResetOpen(true)}>
                <KeyRound className="h-4 w-4" />
                {t("resetPassword")}
              </Button>
              <Button
                variant={emp.isActive ? "outline" : "default"}
                onClick={() => {
                  setDeactivationReason("");
                  setStatusConfirmOpen(true);
                }}
              >
                {emp.isActive ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                {emp.isActive ? t("deactivate") : t("activate")}
              </Button>
              <Button variant="destructive" onClick={() => setDeleteConfirmOpen(true)}>
                <Trash2 className="h-4 w-4" />
                {t("deleteEmployee")}
              </Button>
            </div>
          }
        />
      </div>

      {!emp.isActive ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-semibold text-amber-900">{t("suspendedBannerTitle")}</p>
            <p className="whitespace-pre-wrap break-words text-xs text-amber-900/90">
              {emp.deactivationReason ?? t("noDeactivationReason")}
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <p className="text-xs font-medium text-[#64748B]">{t("hourlyWage")}</p>
          <p className="mt-2 text-2xl font-bold text-[#172033]">
            {formatKrw(emp.hourlyWage, locale)}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-[#64748B]">{t("status")}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge variant={emp.isActive ? "mint" : "neutral"}>
              {emp.isActive ? tStatus("active") : tStatus("inactive")}
            </Badge>
            {emp.mustChangePassword ? (
              <Badge variant="amber">{tStatus("tempPassword")}</Badge>
            ) : null}
          </div>
        </Card>
        <Card>
          <p className="text-xs font-medium text-[#64748B]">{t("email")}</p>
          <p className="mt-2 truncate text-sm font-medium text-[#172033]">{emp.email ?? "—"}</p>
        </Card>
      </div>

      <EmployeeWorkHistory key={employeeId} employeeId={employeeId} />

      <Card>
        <h2 className="mb-4 text-base font-semibold text-[#172033]">{t("wageHistory")}</h2>
        {wageRatesQuery.isLoading ? (
          <TableSkeleton rows={3} />
        ) : (wageRatesQuery.data?.length ?? 0) === 0 ? (
          <EmptyState title={t("noWageHistory")} />
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {wageRatesQuery.data?.map((rate) => (
              <div key={rate.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="text-sm font-semibold text-[#172033]">
                    {formatKrw(rate.newWage, locale)}
                    {rate.previousWage !== null ? (
                      <span className="ml-2 text-xs font-normal text-[#64748B]">
                        (← {formatKrw(rate.previousWage, locale)})
                      </span>
                    ) : null}
                  </p>
                  {rate.note ? <p className="text-xs text-[#64748B]">{rate.note}</p> : null}
                </div>
                <span className="text-xs text-[#64748B]">
                  {new Date(rate.effectiveFrom).toLocaleDateString(
                    locale === "ko" ? "ko-KR" : "en-US",
                    { timeZone: "Asia/Seoul" },
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Edit Employee Dialog */}
      <Dialog open={editOpen} onClose={() => setEditOpen(false)} title={t("editEmployee")}>
        <form
          onSubmit={editForm.handleSubmit((v) => updateMutation.mutate(v))}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="edit-name">{t("name")}</Label>
            <Input id="edit-name" {...editForm.register("fullName")} />
          </div>
          <div>
            <Label htmlFor="edit-phone">{t("phone")}</Label>
            <Input id="edit-phone" {...editForm.register("phone")} />
          </div>
          <div>
            <Label htmlFor="edit-email">{t("email")}</Label>
            <Input id="edit-email" type="email" {...editForm.register("email")} />
          </div>
          <div>
            <Label htmlFor="edit-locale">{t("locale")}</Label>
            <Select id="edit-locale" {...editForm.register("locale")}>
              <option value={AppLocale.KO}>{tCommon("korean")}</option>
              <option value={AppLocale.EN}>{tCommon("english")}</option>
            </Select>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              {tCommon("cancel")}
            </Button>
            <Button type="submit" isLoading={updateMutation.isPending}>
              {tCommon("save")}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Update Wage Dialog */}
      <Dialog open={wageOpen} onClose={() => setWageOpen(false)} title={t("updateWage")}>
        <form onSubmit={wageForm.handleSubmit((v) => wageMutation.mutate(v))} className="space-y-4">
          <div>
            <Label htmlFor="new-wage">{t("hourlyWage")}</Label>
            <Input id="new-wage" type="number" min={1} {...wageForm.register("hourlyWage")} />
            {wageForm.formState.errors.hourlyWage ? (
              <p className="mt-1 text-xs text-red-600">{tVal("positiveWage")}</p>
            ) : null}
          </div>
          <div>
            <Label htmlFor="wage-effective-from">{t("effectiveFrom")}</Label>
            <Input id="wage-effective-from" type="date" {...wageForm.register("effectiveFrom")} />
            <p className="mt-1 text-xs text-[#64748B]">{t("wageEffectiveHint")}</p>
          </div>
          <div>
            <Label htmlFor="wage-note">{t("wageNote")}</Label>
            <Input id="wage-note" {...wageForm.register("note")} />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setWageOpen(false)}>
              {tCommon("cancel")}
            </Button>
            <Button type="submit" isLoading={wageMutation.isPending}>
              {tCommon("save")}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={t("resetPassword")}
        description={t("resetPasswordDesc")}
      >
        <form
          onSubmit={resetForm.handleSubmit((v) => resetMutation.mutate(v))}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="reset-temp-pw">{t("temporaryPassword")}</Label>
            <Input
              id="reset-temp-pw"
              type="password"
              {...resetForm.register("temporaryPassword")}
            />
            {resetForm.formState.errors.temporaryPassword ? (
              <p className="mt-1 text-xs text-red-600">{tVal("required")}</p>
            ) : null}
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setResetOpen(false)}>
              {tCommon("cancel")}
            </Button>
            <Button type="submit" isLoading={resetMutation.isPending}>
              {tCommon("confirm")}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Activate/Suspend Confirmation & Reason */}
      {emp.isActive ? (
        <Dialog
          open={statusConfirmOpen}
          onClose={() => setStatusConfirmOpen(false)}
          title={t("deactivate")}
          description={t("deactivateConfirm")}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              statusMutation.mutate({ nextActive: false, reason: deactivationReason });
            }}
            className="space-y-4"
          >
            <div>
              <Label htmlFor="deactivation-reason">{t("deactivationReasonLabel")}</Label>
              <Textarea
                id="deactivation-reason"
                value={deactivationReason}
                onChange={(e) => setDeactivationReason(e.target.value)}
                placeholder={t("deactivationReasonPlaceholder")}
                maxLength={300}
              />
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => setStatusConfirmOpen(false)}>
                {tCommon("cancel")}
              </Button>
              <Button type="submit" variant="destructive" isLoading={statusMutation.isPending}>
                {t("deactivate")}
              </Button>
            </div>
          </form>
        </Dialog>
      ) : (
        <ConfirmDialog
          open={statusConfirmOpen}
          onClose={() => setStatusConfirmOpen(false)}
          onConfirm={() => statusMutation.mutate({ nextActive: true })}
          title={t("activate")}
          description={t("activateConfirm", { name: emp.fullName })}
          isPending={statusMutation.isPending}
        />
      )}

      {/* Permanent Delete Confirmation */}
      <ConfirmDialog
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
        title={t("deleteEmployee")}
        description={t("deleteEmployeeConfirm", { name: emp.fullName })}
        destructive
        isPending={deleteMutation.isPending}
      />
    </div>
  );
}
