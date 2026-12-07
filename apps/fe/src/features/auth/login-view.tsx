"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { UserRole } from "@shiftly/shared";
import { AlertTriangle, Eye, EyeOff, Lock, ShieldBan, User } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { LocaleSwitcher } from "@/components/common/locale-switcher";
import { ShiftlyLogo } from "@/components/common/shiftly-mark";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import {
  extractApiErrorCode,
  extractApiErrorReason,
  getTranslatedErrorMessage,
} from "@/lib/error-helper";
import { useAuth } from "@/providers/auth-provider";

const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

type LoginFormValues = z.infer<typeof loginSchema>;

type LoginErrorState = {
  message: string;
  isDeactivated: boolean;
  reason: string | null;
};

export function LoginView() {
  const tAuth = useTranslations("auth");
  const tVal = useTranslations("validation");
  const tErr = useTranslations("errors");
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, isLoading, login } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [submitError, setSubmitError] = useState<LoginErrorState | null>(null);

  const sessionExpired = searchParams.get("reason") === "expired";

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  useEffect(() => {
    if (isLoading || !user) return;
    if (user.mustChangePassword) {
      router.replace("/change-password", { locale: user.locale });
    } else if (user.role === UserRole.SUPER_ADMIN) {
      router.replace("/admin/owners", { locale: user.locale });
    } else if (user.role === UserRole.BUSINESS_OWNER) {
      router.replace("/owner/dashboard", { locale: user.locale });
    } else {
      router.replace("/employee/work", { locale: user.locale });
    }
  }, [user, isLoading, router]);

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitError(null);
    try {
      await login(values.username, values.password);
    } catch (error) {
      const code = extractApiErrorCode(error);
      const isDeactivated = code === "ACCOUNT_DEACTIVATED";
      const reason = isDeactivated ? extractApiErrorReason(error) : null;
      const msg = getTranslatedErrorMessage(
        error,
        (key) => tErr(key),
        (key) => tErr.has(key),
      );
      setSubmitError({ message: msg, isDeactivated, reason });
    }
  };

  return (
    <div className="mx-auto w-full max-w-[420px]">
      <div className="overflow-hidden rounded-3xl border border-[#E2E8F0]/90 bg-white/95 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.12)] backdrop-blur-sm">
        <div className="h-1.5 bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#10B981]" />

        <div className="p-6 sm:p-8">
          {/* Integrated brand + locale header */}
          <div className="mb-6 flex items-center justify-between gap-3 border-b border-[#F1F5F9] pb-4">
            <ShiftlyLogo className="-ml-2 h-14" />
            <LocaleSwitcher />
          </div>

          <div className="mb-6">
            <h1 className="text-xl font-bold tracking-tight text-[#172033] sm:text-2xl">
              {tAuth("signInTitle")}
            </h1>
            <p className="mt-1 text-sm text-[#64748B]">{tAuth("signInSubtitle")}</p>
          </div>

          {sessionExpired ? (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-[#FEF3C7] p-3 text-sm text-[#92400E]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{tAuth("sessionExpired")}</span>
            </div>
          ) : null}

          {submitError ? (
            submitError.isDeactivated ? (
              <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950">
                <div className="flex items-start gap-2.5">
                  <ShieldBan className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="font-semibold text-amber-900">{tAuth("accountBlockedTitle")}</p>
                    <p className="text-xs leading-relaxed text-amber-900/90">
                      {tAuth("accountDeactivated")}
                    </p>
                    {submitError.reason ? (
                      <div className="rounded-lg border border-amber-200 bg-white/80 px-3 py-2 text-xs text-[#172033]">
                        <span className="font-semibold text-amber-900">
                          {tAuth("deactivationReasonLabel")}:{" "}
                        </span>
                        <span className="whitespace-pre-wrap break-words">{submitError.reason}</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {submitError.message}
              </div>
            )
          ) : null}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div>
              <Label htmlFor="username">{tAuth("username")}</Label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <Input
                  id="username"
                  autoComplete="username"
                  placeholder={tAuth("usernamePlaceholder")}
                  className="pl-9"
                  {...register("username")}
                />
              </div>
              {errors.username ? (
                <p className="mt-1 text-xs text-red-600">{tVal("required")}</p>
              ) : null}
            </div>

            <div>
              <Label htmlFor="password">{tAuth("password")}</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder={tAuth("passwordPlaceholder")}
                  className="pl-9 pr-11"
                  {...register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? tAuth("hidePassword") : tAuth("showPassword")}
                  className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-[#64748B] hover:bg-[#F4F6FA] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password ? (
                <p className="mt-1 text-xs text-red-600">{tVal("required")}</p>
              ) : null}
            </div>

            <Button
              type="submit"
              className="mt-2 w-full shadow-md shadow-[#2563EB]/20 hover:shadow-lg hover:shadow-[#2563EB]/25"
              size="lg"
              isLoading={isSubmitting}
            >
              {isSubmitting ? tAuth("signingIn") : tAuth("signIn")}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
