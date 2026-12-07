import type { ReactNode } from "react";

export default function AuthGroupLayout({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#F8FAFC] p-4 sm:p-6">
      {/* Subtle layered architectural grid & pastel ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(#CBD5E1 1px, transparent 1px), linear-gradient(135deg, rgba(219,234,254,0.45) 0%, rgba(248,250,252,0) 45%, rgba(209,250,229,0.45) 100%)",
          backgroundSize: "24px 24px, 100% 100%",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#DBEAFE]/60 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-[#D1FAE5]/60 blur-3xl"
      />
      <div className="relative z-10 w-full max-w-md">{children}</div>
    </main>
  );
}
