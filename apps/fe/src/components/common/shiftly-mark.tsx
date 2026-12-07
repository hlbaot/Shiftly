import Image from "next/image";
import { cn } from "@/lib/utils";

/** Square brand icon (public/logo/logo.png). The artwork has padding, so it is scaled up slightly. */
export function ShiftlyMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center", className)}>
      <Image
        src="/logo/logo.png"
        alt=""
        aria-hidden="true"
        width={96}
        height={96}
        priority
        className="h-full w-full scale-[1.45] object-contain"
      />
    </span>
  );
}

/** Full horizontal brand logo with wordmark (public/logo/logo_text.png). */
export function ShiftlyLogo({ className = "h-12" }: { className?: string }) {
  return (
    <Image
      src="/logo/logo_text.png"
      alt="Shiftly"
      width={2172}
      height={724}
      priority
      className={cn("w-auto shrink-0 object-contain", className)}
    />
  );
}
