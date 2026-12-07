import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-slate-200/70", className)} />;
}

export function CardSkeleton() {
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="mt-3 h-7 w-40" />
      <Skeleton className="mt-2 h-3 w-24" />
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-5">
      <Skeleton className="h-5 w-48" />
      {Array.from({ length: rows }).map((_, idx) => (
        <Skeleton key={idx} className="h-12 w-full" />
      ))}
    </div>
  );
}
