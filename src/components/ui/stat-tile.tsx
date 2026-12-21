import NextLink from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type StatTileProps = {
  label: string;
  value: ReactNode;
  /** Makes the whole tile a link, for a count that opens its list. */
  href?: string;
  className?: string;
};

/**
 * A labelled count on a white tile. Without `href` it renders a `dt`/`dd`
 * pair, so place it inside a `<dl>`. With `href` the tile is a link with a
 * larger numeral, for dashboard counts that open a filtered list.
 */
function StatTile({ label, value, href, className }: StatTileProps) {
  if (href)
    return (
      <NextLink
        href={href}
        className={cn(
          "flex h-full flex-col gap-2 rounded-xl bg-surface p-4 transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus md:p-5",
          className,
        )}
      >
        <span className="text-body-sm text-foreground-secondary">{label}</span>
        <span className="text-[2.25rem] leading-none text-numeral text-foreground">{value}</span>
      </NextLink>
    );
  return (
    <div className={cn("flex flex-col gap-1 rounded-xl bg-surface p-4", className)}>
      <dt className="text-caption text-foreground-muted">{label}</dt>
      <dd className="text-[1.75rem] leading-none text-numeral text-foreground tabular-nums">
        {value}
      </dd>
    </div>
  );
}

export { StatTile };
export type { StatTileProps };
