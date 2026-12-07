import type { ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
  {
    variants: {
      variant: {
        neutral: "bg-[#F4F6FA] text-[#64748B] border border-[#E2E8F0]",
        blue: "bg-[#DBEAFE] text-[#1E40AF]",
        mint: "bg-[#DCFCE7] text-[#166534]",
        amber: "bg-[#FEF3C7] text-[#92400E]",
        rose: "bg-red-50 text-red-700 border border-red-200",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export function Badge({
  variant,
  className,
  children,
}: VariantProps<typeof badgeVariants> & { className?: string; children: ReactNode }) {
  return <span className={cn(badgeVariants({ variant }), className)}>{children}</span>;
}
