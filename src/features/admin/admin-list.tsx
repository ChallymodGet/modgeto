"use client";

/**
 * The Admin list screen pattern (docs/06 §77): a page header, group
 * navigation with counts, a search field, a live result count, an empty
 * state and a responsive table. Each list supplies its own copy and columns.
 */
import { Search } from "lucide-react";
import { useSearchParams } from "next/navigation";
import type { ComponentProps, ReactNode } from "react";
import { PageContainer, PageHeader, SectionLayout } from "@/components/layout/page";
import { EmptyState } from "@/components/ui/empty-state";
import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";
import { SearchInput } from "@/components/ui/search-input";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AdminLink } from "./admin-parts";

/** "PAST_DUE" → "past-due". Lists pass `slugs` only for groups that read differently. */
const groupSlug = (group: string) => group.toLowerCase().replaceAll("_", "-");

/**
 * The group chosen by `?group=`, and the link for each group. The first group
 * in `order` is the default and links to `base` with no query.
 */
type GroupFilter<G extends string> = {
  order: readonly G[];
  group: G;
  href: (group: G) => string;
};

export function useGroupFilter<G extends string>(
  order: readonly G[],
  base: string,
  slugs?: Record<G, string>,
): GroupFilter<G> {
  const slugOf = (g: G) => slugs?.[g] ?? groupSlug(g);
  const param = useSearchParams().get("group");
  const group = order.find((g) => slugOf(g) === param) ?? order[0];
  const href = (g: G) => (g === order[0] ? base : `${base}?group=${slugOf(g)}`);
  return { order, group, href };
}

type AdminListScreenProps<G extends string, T> = {
  header: ComponentProps<typeof PageHeader>;
  /** Accessible name of the group navigation, such as "User groups". */
  groupsLabel: string;
  filter: GroupFilter<G>;
  labels: Record<G, string>;
  count: (group: G) => number;
  search: { label: string; placeholder: string; query: string; onQueryChange: (q: string) => void };
  /** Singular and plural for the screen-reader result count: ["user", "users"]. */
  noun: readonly [one: string, many: string];
  /** Shown when the group is empty and nothing is being searched. */
  empty: { icon: ReactNode; title: string; description: string };
  /** Shown when a search finds nothing. */
  noMatch: { title: string; description: string };
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
};

export function AdminListScreen<G extends string, T>({
  header,
  groupsLabel,
  filter,
  labels,
  count,
  search,
  noun,
  empty,
  noMatch,
  caption,
  columns,
  rows,
  rowKey,
}: AdminListScreenProps<G, T>) {
  const searching = search.query.trim().length > 0;
  return (
    <PageContainer>
      <PageHeader {...header} />
      <SectionLayout
        label={groupsLabel}
        items={filter.order.map((g) => ({
          href: filter.href(g),
          label: labels[g],
          count: count(g),
        }))}
        currentHref={filter.href(filter.group)}
      >
        <div className="flex flex-col gap-5">
          <SearchInput
            label={search.label}
            placeholder={search.placeholder}
            value={search.query}
            onValueChange={search.onQueryChange}
            className="sm:max-w-sm"
          />
          <p role="status" className="sr-only">
            {plural(rows.length, ...noun)}
          </p>
          {rows.length === 0 ? (
            <EmptyState
              headingLevel="h2"
              icon={searching ? <Search /> : empty.icon}
              title={searching ? noMatch.title : empty.title}
              description={searching ? noMatch.description : empty.description}
            />
          ) : (
            <ResponsiveTable
              caption={caption}
              columns={columns}
              rows={rows}
              rowKey={rowKey}
              breakpoint="lg"
            />
          )}
        </div>
      </SectionLayout>
    </PageContainer>
  );
}

/** A list's first cell: the record's title linking to its detail page, with a caption line under it. */
export function RecordCell({
  href,
  title,
  detail,
  detailClassName,
}: {
  href: string;
  title: ReactNode;
  detail?: ReactNode;
  detailClassName?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <AdminLink href={href} className="w-fit font-medium text-foreground">
        {title}
      </AdminLink>
      {detail && (
        <span className={cn("text-caption text-foreground-secondary", detailClassName)}>
          {detail}
        </span>
      )}
    </div>
  );
}
