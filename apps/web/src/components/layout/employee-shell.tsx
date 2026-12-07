"use client";

import { UserRole } from "@shiftly/shared";
import { CalendarDays, UserRound, Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { LocaleSwitcher } from "@/components/common/locale-switcher";
import { ShiftlyLogo } from "@/components/common/shiftly-mark";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { EmployeeWorkPlaceholder } from "@/features/work-logs/employee-work-placeholder";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { useAuth, useRequireRole } from "@/providers/auth-provider";

export function EmployeeShell({ children }: { children: ReactNode }) {
  const tNav = useTranslations("nav.employee");
  const pathname = usePathname();
  const router = useRouter();
  const isWork = pathname === "/employee/work";
  const { user, authorized } = useRequireRole(UserRole.EMPLOYEE);
  const { updateLocalePreference } = useAuth();

  const profileLabel = user?.fullName?.trim() || user?.username || tNav("profile");

  // Strictly 3 primary navigation items per specification: Work, Salary, Profile
  const navItems = [
    { href: "/employee/work", label: tNav("work"), icon: CalendarDays },
    { href: "/employee/salary", label: tNav("salary"), icon: Wallet },
    { href: "/employee/profile", label: profileLabel, icon: UserRound },
  ] as const;

  if ((!authorized || !user) && !isWork) {
    return (
      <div className="min-h-screen bg-[#F4F6FA] p-4 sm:p-6">
        <div className="mx-auto max-w-4xl space-y-4">
          <CardSkeleton />
          <TableSkeleton rows={4} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F6FA] text-[#172033]">
      {/* Compact top header */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white" inert={!authorized}>
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/employee/work" className="flex items-center gap-2">
              <ShiftlyLogo className="-ml-2 h-12 sm:h-14" />
            </Link>

            {/* Desktop 3-item navigation */}
            <nav aria-label="Employee navigation" className="hidden items-center gap-1.5 sm:flex">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname.startsWith(item.href);
                const prefetchOnIntent =
                  isWork && !active ? () => router.prefetch(item.href) : undefined;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={isWork ? false : undefined}
                    onMouseEnter={prefetchOnIntent}
                    onFocus={prefetchOnIntent}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-[#DBEAFE] text-[#2563EB]"
                        : "text-[#64748B] hover:bg-[#F4F6FA] hover:text-[#172033]",
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="max-w-[140px] truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <LocaleSwitcher onLocaleChange={updateLocalePreference} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-2.5 py-2 pb-[calc(3.85rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-6 sm:pb-8">
        {authorized ? children : <EmployeeWorkPlaceholder />}
      </main>

      {/* Fixed mobile bottom navigation with strictly 3 equally spaced items & safe-area support */}
      <nav
        aria-label="Employee mobile navigation"
        inert={!authorized}
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-[#E2E8F0] bg-white pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={isWork ? false : undefined}
              onFocus={isWork && !active ? () => router.prefetch(item.href) : undefined}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-[56px] flex-col items-center justify-center gap-1 py-2 text-xs font-medium transition-colors",
                active ? "text-[#2563EB]" : "text-[#64748B]",
              )}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="max-w-[96px] truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
