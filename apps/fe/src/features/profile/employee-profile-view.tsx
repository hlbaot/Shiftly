"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, ChevronUp, KeyRound, LogOut, Pencil } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { LocaleSwitcher } from "@/components/common/locale-switcher";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { formatKrw } from "@/lib/formatters";
import { notify } from "@/lib/notifications";
import { handleApiError } from "@/logs";
import { useAuth } from "@/providers/auth-provider";

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8),
    confirmPassword: z.string().min(8),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "MISMATCH",
  });

const nameSchema = z.object({
  fullName: z.string().trim().min(1).max(100),
});

const contactSchema = z.object({
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  email: z.string().trim().max(120).email().optional().or(z.literal("")),
});

export function EmployeeProfileView() {
  const t = useTranslations("employee.profile");
  const tAuth = useTranslations("auth");
  const tStatus = useTranslations("status");
  const tCommon = useTranslations("common");
  const tVal = useTranslations("validation");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "en" | "ko";
  const { user, changePassword, updateLocalePreference, updateProfile, logout } = useAuth();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [editing, setEditing] = useState<"name" | "contact" | null>(null);

  const nameForm = useForm<z.infer<typeof nameSchema>>({
    resolver: zodResolver(nameSchema),
  });

  const contactForm = useForm<z.infer<typeof contactSchema>>({
    resolver: zodResolver(contactSchema),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
  });

  if (!user) return null;

  const openNameEdit = () => {
    nameForm.reset({ fullName: user.fullName });
    setEditing("name");
  };

  const onNameSubmit = async (values: z.infer<typeof nameSchema>) => {
    try {
      await updateProfile(values);
      setEditing(null);
      notify.success(t("nameSavedToast"));
    } catch (error) {
      handleApiError(error, {
        translateError: (k) => tErr(k),
        hasErrorKey: (k) => tErr.has(k),
        context: "employee-profile.name",
      });
    }
  };

  const openContactEdit = () => {
    contactForm.reset({
      phone: user.phone ?? "",
      email: user.email ?? "",
    });
    setEditing("contact");
  };

  const onContactSubmit = async (values: z.infer<typeof contactSchema>) => {
    try {
      await updateProfile({
        phone: values.phone ?? "",
        email: values.email ?? "",
      });
      setEditing(null);
      notify.success(t("profileSavedToast"));
    } catch (error) {
      handleApiError(error, {
        translateError: (k) => tErr(k),
        hasErrorKey: (k) => tErr.has(k),
        context: "employee-profile.contact",
      });
    }
  };

  const initials = user.fullName
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const onPasswordSubmit = async (values: z.infer<typeof passwordSchema>) => {
    try {
      await changePassword(values.currentPassword, values.newPassword);
      reset();
      setPasswordOpen(false);
      notify.success(tAuth("passwordChanged"));
    } catch (error) {
      handleApiError(error, {
        translateError: (k) => tErr(k),
        hasErrorKey: (k) => tErr.has(k),
        context: "employee-profile.password",
      });
    }
  };

  return (
    <div className="space-y-3 sm:space-y-6">
      <PageHeader title={t("title")} description={t("subtitle")} />

      <div className="space-y-4 px-1 pt-1 sm:px-0">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#DBEAFE] text-base font-bold text-[#2563EB] sm:h-14 sm:w-14 sm:text-lg">
            {initials || "S"}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-semibold text-[#172033] sm:text-lg">
              {user.fullName}
            </h2>
            <p className="truncate text-xs text-[#64748B] sm:text-sm">@{user.username}</p>
          </div>
          <Badge variant={user.isActive ? "mint" : "neutral"}>
            {user.isActive ? tStatus("active") : tStatus("inactive")}
          </Badge>
        </div>

        <div className="space-y-2.5 border-t border-[#E2E8F0] pt-3 text-xs sm:text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="shrink-0 text-[#64748B]">{t("employeeCode")}</span>
            <span className="truncate font-medium text-[#172033]">@{user.username}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="shrink-0 text-[#64748B]">{t("role")}</span>
            <span className="font-medium text-[#172033]">{t("employeeRole")}</span>
          </div>
          {editing === "name" ? (
            <form onSubmit={nameForm.handleSubmit(onNameSubmit)} className="space-y-2" noValidate>
              <Label htmlFor="profile-full-name">{t("fullName")}</Label>
              <Input
                id="profile-full-name"
                autoComplete="name"
                maxLength={100}
                aria-required="true"
                aria-invalid={Boolean(nameForm.formState.errors.fullName)}
                {...nameForm.register("fullName")}
              />
              {nameForm.formState.errors.fullName ? (
                <p className="text-xs text-red-600">
                  {nameForm.formState.errors.fullName.type === "too_big"
                    ? tVal("maxLength", { max: 100 })
                    : tVal("required")}
                </p>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditing(null)}>
                  {tCommon("cancel")}
                </Button>
                <Button type="submit" size="sm" isLoading={nameForm.formState.isSubmitting}>
                  {nameForm.formState.isSubmitting ? tCommon("saving") : tCommon("save")}
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <span className="shrink-0 text-[#64748B]">{t("fullName")}</span>
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate font-medium text-[#172033]">{user.fullName}</span>
                <button
                  type="button"
                  onClick={openNameEdit}
                  disabled={contactForm.formState.isSubmitting}
                  aria-label={t("editName")}
                  className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#64748B] hover:bg-[#E2E8F0]/60 hover:text-[#2563EB]"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
          {editing === "contact" ? (
            <form
              onSubmit={contactForm.handleSubmit(onContactSubmit)}
              className="space-y-3 border-t border-[#E2E8F0] pt-3"
              noValidate
            >
              <div>
                <Label htmlFor="emp-phone">{t("phone")}</Label>
                <Input
                  id="emp-phone"
                  type="tel"
                  placeholder={t("phonePlaceholder")}
                  {...contactForm.register("phone")}
                />
              </div>
              <div>
                <Label htmlFor="emp-email">{t("email")}</Label>
                <Input
                  id="emp-email"
                  type="email"
                  placeholder={t("emailPlaceholder")}
                  {...contactForm.register("email")}
                />
                {contactForm.formState.errors.email ? (
                  <p className="mt-1 text-xs text-red-600">{tVal("invalidEmail")}</p>
                ) : null}
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditing(null)}>
                  {tCommon("cancel")}
                </Button>
                <Button type="submit" size="sm" isLoading={contactForm.formState.isSubmitting}>
                  {contactForm.formState.isSubmitting ? tCommon("saving") : tCommon("save")}
                </Button>
              </div>
            </form>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <span className="shrink-0 text-[#64748B]">{t("phone")}</span>
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-medium text-[#172033]">{user.phone || "—"}</span>
                  <button
                    type="button"
                    onClick={openContactEdit}
                    disabled={nameForm.formState.isSubmitting}
                    aria-label={tCommon("edit")}
                    className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#64748B] hover:bg-[#E2E8F0]/60 hover:text-[#2563EB]"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="shrink-0 text-[#64748B]">{t("email")}</span>
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-medium text-[#172033]">{user.email || "—"}</span>
                  <button
                    type="button"
                    onClick={openContactEdit}
                    disabled={nameForm.formState.isSubmitting}
                    aria-label={tCommon("edit")}
                    className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#64748B] hover:bg-[#E2E8F0]/60 hover:text-[#2563EB]"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </>
          )}
          <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] pt-2.5">
            <span className="shrink-0 text-[#64748B]">Hourly Wage ({tCommon("readOnly")})</span>
            <span className="font-bold text-[#2563EB]">
              {user.hourlyWage ? formatKrw(user.hourlyWage, locale) : "—"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="shrink-0 text-[#64748B]">{tCommon("language")}</span>
            <LocaleSwitcher
              onLocaleChange={async (next) => {
                await updateLocalePreference(next);
                notify.success(t("languageToast"));
              }}
            />
          </div>
        </div>

        {/* Merged Change Password inside Profile Card */}
        <div className="border-t border-[#E2E8F0] pt-3">
          <button
            type="button"
            onClick={() => setPasswordOpen((prev) => !prev)}
            aria-expanded={passwordOpen}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm font-medium text-[#172033] hover:bg-[#F4F6FA] cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#2563EB]" />
              {tAuth("changePasswordTitle")}
            </span>
            {passwordOpen ? (
              <ChevronUp className="h-4 w-4 text-[#64748B]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#64748B]" />
            )}
          </button>

          {passwordOpen ? (
            <form onSubmit={handleSubmit(onPasswordSubmit)} className="mt-3 space-y-3">
              <div>
                <Label htmlFor="emp-cur-pw">{tAuth("currentPassword")}</Label>
                <Input
                  id="emp-cur-pw"
                  type="password"
                  autoComplete="current-password"
                  {...register("currentPassword")}
                />
                {errors.currentPassword ? (
                  <p className="mt-1 text-xs text-red-600">{tVal("required")}</p>
                ) : null}
              </div>
              <div>
                <Label htmlFor="emp-new-pw">{tAuth("newPassword")}</Label>
                <Input
                  id="emp-new-pw"
                  type="password"
                  autoComplete="new-password"
                  {...register("newPassword")}
                />
                {errors.newPassword ? (
                  <p className="mt-1 text-xs text-red-600">{tVal("minPassword")}</p>
                ) : null}
              </div>
              <div>
                <Label htmlFor="emp-conf-pw">{tAuth("confirmPassword")}</Label>
                <Input
                  id="emp-conf-pw"
                  type="password"
                  autoComplete="new-password"
                  {...register("confirmPassword")}
                />
                {errors.confirmPassword ? (
                  <p className="mt-1 text-xs text-red-600">{tVal("passwordsDoNotMatch")}</p>
                ) : null}
              </div>
              <Button type="submit" className="w-full" isLoading={isSubmitting}>
                {isSubmitting ? tCommon("saving") : tAuth("updatePassword")}
              </Button>
            </form>
          ) : null}
        </div>

        <div className="border-t border-[#E2E8F0] pt-3">
          <Button variant="destructive" className="w-full" onClick={() => void logout()}>
            <LogOut className="h-4 w-4" />
            {tCommon("logout")}
          </Button>
        </div>
      </div>
    </div>
  );
}
