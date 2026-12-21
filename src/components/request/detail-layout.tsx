import type { ReactNode } from "react";

/**
 * Request and Project detail layout: a summary aside and the section panels.
 * The aside comes first in reading order, so phones show the summary and
 * actions before the sections; on desktop it sticks in a right-hand column.
 */
export function DetailLayout({
  aside,
  asideLabel,
  children,
}: {
  aside: ReactNode;
  /** Accessible name for the aside, e.g. "Request summary". */
  asideLabel: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
      <aside aria-label={asideLabel} className="flex flex-col gap-4 lg:col-start-2 lg:row-start-1">
        <div className="flex flex-col gap-4 rounded-xl bg-surface p-5 lg:sticky lg:top-24">
          {aside}
        </div>
      </aside>
      <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-start-1">{children}</div>
    </div>
  );
}
