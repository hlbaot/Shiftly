"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import axios from "axios";
import { useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { GlobalApiLoader } from "@/components/common/global-api-loader";
import { AuthProvider } from "./auth-provider";

export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: (failureCount, error) => {
              const status = axios.isAxiosError(error) ? error.response?.status : undefined;
              return failureCount < 1 && (status === undefined || status >= 500);
            },
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
      <GlobalApiLoader />
      <Toaster richColors position="top-right" />
    </QueryClientProvider>
  );
}
