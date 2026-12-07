import { Suspense } from "react";
import { CardSkeleton } from "@/components/ui/skeleton";
import { LoginView } from "@/features/auth/login-view";

export default function LoginPage() {
  return (
    <Suspense fallback={<CardSkeleton />}>
      <LoginView />
    </Suspense>
  );
}
