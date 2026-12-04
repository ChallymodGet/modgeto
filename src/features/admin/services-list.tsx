"use client";

/**
 * Admin Services (docs/04 §28): All, Published and Platform disabled, with
 * search by Service or Creative. Read-only list; moderation happens on the
 * Service's detail page. Table on desktop, cards on phones (docs/06 §77).
 */
import { Package, Search, Tags } from "lucide-react";
import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PageContainer, PageHeader, SectionLayout } from "@/components/layout/page";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { type Column, ResponsiveTable } from "@/components/ui/responsive-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { serviceStatusLabel } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import type { Service, ServiceCategory } from "@/types";
import {
  type ServiceGroup,
  PRICING_MODE_WORDS,
  SERVICE_GROUP_LABELS,
  SERVICE_GROUP_SLUGS,
  inServiceGroup,
  searchServices,
} from "./services-model";
import { useCategories, useModeratedServices } from "./simulated-admin";

const ORDER: ServiceGroup[] = ["ALL", "PUBLISHED", "DISABLED"];
const BASE = "/admin/services";

export function ServicesList({
  services: base,
  categories: baseCategories,
  names,
}: {
  services: Service[];
  categories: ServiceCategory[];
  names: Record<string, string>;
}) {
  const services = useModeratedServices(base);
  const categories = useCategories(baseCategories);
  const params = useSearchParams();
  const slug = params.get("group");
  const group = ORDER.find((g) => SERVICE_GROUP_SLUGS[g] === slug) ?? "ALL";
  const [query, setQuery] = useState("");
  const creative = (s: Service) => names[s.creativeId] ?? "Unknown Creative";
  const category = (s: Service) => categories.find((c) => c.id === s.categoryId)?.name ?? "None";
  const href = (g: ServiceGroup) =>
    g === "ALL" ? BASE : `${BASE}?group=${SERVICE_GROUP_SLUGS[g]}`;
  const shown = searchServices(
    services.filter((s) => inServiceGroup(s, group)),
    query,
    creative,
  ).sort((a, b) => a.name.localeCompare(b.name));
  const searching = query.trim().length > 0;

  const columns: Column<Service>[] = [
    {
      key: "name",
      header: "Service",
      cell: (s) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <NextLink
            href={`${BASE}/${s.id}`}
            className="w-fit rounded-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {s.name}
          </NextLink>
          <span className="text-caption text-foreground-secondary">By {creative(s)}</span>
        </div>
      ),
    },
    { key: "category", header: "Category", cell: category },
    { key: "pricing", header: "Pricing", cell: (s) => PRICING_MODE_WORDS[s.pricingMode] },
    {
      key: "status",
      header: "Status",
      cell: (s) => <StatusBadge status={serviceStatusLabel(s.lifecycle, s.moderation)} />,
    },
    { key: "updated", header: "Updated", cell: (s) => formatDate(s.updatedAt) },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Services"
        description="Every Service on the platform."
        actions={
          <ButtonLink href={`${BASE}/categories`} variant="secondary">
            <Tags aria-hidden="true" />
            Categories
          </ButtonLink>
        }
      />
      <SectionLayout
        label="Service groups"
        items={ORDER.map((g) => ({
          href: href(g),
          label: SERVICE_GROUP_LABELS[g],
          count: services.filter((s) => inServiceGroup(s, g)).length,
        }))}
        currentHref={href(group)}
      >
        <div className="flex flex-col gap-5">
          <FormField label="Search Services" hideLabel className="sm:max-w-sm">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground-muted"
              />
              <Input
                type="search"
                placeholder="Service or Creative"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          </FormField>
          <p role="status" className="sr-only">
            {shown.length} {shown.length === 1 ? "Service" : "Services"}
          </p>
          {shown.length === 0 ? (
            <EmptyState
              headingLevel="h2"
              icon={searching ? <Search /> : <Package />}
              title={searching ? "No Services match" : "No Services here"}
              description={
                searching
                  ? "Try another Service or Creative name."
                  : "Services in this group appear here."
              }
            />
          ) : (
            <ResponsiveTable
              caption={`${SERVICE_GROUP_LABELS[group]} Services`}
              columns={columns}
              rows={shown}
              rowKey={(s) => s.id}
              breakpoint="lg"
            />
          )}
        </div>
      </SectionLayout>
    </PageContainer>
  );
}
