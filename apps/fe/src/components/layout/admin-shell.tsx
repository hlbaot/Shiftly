"use client";

import { UserRole } from "@shiftly/shared";
import { ChevronDown, KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { LocaleSwitcher } from "@/components/common/locale-switcher";
import { ShiftlyLogo } from "@/components/common/shiftly-mark";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { useAuth, useRequireRole } from "@/providers/auth-provider";

export function AdminShell({ children }: { children: ReactNode }) {
  const tNav = useTranslations("nav.admin");
  const tCommon = useTranslations("common");
  const { user, authorized } = useRequireRole(UserRole.SUPER_ADMIN);
  const { logout, updateLocalePreference } = useAuth();
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  if (!authorized || !user) {
    return (
      <div className="min-h-screen bg-[#F4F6FA] p-6">
        <div className="mx-auto max-w-6xl space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
          <TableSkeleton />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-[#172033]">
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/admin/owners" className="flex items-center gap-2">
              <ShiftlyLogo className="-ml-2 h-14" />
            </Link>
            <span className="hidden items-center gap-1.5 rounded-full bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#1D4ED8] sm:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5" />
              {tNav("roleLabel")}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <LocaleSwitcher
              onLocaleChange={async (nextLocale) => {
                await updateLocalePreference(nextLocale);
              }}
            />

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                className="flex min-h-[40px] items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-sm font-medium text-[#172033] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#2563EB] text-xs font-semibold text-white">
                  {user.fullName.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden max-w-[140px] truncate sm:inline">{user.fullName}</span>
                <ChevronDown className="h-4 w-4 text-[#64748B]" />
              </button>

              {profileMenuOpen ? (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setProfileMenuOpen(false)}
                  />
                  <div className="absolute right-0 z-40 mt-2 w-56 rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg">
                    <div className="border-b border-[#F1F5F9] px-3 py-2">
                      <p className="truncate text-sm font-semibold text-[#172033]">
                        {user.fullName}
                      </p>
                      <p className="truncate text-xs text-[#64748B]">@{user.username}</p>
                    </div>
                    <Link
                      href="/change-password"
                      onClick={() => setProfileMenuOpen(false)}
                      className="mt-1 flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-[#172033] hover:bg-[#F4F6FA]"
                    >
                      <KeyRound className="h-4 w-4 text-[#64748B]" />
                      <span>{tNav("changePassword")}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void logout();
                      }}
                      className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>{tCommon("logout")}</span>
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
