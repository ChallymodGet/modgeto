"use client";

/**
 * Admin Overview (docs/04 §26, docs/06 §76): Needs attention, Platform
 * snapshot, Recent activity and Quick actions. Counts include this browser's
 * simulated Admin changes.
 */
import { CircleAlert, CreditCard, Search, ShieldAlert, Tags, UserX } from "lucide-react";
import NextLink from "next/link";
import { PageContainer, PageHeader, Panel, Section } from "@/components/layout/page";
import { AttentionItem } from "@/components/notifications/activity";
import type { AuditEvent, Request, Service, Subscription, User } from "@/types";
import { AuditList } from "./admin-parts";
import { needsAttention, platformSnapshot } from "./model";
import { useMergedAudit, useMergedUsers, useModeratedServices } from "./simulated-admin";

const ICONS: Record<string, React.ReactNode> = {
  "past-due": <CreditCard />,
  disabled: <ShieldAlert />,
  suspended: <UserX />,
  verifying: <CircleAlert />,
};

const QUICK = [
  { href: "/admin/users", label: "Find a user", icon: Search },
  { href: "/admin/moderation", label: "Review moderation", icon: ShieldAlert },
  { href: "/admin/services/categories", label: "Manage categories", icon: Tags },
  { href: "/admin/subscriptions/capacity-pricing", label: "Capacity pricing", icon: CreditCard },
];

export function AdminOverview(props: {
  users: User[];
  creativeIds: string[];
  services: Service[];
  requests: Request[];
  activeProjects: number;
  subscriptions: Subscription[];
  audit: AuditEvent[];
  names: Record<string, string>;
}) {
  const users = useMergedUsers(props.users);
  const audit = useMergedAudit(props.audit);
  const services = useModeratedServices(props.services);
  const input = { ...props, users, services };
  const attention = needsAttention(input);
  const snapshot = platformSnapshot(input);

  return (
    <PageContainer className="flex flex-col gap-8 md:gap-10">
      <PageHeader title="Overview" description="What needs attention across the platform." />

      <Section id="attention" title="Needs attention">
        {attention.length > 0 ? (
          <ul className="grid gap-3 md:grid-cols-2">
            {attention.map((a) => (
              <li key={a.id}>
                <AttentionItem
                  icon={ICONS[a.id]}
                  title={a.label}
                  count={a.count}
                  tone={a.id === "verifying" ? "info" : "warning"}
                  action={{ href: a.href, label: "Review" }}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl bg-surface p-5 text-body-sm text-foreground-secondary">
            Nothing needs attention right now.
          </p>
        )}
      </Section>

      <Section id="snapshot" title="Platform snapshot">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {snapshot.map((s) => (
            <div key={s.label} className="flex flex-col gap-1 rounded-xl bg-surface p-4">
              <dt className="text-caption text-foreground-muted">{s.label}</dt>
              <dd className="text-[1.75rem] leading-none text-numeral text-foreground tabular-nums">
                {s.value}
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel headingLevel="h2" title="Recent activity">
          <AuditList events={audit.slice(0, 6)} names={props.names} />
          <NextLink
            href="/admin/audit"
            className="w-fit rounded-sm text-label text-primary-text underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            See the full audit log
          </NextLink>
        </Panel>
        <Panel headingLevel="h2" title="Quick actions">
          <ul className="flex flex-col gap-1">
            {QUICK.map((q) => (
              <li key={q.href}>
                <NextLink
                  href={q.href}
                  className="flex min-h-11 items-center gap-3 rounded-md px-2 text-label text-foreground hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-focus"
                >
                  <q.icon aria-hidden="true" className="size-4.5 text-foreground-muted" />
                  {q.label}
                </NextLink>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </PageContainer>
  );
}
