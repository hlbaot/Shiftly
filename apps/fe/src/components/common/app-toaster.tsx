"use client";

import { useEffect } from "react";
import toast, { Toaster, useToasterStore } from "react-hot-toast";

const MAX_VISIBLE_TOASTS = 3;

export function AppToaster() {
  const { toasts } = useToasterStore();

  useEffect(() => {
    const visibleToasts = toasts.filter((item) => item.visible);
    if (visibleToasts.length <= MAX_VISIBLE_TOASTS) return;

    visibleToasts.slice(MAX_VISIBLE_TOASTS).forEach((item) => {
      toast.dismiss(item.id);
    });
  }, [toasts]);

  return (
    <Toaster
      position="top-center"
      gutter={8}
      containerStyle={{
        top: 16,
        zIndex: 9999,
        pointerEvents: "none",
      }}
      toastOptions={{
        duration: 3000,
      }}
    />
  );
}
