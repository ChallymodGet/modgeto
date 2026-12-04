/**
 * Dense table on wider screens, stacked cards on phones (docs/06 §77,
 * CLAUDE.md §8: never rely on wide tables alone). Both views come from the
 * same column list; the hidden one is `display: none`, so assistive
 * technology meets only one. The first column is the row's title and
 * usually holds the link to its detail page.
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Right-align numbers and money. */
  numeric?: boolean;
  /** Leave out of the phone card, e.g. when the title already shows it. */
  hideOnCard?: boolean;
  /** Take the full card width on phones, e.g. a long status badge. */
  wideOnCard?: boolean;
};

export function ResponsiveTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  breakpoint = "md",
}: {
  /** Names the table for screen readers. */
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  breakpoint?: "md" | "lg";
}) {
  const [title, ...rest] = columns;
  const tableShown = breakpoint === "md" ? "hidden md:block" : "hidden lg:block";
  const cardsShown = breakpoint === "md" ? "md:hidden" : "lg:hidden";
  return (
    <>
      <div className={cn(tableShown, "overflow-x-auto rounded-xl border border-border bg-surface")}>
        <table className="w-full border-collapse text-left text-body-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-border bg-surface-subtle">
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn(
                    "px-4 py-3 text-caption font-medium text-foreground-secondary",
                    c.numeric && "text-right",
                  )}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="border-b border-border last:border-0">
                {columns.map((c, i) =>
                  i === 0 ? (
                    <th
                      key={c.key}
                      scope="row"
                      className="px-4 py-3 align-top font-normal text-foreground"
                    >
                      {c.cell(row)}
                    </th>
                  ) : (
                    <td
                      key={c.key}
                      className={cn(
                        "px-4 py-3 align-top text-foreground",
                        c.numeric && "text-right tabular-nums",
                      )}
                    >
                      {c.cell(row)}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className={cn(cardsShown, "flex flex-col gap-3")} aria-label={caption}>
        {rows.map((row) => (
          <li
            key={rowKey(row)}
            className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4"
          >
            <div className="min-w-0">{title.cell(row)}</div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              {rest
                .filter((c) => !c.hideOnCard)
                .map((c) => (
                  <div
                    key={c.key}
                    className={cn("flex min-w-0 flex-col gap-0.5", c.wideOnCard && "col-span-2")}
                  >
                    <dt className="text-caption text-foreground-muted">{c.header}</dt>
                    <dd className="text-body-sm wrap-break-word text-foreground">{c.cell(row)}</dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
