import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: ComponentPropsWithoutRef<"div">) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(23,32,51,0.04)]",
        className,
      )}
      {...props}
    />
  );
}
