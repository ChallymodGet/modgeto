import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type FactListProps = {
  rows: readonly (readonly [label: string, value: ReactNode])[];
  /** Overrides the grid columns, for example "sm:grid-cols-2 xl:grid-cols-2". */
  className?: string;
};

/** Label and value pairs as a definition list: one column on mobile, up to four on wide screens. */
function FactList({ rows, className }: FactListProps) {
  return (
    <dl className={cn("grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-4", className)}>
      {rows.map(([label, value]) => (
        <div key={label} className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-caption text-foreground-muted">{label}</dt>
          <dd className="text-body-sm font-medium wrap-break-word text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export { FactList };
export type { FactListProps };
