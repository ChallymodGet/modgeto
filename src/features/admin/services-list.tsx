"use client";

/**
 * Admin Services (docs/04 §28): All, Published and Platform disabled, with
 * search by Service or Creative. Read-only list; moderation happens on the
 * Service's detail page. Table on desktop, cards on phones (docs/06 §77).
 */
import { Package, Tags } from "lucide-react";
import { useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { type Column } from "@/components/ui/responsive-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { serviceStatusLabel } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import type { Service, ServiceCategory } from "@/types";
import { AdminListScreen, RecordCell, useGroupFilter } from "./admin-list";
import {
  type ServiceGroup,
  PRICING_MODE_WORDS,
  SERVICE_GROUP_LABELS,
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
  const filter = useGroupFilter(ORDER, BASE);
  const { group } = filter;
  const [query, setQuery] = useState("");
  const creative = (s: Service) => names[s.creativeId] ?? "Unknown Creative";
  const category = (s: Service) => categories.find((c) => c.id === s.categoryId)?.name ?? "None";
  const shown = searchServices(
    services.filter((s) => inServiceGroup(s, group)),
    query,
    creative,
  ).sort((a, b) => a.name.localeCompare(b.name));

  const columns: Column<Service>[] = [
    {
      key: "name",
      header: "Service",
      cell: (s) => (
        <RecordCell href={`${BASE}/${s.id}`} title={s.name} detail={`By ${creative(s)}`} />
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
    <AdminListScreen
      header={{
        title: "Services",
        description: "Every Service on the platform.",
        actions: (
          <ButtonLink href={`${BASE}/categories`} variant="secondary">
            <Tags aria-hidden="true" />
            Categories
          </ButtonLink>
        ),
      }}
      groupsLabel="Service groups"
      filter={filter}
      labels={SERVICE_GROUP_LABELS}
      count={(g) => services.filter((s) => inServiceGroup(s, g)).length}
      search={{
        label: "Search Services",
        placeholder: "Service or Creative",
        query,
        onQueryChange: setQuery,
      }}
      noun={["Service", "Services"]}
      empty={{
        icon: <Package />,
        title: "No Services here",
        description: "Services in this group appear here.",
      }}
      noMatch={{
        title: "No Services match",
        description: "Try another Service or Creative name.",
      }}
      caption={`${SERVICE_GROUP_LABELS[group]} Services`}
      columns={columns}
      rows={shown}
      rowKey={(s) => s.id}
    />
  );
}
