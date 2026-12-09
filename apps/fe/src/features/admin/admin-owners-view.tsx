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
  RotateCcw,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { adminService } from "@/features/admin/admin.service";
import { Link, useRouter } from "@/i18n/navigation";
import { notify } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import { handleApiError } from "@/logs";
import type { AdminOwnerRecord } from "@/types/api.types";

type StatusFilter = "all" | "active" | "inactive" | "deleted";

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
  const router = useRouter();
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
  const [restoreTarget, setRestoreTarget] = useState<AdminOwnerRecord | null>(null);

  const isDeletedTab = statusFilter === "deleted";
  const isActiveParam =
    statusFilter === "active" ? true : statusFilter === "inactive" ? false : undefined;

  const summaryQuery = useQuery({
    queryKey: ["admin", "summary"],
    queryFn: () => adminService.getSummary(),
  });

  const ownersQuery = useQuery({
    queryKey: [
      "admin",
      "owners",
      { page, search: search.trim(), isActive: isActiveParam, deletedOnly: isDeletedTab },
    ],
    queryFn: () =>
      adminService.listOwners({
        page,
        limit: 20,
        search: search.trim() || undefined,
        isActive: isActiveParam,
        deletedOnly: isDeletedTab ? true : undefined,
      }),
  });

  const invalidateAdmin = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "summary"] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "owners"] }),
    ]);
  };

  const showError = (error: unknown) => {
    handleApiError(error, {
      translateError: (key) => tErr(key),
      hasErrorKey: (key) => tErr.has(key),
      context: "admin-owners",
    });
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
      notify.success(t("createdToast"));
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
      notify.success(t("updatedToast"));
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
      notify.success(t("passwordResetToast"));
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
      notify.success(t("statusUpdatedToast"));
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
      notify.success(t("deletedToast"));
      setDeleteTarget(null);
      await invalidateAdmin();
    },
    onError: showError,
  });

  const restoreMutation = useMutation({
    mutationFn: () => {
      if (!restoreTarget) throw new Error("No target");
      return adminService.restoreOwner(restoreTarget.id);
    },
    onSuccess: async () => {
      notify.success(t("restoredToast"));
      setRestoreTarget(null);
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
    <div className="space-y-3.5 pb-24 sm:space-y-6 sm:pb-0">
      {/* Page Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight text-[#172033] sm:text-2xl">
            {t("title")}
          </h1>
          <p className="mt-1 hidden text-sm text-[#64748B] sm:block">{t("subtitle")}</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} className="hidden shrink-0 sm:inline-flex">
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t("addBranch")}
        </Button>
      </div>

      {/* KPI Summary Cards — 3 compact columns in 1 row on mobile */}
      {summaryQuery.isLoading ? (
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          <Card className="rounded-xl p-2.5 shadow-none sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
            <div className="flex items-center justify-between gap-1">
              <p className="truncate text-[11px] font-medium text-[#64748B] sm:text-sm">
                {t("totalBranches")}
              </p>
              <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB] sm:flex">
                <Building2 className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#172033] sm:mt-3 sm:text-3xl">
              {summary?.totalBranches ?? 0}
            </p>
          </Card>

          <Card className="rounded-xl p-2.5 shadow-none sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
            <div className="flex items-center justify-between gap-1">
              <p className="truncate text-[11px] font-medium text-[#64748B] sm:text-sm">
                {t("activeBranches")}
              </p>
              <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669] sm:flex">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#059669] sm:mt-3 sm:text-3xl sm:text-[#172033]">
              {summary?.activeBranches ?? 0}
            </p>
          </Card>

          <Card className="rounded-xl p-2.5 shadow-none sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
            <div className="flex items-center justify-between gap-1">
              <p className="truncate text-[11px] font-medium text-[#64748B] sm:text-sm">
                {t("totalEmployees")}
              </p>
              <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F5F3FF] text-[#7C3AED] sm:flex">
                <Users className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#172033] sm:mt-3 sm:text-3xl">
              {summary?.totalEmployees ?? 0}
            </p>
          </Card>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex items-center gap-2 sm:justify-between sm:rounded-2xl sm:border sm:border-[#E2E8F0] sm:bg-white sm:p-4 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t("searchPlaceholder")}
            className="h-10 min-h-[40px] rounded-xl bg-white pl-9 sm:min-h-[44px] sm:rounded-lg"
          />
        </div>

        {/* Mobile status dropdown on the right of search */}
        <div className="w-28 shrink-0 sm:hidden">
          <Select
            aria-label={t("statusColumn")}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as StatusFilter);
              setPage(1);
            }}
            className="h-10 min-h-[40px] rounded-xl bg-white px-2.5 py-1 text-xs font-medium"
          >
            <option value="all">{tCommon("all")}</option>
            <option value="active">{tStatus("active")}</option>
            <option value="inactive">{tStatus("inactive")}</option>
            <option value="deleted">{t("deletedTab")}</option>
          </Select>
        </div>

        {/* Desktop segmented status filter */}
        <div className="hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1 sm:inline-flex">
          {(["all", "active", "inactive", "deleted"] as const).map((tab) => {
            const label =
              tab === "all"
                ? tCommon("all")
                : tab === "active"
                  ? tStatus("active")
                  : tab === "inactive"
                    ? tStatus("inactive")
                    : t("deletedTab");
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

      {/* Branch & Manager List */}
      {ownersQuery.isLoading ? (
        <TableSkeleton />
      ) : owners.length === 0 ? (
        <Card className="rounded-xl px-4 py-8 text-center shadow-none sm:rounded-2xl sm:p-10 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
          <Building2 className="mx-auto h-8 w-8 text-[#94A3B8] sm:h-10 sm:w-10" aria-hidden="true" />
          <h2 className="mt-2.5 text-sm font-semibold text-[#172033] sm:mt-3 sm:text-base">
            {isDeletedTab ? t("emptyDeletedTitle") : t("emptyTitle")}
          </h2>
          <p className="mt-1 text-xs text-[#64748B] sm:text-sm">
            {isDeletedTab ? t("emptyDeletedDescription") : t("emptyDescription")}
          </p>
          {!isDeletedTab ? (
            <Button onClick={() => setCreateOpen(true)} className="mt-4 hidden sm:inline-flex">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("addBranch")}
            </Button>
          ) : null}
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
                    <tr
                      key={owner.id}
                      onClick={() => {
                        if (!isDeletedTab) router.push(`/admin/owners/${owner.id}`);
                      }}
                      className={cn(
                        "transition-colors hover:bg-[#F8FAFC]",
                        !isDeletedTab && "cursor-pointer",
                      )}
                    >
                      <td className="px-5 py-4">
                        {isDeletedTab ? (
                          <div className="inline-flex flex-col">
                            <span className="font-semibold text-[#172033]">
                              {owner.branch?.name || t("noBranchName")}
                            </span>
                            {owner.branch?.address ? (
                              <span className="mt-0.5 text-xs text-[#64748B]">
                                {owner.branch.address}
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <Link
                            href={`/admin/owners/${owner.id}`}
                            onClick={(e) => e.stopPropagation()}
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
                        )}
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
                          {isDeletedTab ? (
                            <Badge variant="neutral">{t("deletedBadge")}</Badge>
                          ) : (
                            <>
                              <Badge variant={owner.isActive ? "mint" : "rose"}>
                                {owner.isActive ? tStatus("active") : tStatus("inactive")}
                              </Badge>
                              {owner.mustChangePassword ? (
                                <Badge variant="amber">{tStatus("tempPassword")}</Badge>
                              ) : null}
                            </>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {isDeletedTab ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setRestoreTarget(owner)}
                              className="text-emerald-700 hover:bg-emerald-50"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              {t("restore")}
                            </Button>
                          ) : (
                            <>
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
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile Compact Divider List */}
          <Card className="divide-y divide-[#F1F5F9] overflow-hidden rounded-xl p-0 shadow-none md:hidden">
            {owners.map((owner) => (
              <div
                key={owner.id}
                onClick={() => {
                  if (!isDeletedTab) router.push(`/admin/owners/${owner.id}`);
                }}
                className={cn(
                  "p-3.5 transition-colors hover:bg-[#F8FAFC]",
                  !isDeletedTab && "cursor-pointer",
                )}
              >
                <div className="flex items-start justify-between gap-2.5">
                  {isDeletedTab ? (
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#172033]">
                        {owner.branch?.name || t("noBranchName")}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#64748B]">
                        {owner.fullName} · @{owner.username}
                      </p>
                    </div>
                  ) : (
                    <Link
                      href={`/admin/owners/${owner.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="group min-w-0 flex-1"
                    >
                      <p className="inline-flex max-w-full items-center gap-1 text-sm font-semibold text-[#172033] group-hover:text-[#2563EB]">
                        <span className="truncate">{owner.branch?.name || t("noBranchName")}</span>
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-[#94A3B8] group-hover:text-[#2563EB]"
                          aria-hidden="true"
                        />
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#64748B]">
                        {owner.fullName} · @{owner.username} ·{" "}
                        {t("employeesCount", { count: owner.employeeCount })}
                      </p>
                    </Link>
                  )}
                  {isDeletedTab ? (
                    <Badge variant="neutral">{t("deletedBadge")}</Badge>
                  ) : (
                    <Badge variant={owner.isActive ? "mint" : "rose"}>
                      {owner.isActive ? tStatus("active") : tStatus("inactive")}
                    </Badge>
                  )}
                </div>

                {!isDeletedTab && owner.mustChangePassword ? (
                  <div className="mt-2">
                    <Badge variant="amber">{tStatus("tempPassword")}</Badge>
                  </div>
                ) : null}

                <div
                  className="mt-2.5 flex items-center gap-1.5 border-t border-[#F8FAFC] pt-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  {isDeletedTab ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setRestoreTarget(owner)}
                      className="text-emerald-700 hover:bg-emerald-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("restore")}
                    </Button>
                  ) : (
                    <>
                      <Button variant="secondary" size="sm" onClick={() => openEditDialog(owner)}>
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        {tCommon("edit")}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setResetTarget(owner);
                          setResetPasswordValue("");
                        }}
                        aria-label={t("resetPassword")}
                      >
                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setStatusTarget(owner);
                          setStatusReason("");
                        }}
                        aria-label={owner.isActive ? t("deactivate") : t("activate")}
                        className={
                          owner.isActive
                            ? "text-amber-600 hover:bg-amber-50"
                            : "text-emerald-600 hover:bg-emerald-50"
                        }
                      >
                        <Power className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget(owner)}
                        aria-label={tCommon("delete")}
                        className="ml-auto text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </Card>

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

      {/* Delete Confirm Dialog (2-layer protection: must suspend first) */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={deleteTarget?.isActive ? t("suspendBeforeDeleteTitle") : t("deleteTitle")}
        description={
          deleteTarget
            ? deleteTarget.isActive
              ? t("suspendBeforeDeleteDescription", {
                  name: deleteTarget.branch?.name || deleteTarget.fullName,
                })
              : t("deleteDescription", {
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
          {deleteTarget?.isActive ? (
            <Button
              type="button"
              onClick={() => {
                const target = deleteTarget;
                setDeleteTarget(null);
                setStatusTarget(target);
                setStatusReason("");
              }}
            >
              {t("suspendNow")}
            </Button>
          ) : (
            <Button
              type="button"
              variant="destructive"
              isLoading={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
            >
              {tCommon("delete")}
            </Button>
          )}
        </div>
      </Dialog>

      {/* Restore Confirm Dialog */}
      <Dialog
        open={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        title={t("restoreTitle")}
        description={
          restoreTarget
            ? t("restoreDescription", {
                name: restoreTarget.branch?.name || restoreTarget.fullName,
              })
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={() => setRestoreTarget(null)}>
            {tCommon("cancel")}
          </Button>
          <Button
            type="button"
            isLoading={restoreMutation.isPending}
            onClick={() => restoreMutation.mutate()}
          >
            {t("restore")}
          </Button>
        </div>
      </Dialog>

      {/* Mobile Floating Action Button (bottom-right) */}
      <button
        type="button"
        onClick={() => setCreateOpen(true)}
        aria-label={t("addBranch")}
        className="fixed right-4 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-30 flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-[#2563EB] text-white shadow-lg transition-transform hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 active:scale-95 sm:hidden"
      >
        <Plus className="h-6 w-6" aria-hidden="true" />
      </button>
    </div>
  );
}
