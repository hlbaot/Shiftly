import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-3 flex flex-col gap-2.5 sm:mb-6 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#172033] sm:text-2xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-0.5 text-xs text-[#64748B] sm:mt-1 sm:text-sm">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
