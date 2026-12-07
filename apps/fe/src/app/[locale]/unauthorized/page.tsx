"use client";

import { UserRole } from "@shiftly/shared";
import { ShieldOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useRouter } from "@/i18n/navigation";
import { useAuth } from "@/providers/auth-provider";

export default function UnauthorizedPage() {
  const t = useTranslations("auth");
  const router = useRouter();
  const { user } = useAuth();

  const handleBack = () => {
    if (!user) {
      router.replace("/login");
    } else if (user.role === UserRole.SUPER_ADMIN) {
      router.replace("/admin/owners");
    } else if (user.role === UserRole.BUSINESS_OWNER) {
      router.replace("/owner/dashboard");
    } else {
      router.replace("/employee/work");
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F4F6FA] p-6">
      <Card className="w-full max-w-md p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FEF3C7] text-[#92400E]">
          <ShieldOff className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-semibold text-[#172033]">{t("unauthorizedTitle")}</h1>
        <p className="mt-2 text-sm text-[#64748B]">{t("unauthorizedDescription")}</p>
        <Button onClick={handleBack} className="mt-6 w-full">
          {t("backToHome")}
        </Button>
      </Card>
    </main>
  );
}
