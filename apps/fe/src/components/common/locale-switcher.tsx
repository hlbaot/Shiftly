"use client";

import { AppLocale } from "@shiftly/shared";
import { Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export function LocaleSwitcher({
  onLocaleChange,
  className,
}: {
  onLocaleChange?: (locale: AppLocale) => void | Promise<void>;
  className?: string;
}) {
  const locale = useLocale() as "en" | "ko";
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("common");

  const handleSwitch = async (nextLocale: AppLocale) => {
    if (nextLocale === locale) return;
    try {
      await onLocaleChange?.(nextLocale);
    } catch {
      return;
    }
    router.replace(pathname, { locale: nextLocale });
  };

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white p-1",
        className,
      )}
      role="group"
      aria-label={t("language")}
    >
      <Languages className="ml-1.5 h-3.5 w-3.5 text-[#64748B]" />
      <button
        type="button"
        lang="en"
        aria-pressed={locale === "en"}
        onClick={() => handleSwitch(AppLocale.EN)}
        className={cn(
          "min-h-[32px] rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer",
          locale === "en"
            ? "bg-[#2563EB] text-white"
            : "text-[#64748B] hover:bg-[#F4F6FA] hover:text-[#172033]",
        )}
      >
        EN
      </button>
      <button
        type="button"
        lang="ko"
        aria-pressed={locale === "ko"}
        onClick={() => handleSwitch(AppLocale.KO)}
        className={cn(
          "min-h-[32px] rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer",
          locale === "ko"
            ? "bg-[#2563EB] text-white"
            : "text-[#64748B] hover:bg-[#F4F6FA] hover:text-[#172033]",
        )}
      >
        한국어
      </button>
    </div>
  );
}
