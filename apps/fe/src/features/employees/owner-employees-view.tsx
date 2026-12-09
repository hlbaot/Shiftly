"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronRight, Plus, Search, UserCheck, UserX } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PaginationControls } from "@/components/common/pagination-controls";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/input";
import { TableSkeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { formatKrw } from "@/lib/formatters";
import { notify } from "@/lib/notifications";
import { handleApiError } from "@/logs";
import { employeesService } from "./employees.service";
import { useEmployeesListWithOverlay } from "./employees-store";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const createEmployeeSchema = z.object({
  fullName: z.string().trim().min(1).max(100),
  username: z.string().trim().min(3),
  hourlyWage: z.coerce.number().int().min(1),
  temporaryPassword: z.string().min(1),
  email: z.string().trim().email().optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
});

type CreateEmployeeFormInput = z.input<typeof createEmployeeSchema>;
type CreateEmployeeValues = z.output<typeof createEmployeeSchema>;

export function OwnerEmployeesView() {
  const t = useTranslations("owner.employees");
  const tStatus = useTranslations("status");
  const tCommon = useTranslations("common");
  const tVal = useTranslations("validation");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "en" | "ko";
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [addOpen, setAddOpen] = useState(false);

  const queryParams = {
    page,
    limit: 10,
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(statusFilter === "active"
      ? { isActive: true }
      : statusFilter === "inactive"
        ? { isActive: false }
        : {}),
  };

  const employeesQuery = useQuery({
    queryKey: ["employees", queryParams],
    queryFn: () => employeesService.list(queryParams),
  });
  const employeeItems = useEmployeesListWithOverlay(employeesQuery.data?.items);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateEmployeeFormInput, unknown, CreateEmployeeValues>({
    resolver: zodResolver(createEmployeeSchema),
    defaultValues: {
      fullName: "",
      username: "",
      hourlyWage: "",
      temporaryPassword: "",
      email: "",
      phone: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateEmployeeValues) =>
      employeesService.create({
        fullName: values.fullName,
        username: values.username,
        hourlyWage: values.hourlyWage,
        temporaryPassword: values.temporaryPassword,
        ...(values.email ? { email: values.email } : {}),
        ...(values.phone ? { phone: values.phone } : {}),
      }),
    onSuccess: () => {
      notify.success(t("createSuccess"));
      setAddOpen(false);
      reset();
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (error) => {
      handleApiError(error, {
        translateError: (key) => tErr(key),
        hasErrorKey: (key) => tErr.has(key),
        context: "owner-employees.create",
      });
    },
  });

  return (
    <div className="space-y-6 pb-20 sm:pb-0">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          <Button className="hidden sm:inline-flex" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" />
            {t("addEmployee")}
          </Button>
        }
      />

      <Card className="p-3 sm:p-4">
        <div className="flex items-center gap-2.5">
          <div className="relative w-[70%] min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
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
          <div className="w-[30%] min-w-0">
            <Select
              aria-label={t("statusFilter")}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "all" | "active" | "inactive");
                setPage(1);
              }}
            >
              <option value="all">{tCommon("all")}</option>
              <option value="active">{tStatus("active")}</option>
              <option value="inactive">{tStatus("inactive")}</option>
            </Select>
          </div>
        </div>
      </Card>

      {employeesQuery.isLoading ? (
        <TableSkeleton rows={5} />
      ) : employeesQuery.isError ? (
        <ErrorState onRetry={() => void employeesQuery.refetch()} />
      ) : employeeItems.length === 0 ? (
        <EmptyState title={tCommon("noData")} />
      ) : (
        <>
          {/* Desktop table */}
          <Card className="hidden overflow-hidden p-0 md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase text-[#64748B]">
                  <tr>
                    <th className="px-5 py-3.5">{t("name")}</th>
                    <th className="px-5 py-3.5">{t("username")}</th>
                    <th className="px-5 py-3.5">{t("phone")}</th>
                    <th className="px-5 py-3.5">{t("hourlyWage")}</th>
                    <th className="px-5 py-3.5">{t("status")}</th>
                    <th className="px-5 py-3.5 text-right">{tCommon("actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {employeeItems.map((emp) => (
                    <tr key={emp.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-5 py-3.5 font-medium text-[#172033]">{emp.fullName}</td>
                      <td className="px-5 py-3.5 text-[#64748B]">@{emp.username}</td>
                      <td className="px-5 py-3.5 text-[#64748B]">{emp.phone ?? "—"}</td>
                      <td className="px-5 py-3.5 font-semibold text-[#172033]">
                        {formatKrw(emp.hourlyWage, locale)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant={emp.isActive ? "mint" : "neutral"}>
                            {emp.isActive ? (
                              <UserCheck className="h-3 w-3" />
                            ) : (
                              <UserX className="h-3 w-3" />
                            )}
                            {emp.isActive ? tStatus("active") : tStatus("inactive")}
                          </Badge>
                          {emp.mustChangePassword ? (
                            <Badge variant="amber">{tStatus("tempPassword")}</Badge>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href={`/owner/employees/${emp.id}`}
                          className="inline-flex min-h-[36px] items-center rounded-lg border border-[#E2E8F0] px-3 text-xs font-medium text-[#2563EB] hover:bg-[#DBEAFE]/50"
                        >
                          {tCommon("viewDetails")}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile compact single-row card list */}
          <div className="space-y-2 md:hidden">
            {employeeItems.map((emp) => (
              <Link key={emp.id} href={`/owner/employees/${emp.id}`} className="block">
                <Card className="flex items-center justify-between gap-3 px-3.5 py-3 transition-colors hover:bg-[#F8FAFC] active:bg-[#F1F5F9]">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-[#172033]">
                        {emp.fullName}
                      </h3>
                      <Badge
                        variant={emp.isActive ? "mint" : "neutral"}
                        className="shrink-0 whitespace-nowrap px-2 py-0.5 text-[11px]"
                      >
                        {emp.isActive ? tStatus("active") : tStatus("inactive")}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#64748B]">
                      @{emp.username}
                      {emp.phone ? ` · ${emp.phone}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="whitespace-nowrap text-sm font-semibold text-[#059669]">
                      {formatKrw(emp.hourlyWage, locale)}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#94A3B8]" />
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </>
      )}

      <PaginationControls meta={employeesQuery.data?.meta} onPageChange={setPage} />

      {/* Floating Add Employee button on mobile */}
      <button
        type="button"
        onClick={() => setAddOpen(true)}
        aria-label={t("addEmployee")}
        className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-4 z-30 inline-flex h-12 items-center gap-1.5 rounded-full bg-[#2563EB] px-4 text-xs font-semibold text-white shadow-lg hover:bg-[#1D4ED8] active:scale-[0.98] sm:hidden cursor-pointer"
      >
        <Plus className="h-4 w-4" />
        {t("addEmployee")}
      </button>

      {/* Add Employee Dialog */}
      <Dialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={t("addEmployee")}
        maxWidthClass="max-w-lg"
      >
        <form
          onSubmit={handleSubmit((values) => createMutation.mutate(values))}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="emp-full-name">{t("name")}</Label>
              <Input
                id="emp-full-name"
                autoComplete="name"
                maxLength={100}
                aria-required="true"
                aria-invalid={Boolean(errors.fullName)}
                {...register("fullName")}
              />
              {errors.fullName ? (
                <p className="mt-1 text-xs text-red-600">
                  {errors.fullName.type === "too_big"
                    ? tVal("maxLength", { max: 100 })
                    : tVal("required")}
                </p>
              ) : null}
            </div>
            <div>
              <Label htmlFor="emp-username">{t("username")}</Label>
              <Input id="emp-username" autoComplete="username" {...register("username")} />
              {errors.username ? (
                <p className="mt-1 text-xs text-red-600">{tVal("required")}</p>
              ) : null}
            </div>
            <div>
              <Label htmlFor="emp-temp-pw">{t("temporaryPassword")}</Label>
              <Input
                id="emp-temp-pw"
                type="password"
                autoComplete="new-password"
                {...register("temporaryPassword")}
              />
              {errors.temporaryPassword ? (
                <p className="mt-1 text-xs text-red-600">{tVal("required")}</p>
              ) : null}
            </div>
            <div>
              <Label htmlFor="emp-email">
                {t("email")} ({tCommon("optional")})
              </Label>
              <Input id="emp-email" type="email" autoComplete="email" {...register("email")} />
              {errors.email ? (
                <p className="mt-1 text-xs text-red-600">{tVal("invalidEmail")}</p>
              ) : null}
            </div>
            <div>
              <Label htmlFor="emp-phone">
                {t("phone")} ({tCommon("optional")})
              </Label>
              <Input id="emp-phone" type="tel" autoComplete="tel" {...register("phone")} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="emp-wage">{t("hourlyWage")}</Label>
              <Input id="emp-wage" type="number" min={1} {...register("hourlyWage")} />
              {errors.hourlyWage ? (
                <p className="mt-1 text-xs text-red-600">{tVal("positiveWage")}</p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              {tCommon("cancel")}
            </Button>
            <Button type="submit" isLoading={createMutation.isPending}>
              {createMutation.isPending ? tCommon("saving") : tCommon("save")}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
