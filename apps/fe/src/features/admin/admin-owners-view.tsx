"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  CheckCircle2,
  ChevronRight,
  KeyRound,
  Pencil,
  Plus,
  Power,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { adminService } from "@/features/admin/admin.service";
import { Link } from "@/i18n/navigation";
import { getTranslatedErrorMessage } from "@/lib/error-helper";
import { cn } from "@/lib/utils";
import type { AdminOwnerRecord } from "@/types/api.types";

type StatusFilter = "all" | "active" | "inactive";

interface CreateFormState {
  branchName: string;
  branchAddress: string;
  branchPhone: string;
  fullName: string;
  username: string;
  phone: string;
  temporaryPassword: string;
}

interface EditFormState {
  branchName: string;
  branchAddress: string;
  branchPhone: string;
  fullName: string;
  phone: string;
}

const INITIAL_CREATE_FORM: CreateFormState = {
  branchName: "",
  branchAddress: "",
  branchPhone: "",
  fullName: "",
  username: "",
  phone: "",
  temporaryPassword: "",
};

export function AdminOwnersView() {
  const t = useTranslations("admin.owners");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const tErr = useTranslations("errors");
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateFormState>(INITIAL_CREATE_FORM);

  const [editTarget, setEditTarget] = useState<AdminOwnerRecord | null>(null);
  const [editForm, setEditForm] = useState<EditFormState>({
    branchName: "",
    branchAddress: "",
    branchPhone: "",
    fullName: "",
    phone: "",
  });

  const [resetTarget, setResetTarget] = useState<AdminOwnerRecord | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");

  const [statusTarget, setStatusTarget] = useState<AdminOwnerRecord | null>(null);
  const [statusReason, setStatusReason] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<AdminOwnerRecord | null>(null);

  const isActiveParam =
    statusFilter === "active" ? true : statusFilter === "inactive" ? false : undefined;

  const summaryQuery = useQuery({
    queryKey: ["admin", "summary"],
    queryFn: () => adminService.getSummary(),
  });

  const ownersQuery = useQuery({
    queryKey: ["admin", "owners", { page, search: search.trim(), isActive: isActiveParam }],
    queryFn: () =>
      adminService.listOwners({
        page,
        limit: 20,
        search: search.trim() || undefined,
        isActive: isActiveParam,
      }),
  });

  const invalidateAdmin = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "summary"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "owners"] }),
    ]);
  };

  const showError = (error: unknown) => {
    toast.error(
      getTranslatedErrorMessage(
        error,
        (key) => tErr(key),
        (key) => tErr.has(key),
      ),
    );
  };

  const createMutation = useMutation({
    mutationFn: () =>
      adminService.createOwner({
        branchName: createForm.branchName.trim(),
        branchAddress: createForm.branchAddress.trim() || undefined,
        branchPhone: createForm.branchPhone.trim() || undefined,
        fullName: createForm.fullName.trim() || undefined,
        username: createForm.username.trim(),
        phone: createForm.phone.trim() || undefined,
        temporaryPassword: createForm.temporaryPassword,
      }),
    onSuccess: async () => {
      toast.success(t("createdToast"));
      setCreateOpen(false);
      setCreateForm(INITIAL_CREATE_FORM);
      await invalidateAdmin();
    },
    onError: showError,
  });

  const editMutation = useMutation({
    mutationFn: () => {
      if (!editTarget) throw new Error("No target");
      return adminService.updateOwner(editTarget.id, {
        branchName: editForm.branchName.trim() || undefined,
        branchAddress: editForm.branchAddress.trim(),
        branchPhone: editForm.branchPhone.trim(),
        fullName: editForm.fullName.trim() || undefined,
        phone: editForm.phone.trim(),
      });
    },
    onSuccess: async () => {
      toast.success(t("updatedToast"));
      setEditTarget(null);
      await invalidateAdmin();
    },
    onError: showError,
  });

  const resetPasswordMutation = useMutation({
    mutationFn: () => {
      if (!resetTarget) throw new Error("No target");
      return adminService.resetOwnerPassword(resetTarget.id, resetPasswordValue);
    },
    onSuccess: async () => {
      toast.success(t("passwordResetToast"));
      setResetTarget(null);
      setResetPasswordValue("");
      await invalidateAdmin();
    },
    onError: showError,
  });

  const toggleStatusMutation = useMutation({
    mutationFn: () => {
      if (!statusTarget) throw new Error("No target");
      return adminService.updateOwnerStatus(
        statusTarget.id,
        !statusTarget.isActive,
        !statusTarget.isActive ? undefined : statusReason,
      );
    },
    onSuccess: async () => {
      toast.success(t("statusUpdatedToast"));
      setStatusTarget(null);
      setStatusReason("");
      await invalidateAdmin();
    },
    onError: showError,
  });

  const deleteMutation = useMutation({
    mutationFn: () => {
      if (!deleteTarget) throw new Error("No target");
      return adminService.deleteOwner(deleteTarget.id);
    },
    onSuccess: async () => {
      toast.success(t("deletedToast"));
      setDeleteTarget(null);
      await invalidateAdmin();
    },
    onError: showError,
  });

  const openEditDialog = (owner: AdminOwnerRecord) => {
    setEditTarget(owner);
    setEditForm({
      branchName: owner.branch?.name ?? "",
      branchAddress: owner.branch?.address ?? "",
      branchPhone: owner.branch?.phone ?? "",
      fullName: owner.fullName,
      phone: owner.phone ?? "",
    });
  };

  const summary = summaryQuery.data;
  const owners = ownersQuery.data?.items ?? [];
  const meta = ownersQuery.data?.meta;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172033]">{t("title")}</h1>
          <p className="mt-1 text-sm text-[#64748B]">{t("subtitle")}</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="shrink-0">
          <Plus className="h-4 w-4" />
          {t("addBranch")}
        </Button>
      </div>

      {/* KPI Summary Cards */}
      {summaryQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-[#64748B]">{t("totalBranches")}</p>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                <Building2 className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-bold text-[#172033]">{summary?.totalBranches ?? 0}</p>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-[#64748B]">{t("activeBranches")}</p>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669]">
                <CheckCircle2 className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-bold text-[#172033]">{summary?.activeBranches ?? 0}</p>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-[#64748B]">{t("totalEmployees")}</p>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F3FF] text-[#7C3AED]">
                <Users className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-bold text-[#172033]">{summary?.totalEmployees ?? 0}</p>
          </Card>
        </div>
      )}

      {/* Filter Toolbar */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t("searchPlaceholder")}
              className="pl-9"
            />
          </div>

          <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1">
            {(["all", "active", "inactive"] as const).map((tab) => {
              const label =
                tab === "all"
                  ? tCommon("all")
                  : tab === "active"
                    ? tStatus("active")
                    : tStatus("inactive");
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab);
                    setPage(1);
                  }}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                    statusFilter === tab
                      ? "bg-white text-[#172033] shadow-xs"
                      : "text-[#64748B] hover:text-[#172033]",
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Branch & BO List */}
      {ownersQuery.isLoading ? (
        <TableSkeleton />
      ) : owners.length === 0 ? (
        <Card className="p-10 text-center">
          <Building2 className="mx-auto h-10 w-10 text-[#94A3B8]" />
          <h2 className="mt-3 text-base font-semibold text-[#172033]">{t("emptyTitle")}</h2>
          <p className="mt-1 text-sm text-[#64748B]">{t("emptyDescription")}</p>
          <Button onClick={() => setCreateOpen(true)} className="mt-4">
            <Plus className="h-4 w-4" />
            {t("addBranch")}
          </Button>
        </Card>
      ) : (
        <>
          {/* Desktop Table */}
          <Card className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                  <tr>
                    <th className="px-5 py-3.5">{t("branchColumn")}</th>
                    <th className="px-5 py-3.5">{t("ownerColumn")}</th>
                    <th className="px-5 py-3.5">{t("employeesColumn")}</th>
                    <th className="px-5 py-3.5">{t("statusColumn")}</th>
                    <th className="px-5 py-3.5 text-right">{tCommon("actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {owners.map((owner) => (
                    <tr key={owner.id} className="hover:bg-[#F8FAFC]/70">
                      <td className="px-5 py-4">
                        <Link
                          href={`/admin/owners/${owner.id}`}
                          className="group inline-flex flex-col"
                        >
                          <span className="inline-flex items-center gap-1 font-semibold text-[#172033] group-hover:text-[#2563EB] group-hover:underline">
                            {owner.branch?.name || t("noBranchName")}
                            <ChevronRight
                              className="h-3.5 w-3.5 text-[#94A3B8] transition-transform group-hover:translate-x-0.5 group-hover:text-[#2563EB]"
                              aria-hidden="true"
                            />
                          </span>
                          {owner.branch?.address ? (
                            <span className="mt-0.5 text-xs text-[#64748B]">
                              {owner.branch.address}
                            </span>
                          ) : null}
                        </Link>
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-[#172033]">{owner.fullName}</p>
                        <p className="text-xs text-[#64748B]">@{owner.username}</p>
                      </td>
                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#172033]">
                          <Users className="h-3.5 w-3.5 text-[#64748B]" />
                          {t("employeesCount", { count: owner.employeeCount })}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={owner.isActive ? "mint" : "rose"}>
                            {owner.isActive ? tStatus("active") : tStatus("inactive")}
                          </Badge>
                          {owner.mustChangePassword ? (
                            <Badge variant="amber">{tStatus("tempPassword")}</Badge>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditDialog(owner)}
                            title={tCommon("edit")}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setResetTarget(owner);
                              setResetPasswordValue("");
                            }}
                            title={t("resetPassword")}
                          >
                            <KeyRound className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setStatusTarget(owner);
                              setStatusReason("");
                            }}
                            title={owner.isActive ? t("deactivate") : t("activate")}
                            className={
                              owner.isActive
                                ? "text-amber-600 hover:bg-amber-50 hover:text-amber-700"
                                : "text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700"
                            }
                          >
                            <Power className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setDeleteTarget(owner)}
                            title={tCommon("delete")}
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {owners.map((owner) => (
              <Card key={owner.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/admin/owners/${owner.id}`} className="group min-w-0 flex-1">
                    <p className="inline-flex max-w-full items-center gap-1 font-semibold text-[#172033] group-hover:text-[#2563EB]">
                      <span className="truncate">{owner.branch?.name || t("noBranchName")}</span>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-[#94A3B8] group-hover:text-[#2563EB]"
                        aria-hidden="true"
                      />
                    </p>
                    <p className="mt-0.5 text-sm text-[#475569]">
                      {owner.fullName} <span className="text-[#94A3B8]">@{owner.username}</span>
                    </p>
                  </Link>
                  <Badge variant={owner.isActive ? "mint" : "rose"}>
                    {owner.isActive ? tStatus("active") : tStatus("inactive")}
                  </Badge>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    {t("employeesCount", { count: owner.employeeCount })}
                  </span>
                  {owner.mustChangePassword ? (
                    <Badge variant="amber">{tStatus("tempPassword")}</Badge>
                  ) : null}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#F1F5F9] pt-3">
                  <Button variant="secondary" size="sm" onClick={() => openEditDialog(owner)}>
                    <Pencil className="h-3.5 w-3.5" />
                    {tCommon("edit")}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setResetTarget(owner);
                      setResetPasswordValue("");
                    }}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    {t("resetPassword")}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setStatusTarget(owner);
                      setStatusReason("");
                    }}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {owner.isActive ? t("deactivate") : t("activate")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(owner)}
                    className="ml-auto text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          {/* Pagination */}
          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-[#64748B]">
                {tCommon("pageCount", { page: meta.page, total: meta.totalPages })}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  {tCommon("previous")}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {tCommon("next")}
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      {/* Create Branch & BO Dialog */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t("createTitle")}
        description={t("createDescription")}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="create-branchName">{t("branchName")} *</Label>
              <Input
                id="create-branchName"
                required
                value={createForm.branchName}
                onChange={(e) => setCreateForm((f) => ({ ...f, branchName: e.target.value }))}
                placeholder={t("branchNamePlaceholder")}
              />
            </div>
            <div>
              <Label htmlFor="create-branchAddress">{t("branchAddress")}</Label>
              <Input
                id="create-branchAddress"
                value={createForm.branchAddress}
                onChange={(e) => setCreateForm((f) => ({ ...f, branchAddress: e.target.value }))}
                placeholder={t("branchAddressPlaceholder")}
              />
            </div>
            <div>
              <Label htmlFor="create-branchPhone">{t("branchPhone")}</Label>
              <Input
                id="create-branchPhone"
                value={createForm.branchPhone}
                onChange={(e) => setCreateForm((f) => ({ ...f, branchPhone: e.target.value }))}
                placeholder={t("branchPhonePlaceholder")}
              />
            </div>
          </div>

          <div className="border-t border-[#F1F5F9] pt-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="create-username">{t("ownerUsername")} *</Label>
                <Input
                  id="create-username"
                  required
                  minLength={3}
                  value={createForm.username}
                  onChange={(e) => setCreateForm((f) => ({ ...f, username: e.target.value }))}
                  placeholder={t("ownerUsernamePlaceholder")}
                />
              </div>
              <div>
                <Label htmlFor="create-tempPassword">{t("temporaryPassword")} *</Label>
                <Input
                  id="create-tempPassword"
                  type="password"
                  required
                  value={createForm.temporaryPassword}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, temporaryPassword: e.target.value }))
                  }
                  placeholder={t("temporaryPasswordPlaceholder")}
                />
              </div>
              <div>
                <Label htmlFor="create-fullName">{t("ownerFullName")}</Label>
                <Input
                  id="create-fullName"
                  value={createForm.fullName}
                  onChange={(e) => setCreateForm((f) => ({ ...f, fullName: e.target.value }))}
                  placeholder={t("ownerFullNamePlaceholder")}
                />
              </div>
              <div>
                <Label htmlFor="create-phone">{t("ownerPhone")}</Label>
                <Input
                  id="create-phone"
                  value={createForm.phone}
                  onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder={t("ownerPhonePlaceholder")}
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              {tCommon("cancel")}
            </Button>
            <Button type="submit" isLoading={createMutation.isPending}>
              {t("createSubmit")}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Edit Branch & BO Dialog */}
      <Dialog
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={t("editTitle")}
        description={t("editDescription")}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            editMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="edit-branchName">{t("branchName")} *</Label>
              <Input
                id="edit-branchName"
                required
                value={editForm.branchName}
                onChange={(e) => setEditForm((f) => ({ ...f, branchName: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="edit-branchAddress">{t("branchAddress")}</Label>
              <Input
                id="edit-branchAddress"
                value={editForm.branchAddress}
                onChange={(e) => setEditForm((f) => ({ ...f, branchAddress: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="edit-branchPhone">{t("branchPhone")}</Label>
              <Input
                id="edit-branchPhone"
                value={editForm.branchPhone}
                onChange={(e) => setEditForm((f) => ({ ...f, branchPhone: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="edit-fullName">{t("ownerFullName")} *</Label>
              <Input
                id="edit-fullName"
                required
                value={editForm.fullName}
                onChange={(e) => setEditForm((f) => ({ ...f, fullName: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="edit-phone">{t("ownerPhone")}</Label>
              <Input
                id="edit-phone"
                value={editForm.phone}
                onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditTarget(null)}>
              {tCommon("cancel")}
            </Button>
            <Button type="submit" isLoading={editMutation.isPending}>
              {tCommon("save")}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={t("resetPasswordTitle")}
        description={
          resetTarget ? t("resetPasswordDescription", { name: resetTarget.fullName }) : undefined
        }
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            resetPasswordMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label htmlFor="reset-temp-password">{t("newTempPassword")} *</Label>
            <Input
              id="reset-temp-password"
              type="password"
              required
              value={resetPasswordValue}
              onChange={(e) => setResetPasswordValue(e.target.value)}
              placeholder={t("temporaryPasswordPlaceholder")}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setResetTarget(null)}>
              {tCommon("cancel")}
            </Button>
            <Button type="submit" isLoading={resetPasswordMutation.isPending}>
              {tCommon("confirm")}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Activate / Deactivate Confirm Dialog */}
      <Dialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        title={statusTarget?.isActive ? t("deactivateTitle") : t("activateTitle")}
        description={
          statusTarget
            ? statusTarget.isActive
              ? t("deactivateDescription", {
                  name: statusTarget.branch?.name || statusTarget.fullName,
                })
              : t("activateDescription", {
                  name: statusTarget.branch?.name || statusTarget.fullName,
                })
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            toggleStatusMutation.mutate();
          }}
          className="space-y-4"
        >
          {statusTarget?.isActive ? (
            <div>
              <Label htmlFor="status-reason">{t("deactivateReason")}</Label>
              <Input
                id="status-reason"
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder={t("deactivateReasonPlaceholder")}
              />
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setStatusTarget(null)}>
              {tCommon("cancel")}
            </Button>
            <Button
              type="submit"
              variant={statusTarget?.isActive ? "destructive" : "default"}
              isLoading={toggleStatusMutation.isPending}
            >
              {statusTarget?.isActive ? t("deactivate") : t("activate")}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Delete Confirm Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={t("deleteTitle")}
        description={
          deleteTarget
            ? t("deleteDescription", {
                name: deleteTarget.branch?.name || deleteTarget.fullName,
              })
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={() => setDeleteTarget(null)}>
            {tCommon("cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            isLoading={deleteMutation.isPending}
            onClick={() => deleteMutation.mutate()}
          >
            {tCommon("delete")}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
