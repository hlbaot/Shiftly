"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LogOut, ShieldCheck, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { notify } from "@/lib/notifications";
import { cn } from "@/lib/utils";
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

export function OwnerSettingsContent({
  onClose,
  idPrefix = "owner",
}: {
  onClose?: () => void;
  idPrefix?: string;
}) {
  const tAuth = useTranslations("auth");
  const tCommon = useTranslations("common");
  const tVal = useTranslations("validation");
  const tErr = useTranslations("errors");
  const { user, changePassword, logout } = useAuth();

  const passwordForm = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
  });

  const onErrorToast = (error: unknown) => {
    handleApiError(error, {
      translateError: (k) => tErr(k),
      hasErrorKey: (k) => tErr.has(k),
      context: "owner-settings",
    });
  };

  const handlePasswordSubmit = async (values: z.infer<typeof passwordSchema>) => {
    try {
      await changePassword(values.currentPassword, values.newPassword);
      passwordForm.reset();
      notify.success(tAuth("passwordChanged"));
      onClose?.();
    } catch (error) {
      onErrorToast(error);
    }
  };

  const initial = (user?.fullName ?? "B").slice(0, 1).toUpperCase();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-5">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-sm font-bold text-[#2563EB]">
            {initial}
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-[#172033]">{user?.fullName}</p>
            <p className="truncate text-xs text-[#64748B]">
              @{user?.username}
              {user?.email ? ` · ${user.email}` : ""}
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            onClose?.();
            void logout();
          }}
          className="text-red-600 hover:bg-red-50 hover:text-red-700"
        >
          <LogOut className="h-4 w-4" />
          {tCommon("logout")}
        </Button>
      </div>

      <div className="pt-5">
        <div className="mb-4 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
          <h2 className="text-sm font-semibold text-[#172033]">{tAuth("changePasswordTitle")}</h2>
        </div>
        <form onSubmit={passwordForm.handleSubmit(handlePasswordSubmit)} className="space-y-3.5">
          <div>
            <Label htmlFor={`${idPrefix}-cur-pw`}>{tAuth("currentPassword")}</Label>
            <Input
              id={`${idPrefix}-cur-pw`}
              type="password"
              {...passwordForm.register("currentPassword")}
            />
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <Label htmlFor={`${idPrefix}-new-pw`}>{tAuth("newPassword")}</Label>
              <Input
                id={`${idPrefix}-new-pw`}
                type="password"
                {...passwordForm.register("newPassword")}
              />
              {passwordForm.formState.errors.newPassword ? (
                <p className="mt-1 text-xs text-red-600">{tVal("minPassword")}</p>
              ) : null}
            </div>
            <div>
              <Label htmlFor={`${idPrefix}-conf-pw`}>{tAuth("confirmPassword")}</Label>
              <Input
                id={`${idPrefix}-conf-pw`}
                type="password"
                {...passwordForm.register("confirmPassword")}
              />
              {passwordForm.formState.errors.confirmPassword ? (
                <p className="mt-1 text-xs text-red-600">{tVal("passwordsDoNotMatch")}</p>
              ) : null}
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-1">
            <Button type="submit" isLoading={passwordForm.formState.isSubmitting}>
              {tAuth("updatePassword")}
            </Button>
          </div>
        </form>
      </div>
    </>
  );
}

export function OwnerSettingsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("owner.settings");
  const tCommon = useTranslations("common");
  const [rendered, setRendered] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      let innerRaf = 0;
      const outerRaf = requestAnimationFrame(() => {
        setRendered(true);
        innerRaf = requestAnimationFrame(() => {
          setVisible(true);
        });
      });
      return () => {
        cancelAnimationFrame(outerRaf);
        cancelAnimationFrame(innerRaf);
      };
    }

    const raf = requestAnimationFrame(() => {
      setVisible(false);
    });
    const timer = setTimeout(() => {
      setRendered(false);
    }, 130);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!rendered) return null;

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center p-4",
        visible ? "pointer-events-auto" : "pointer-events-none",
      )}
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-settings-modal-title"
    >
      <div
        onClick={onClose}
        className={cn(
          "fixed inset-0 bg-[#0F172A]/40 backdrop-blur-[2px] transition-opacity",
          visible
            ? "opacity-100 duration-[280ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
            : "opacity-0 duration-[115ms] ease-in",
        )}
      />

      <div
        className={cn(
          "relative z-10 w-full max-w-xl rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xl sm:p-6 transform-gpu will-change-transform transition-[opacity,transform]",
          visible
            ? "translate-y-0 scale-100 opacity-100 duration-[280ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
            : "translate-y-2 scale-95 opacity-0 duration-[115ms] ease-in",
        )}
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h1 id="owner-settings-modal-title" className="text-lg font-bold text-[#172033]">
              {t("title")}
            </h1>
            <p className="mt-0.5 text-sm text-[#64748B]">{t("subtitle")}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tCommon("close")}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#172033]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <OwnerSettingsContent onClose={onClose} idPrefix="owner-modal" />
      </div>
    </div>
  );
}

export function OwnerSettingsView() {
  const t = useTranslations("owner.settings");

  return (
    <div className="space-y-5">
      <PageHeader title={t("title")} description={t("subtitle")} />
      <Card className="max-w-2xl p-5 sm:p-6">
        <OwnerSettingsContent idPrefix="owner-page" />
      </Card>
    </div>
  );
}
