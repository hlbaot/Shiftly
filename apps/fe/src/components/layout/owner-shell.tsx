"use client";

import { UserRole } from "@shiftly/shared";
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { LocaleSwitcher } from "@/components/common/locale-switcher";
import { ShiftlyLogo } from "@/components/common/shiftly-mark";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { OwnerSettingsModal } from "@/features/settings/owner-settings-view";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { useAuth, useRequireRole } from "@/providers/auth-provider";

export function OwnerShell({ children }: { children: ReactNode }) {
  const tNav = useTranslations("nav.owner");
  const tCommon = useTranslations("common");
  const pathname = usePathname();
  const { user, authorized } = useRequireRole(UserRole.BUSINESS_OWNER);
  const { logout, updateLocalePreference } = useAuth();

  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const navItems = [
    { href: "/owner/dashboard", label: tNav("dashboard"), icon: LayoutDashboard },
    { href: "/owner/employees", label: tNav("employees"), icon: Users },
    { href: "/owner/calendar", label: tNav("calendar"), icon: Calendar },
    { href: "/owner/work-logs", label: tNav("workLogs"), icon: ClipboardCheck },
    { href: "/owner/payroll", label: tNav("payroll"), icon: Wallet },
  ] as const;

  const activeNav = navItems.find((item) => pathname.startsWith(item.href));
  const activeLabel = pathname.startsWith("/owner/settings")
    ? tNav("settings")
    : (activeNav?.label ?? tNav("dashboard"));

  if (!authorized || !user) {
    return (
      <div className="min-h-screen bg-[#F4F6FA] p-6">
        <div className="mx-auto max-w-6xl space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <CardSkeleton />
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
    <div className="flex min-h-screen bg-[#F4F6FA] text-[#172033]">
      {/* Desktop collapsible sidebar */}
      <aside
        className={cn(
          "hidden border-r border-[#E2E8F0] bg-white transition-all duration-150 lg:sticky lg:top-0 lg:flex lg:h-screen lg:shrink-0 lg:flex-col",
          collapsed ? "w-[76px]" : "w-64",
        )}
      >
        <div
          className={cn(
            "flex h-16 items-center border-b border-[#E2E8F0]",
            collapsed ? "justify-center px-2" : "justify-between px-4",
          )}
        >
          {!collapsed ? (
            <Link href="/owner/dashboard" className="flex items-center gap-2.5 overflow-hidden">
              <ShiftlyLogo className="-ml-2 h-14" />
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label="Toggle sidebar"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F4F6FA] hover:text-[#172033] cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-5 w-5" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav aria-label="Owner navigation" className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-[#DBEAFE] text-[#2563EB]"
                    : "text-[#64748B] hover:bg-[#F4F6FA] hover:text-[#172033]",
                  collapsed ? "justify-center px-2" : "",
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                {!collapsed ? <span className="truncate">{item.label}</span> : null}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Mobile sidebar drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-[#172033]/40" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-[#E2E8F0] px-4">
              <div className="flex items-center gap-2.5">
                <ShiftlyLogo className="-ml-2 h-14" />
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={tCommon("close")}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F4F6FA]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav aria-label="Mobile owner navigation" className="flex-1 space-y-1 p-3">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={cn(
                      "flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium",
                      active
                        ? "bg-[#DBEAFE] text-[#2563EB]"
                        : "text-[#64748B] hover:bg-[#F4F6FA] hover:text-[#172033]",
                    )}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-[#E2E8F0] p-3">
              <button
                type="button"
                onClick={() => void logout()}
                className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" />
                <span>{tCommon("logout")}</span>
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#172033] hover:bg-[#F4F6FA] lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
              <span className="hidden font-medium text-[#64748B] sm:inline">
                {tCommon("appName")}
              </span>
              <ChevronRight className="hidden h-4 w-4 text-[#94A3B8] sm:inline" />
              <span className="truncate font-semibold text-[#172033]">{activeLabel}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <LocaleSwitcher onLocaleChange={updateLocalePreference} />

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-sm font-medium text-[#172033] hover:bg-[#F4F6FA] cursor-pointer"
              >
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#DBEAFE] text-xs font-semibold text-[#2563EB]">
                  {user.fullName.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden max-w-[120px] truncate sm:inline">{user.fullName}</span>
                <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
              </button>

              {profileMenuOpen ? (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setProfileMenuOpen(false)} />
                  <div className="absolute right-0 z-30 mt-2 w-48 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg">
                    <div className="border-b border-[#E2E8F0] px-3 py-2">
                      <p className="truncate text-sm font-semibold text-[#172033]">
                        {user.fullName}
                      </p>
                      <p className="truncate text-xs text-[#64748B]">@{user.username}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setSettingsOpen(true);
                      }}
                      className="mt-1 flex min-h-[40px] w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-[#172033] hover:bg-[#F4F6FA]"
                    >
                      <Settings className="h-4 w-4 text-[#64748B]" />
                      {tNav("settings")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void logout();
                      }}
                      className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <LogOut className="h-4 w-4" />
                      {tCommon("logout")}
                    </button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>

      <OwnerSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
