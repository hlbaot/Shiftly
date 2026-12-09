"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AppLocale, UserRole } from "@shiftly/shared";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { replaceSession, setAuthEventHandlers } from "@/lib/api-client";
import { handleApiError } from "@/logs";
import { authService } from "@/features/auth/auth.service";
import { useEmployeesStore } from "@/features/employees/employees-store";
import type { AuthUserSummary } from "@/types/api.types";

interface AuthContextValue {
  user: AuthUserSummary | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  sessionExpired: boolean;
  login: (username: string, password: string) => Promise<AuthUserSummary>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<AuthUserSummary>;
  updateLocalePreference: (locale: AppLocale) => Promise<void>;
  updateProfile: typeof authService.updateProfile;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);
  const router = useRouter();
  const queryClient = useQueryClient();
  const tError = useTranslations("errors");

  const reportError = useCallback(
    (error: unknown) => {
      handleApiError(error, {
        translateError: (key) => tError(key),
        hasErrorKey: (key) => tError.has(key),
        context: "auth",
      });
    },
    [tError],
  );
  const reportBootstrapError = useEffectEvent(reportError);

  useEffect(() => {
    setAuthEventHandlers({
      onSessionExpired: () => {
        setSessionExpired(true);
        setUser(null);
        replaceSession();
        queryClient.clear();
        router.replace("/login?reason=expired");
      },
      onPasswordChangeRequired: () => {
        setUser((current) => (current ? { ...current, mustChangePassword: true } : null));
      },
    });
    return () => setAuthEventHandlers();
  }, [queryClient, router]);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      try {
        const restoredUser = await authService.restore();
        if (active) setUser(restoredUser);
      } catch (error) {
        if (active) reportBootstrapError(error);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void bootstrapSession();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await authService.login({ username, password });
      queryClient.clear();
      setSessionExpired(false);
      setUser(res.user);
      return res.user;
    },
    [queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch (error) {
      reportError(error);
      return;
    }
    setSessionExpired(false);
    setUser(null);
    queryClient.clear();
    router.replace("/login");
  }, [queryClient, reportError, router]);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const res = await authService.changePassword({ currentPassword, newPassword });
    setUser(res.user);
    return res.user;
  }, []);

  const updateLocalePreference = useCallback(
    async (locale: AppLocale) => {
      try {
        const updated = await authService.updatePreferences(locale);
        setUser(updated);
      } catch (error) {
        reportError(error);
        throw error;
      }
    },
    [reportError],
  );

  const updateProfile = useCallback<AuthContextValue["updateProfile"]>(
    async (payload) => {
      const updated = await authService.updateProfile(payload);
      setUser(updated);
      useEmployeesStore.getState().patch(updated.id, {
        fullName: updated.fullName,
        phone: updated.phone,
        email: updated.email,
      });
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      return updated;
    },
    [queryClient],
  );

  const refreshUser = useCallback(async () => {
    const me = await authService.getMe();
    setUser(me);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      sessionExpired,
      login,
      logout,
      changePassword,
      updateLocalePreference,
      updateProfile,
      refreshUser,
    }),
    [
      user,
      isLoading,
      sessionExpired,
      login,
      logout,
      changePassword,
      updateLocalePreference,
      updateProfile,
      refreshUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}

export function useRequireRole(requiredRole?: UserRole) {
  const { user, isLoading, sessionExpired } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    if (!user) {
      router.replace(sessionExpired ? "/login?reason=expired" : "/login");
      return;
    }

    if (user.mustChangePassword) {
      router.replace("/change-password");
      return;
    }

    if (requiredRole && user.role !== requiredRole) {
      router.replace("/unauthorized");
    }
  }, [user, isLoading, requiredRole, router, sessionExpired]);

  const authorized = Boolean(
    !isLoading && user && !user.mustChangePassword && (!requiredRole || user.role === requiredRole),
  );

  return { user, isLoading, authorized };
}
