"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { UserRole } from "@shiftly/shared";
import { Eye, EyeOff, ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { LocaleSwitcher } from "@/components/common/locale-switcher";
import { ShiftlyLogo } from "@/components/common/shiftly-mark";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { notify } from "@/lib/notifications";
import { handleApiError } from "@/logs";
import { useAuth } from "@/providers/auth-provider";

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8),
    confirmPassword: z.string().min(8),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "MISMATCH",
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export function ChangePasswordView() {
  const tAuth = useTranslations("auth");
  const tCommon = useTranslations("common");
  const tVal = useTranslations("validation");
  const tErr = useTranslations("errors");
  const router = useRouter();
  const { user, isLoading, changePassword, logout } = useAuth();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
  });

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [isLoading, user, router]);

  const onSubmit = async (values: ChangePasswordValues) => {
    setSubmitError(null);
    try {
      const updated = await changePassword(values.currentPassword, values.newPassword);
      notify.success(tAuth("passwordChanged"));
      if (updated.role === UserRole.SUPER_ADMIN) {
        router.replace("/admin/owners");
      } else if (updated.role === UserRole.MANAGER) {
        router.replace("/owner/dashboard");
      } else {
        router.replace("/employee/work");
      }
    } catch (error) {
      setSubmitError(
        handleApiError(error, {
          translateError: (key) => tErr(key),
          hasErrorKey: (key) => tErr.has(key),
          context: "change-password",
          silent: true,
        }),
      );
    }
  };

  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <div className="flex items-center justify-between">
        <ShiftlyLogo className="-ml-2 h-14" />
        <LocaleSwitcher />
      </div>

      <Card className="p-6 sm:p-8">
        <h1 className="text-xl font-semibold text-[#172033]">{tAuth("changePasswordTitle")}</h1>

        {user?.mustChangePassword ? (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-[#FEF3C7] p-3 text-sm text-[#92400E]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{tAuth("changePasswordTempNotice")}</span>
          </div>
        ) : null}

        {submitError ? (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {submitError}
          </div>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
          <div>
            <Label htmlFor="currentPassword">{tAuth("currentPassword")}</Label>
            <div className="relative">
              <Input
                id="currentPassword"
                type={showCurrent ? "text" : "password"}
                autoComplete="current-password"
                className="pr-11"
                {...register("currentPassword")}
              />
              <button
                type="button"
                onClick={() => setShowCurrent((prev) => !prev)}
                aria-label={showCurrent ? tAuth("hidePassword") : tAuth("showPassword")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#172033] cursor-pointer"
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.currentPassword ? (
              <p className="mt-1 text-xs text-red-600">{tVal("required")}</p>
            ) : null}
          </div>

          <div>
            <Label htmlFor="newPassword">{tAuth("newPassword")}</Label>
            <div className="relative">
              <Input
                id="newPassword"
                type={showNew ? "text" : "password"}
                autoComplete="new-password"
                className="pr-11"
                {...register("newPassword")}
              />
              <button
                type="button"
                onClick={() => setShowNew((prev) => !prev)}
                aria-label={showNew ? tAuth("hidePassword") : tAuth("showPassword")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#172033] cursor-pointer"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.newPassword ? (
              <p className="mt-1 text-xs text-red-600">{tVal("minPassword")}</p>
            ) : null}
          </div>

          <div>
            <Label htmlFor="confirmPassword">{tAuth("confirmPassword")}</Label>
            <div className="relative">
              <Input
                id="confirmPassword"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                className="pr-11"
                {...register("confirmPassword")}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={showConfirm ? tAuth("hidePassword") : tAuth("showPassword")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#172033] cursor-pointer"
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.confirmPassword ? (
              <p className="mt-1 text-xs text-red-600">{tVal("passwordsDoNotMatch")}</p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2 pt-1 sm:flex-row">
            <Button type="submit" className="flex-1" isLoading={isSubmitting}>
              {isSubmitting ? tCommon("saving") : tAuth("updatePassword")}
            </Button>
            <Button type="button" variant="outline" onClick={() => void logout()}>
              {tCommon("logout")}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
