"use client";

/**
 * Admin Moderation (docs/04 §31): suspended accounts, Services disabled by
 * the platform, and the history of moderation actions. Actions themselves
 * happen on User Detail and Service Detail, where the record can be seen
 * in full before acting (docs/05 §26–27).
 */
import NextLink from "next/link";
import { PageContainer, PageHeader, Panel } from "@/components/layout/page";
import { StatusBadge } from "@/components/ui/status-badge";
import { accountStatusLabel, serviceStatusLabel } from "@/lib/domain";
import type { AuditEvent, Service, User } from "@/types";
import { AuditList } from "./admin-parts";
import { isModerationEvent } from "./model";
import { useMergedAudit, useMergedUsers, useModeratedServices } from "./simulated-admin";

const linkClass =
  "rounded-sm text-label text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

export function Moderation(props: {
  users: User[];
  services: Service[];
  audit: AuditEvent[];
  names: Record<string, string>;
}) {
  const users = useMergedUsers(props.users).filter((u) => u.accountStatus === "SUSPENDED");
  const audit = useMergedAudit(props.audit).filter(isModerationEvent);
  const disabled = useModeratedServices(props.services).filter(
    (s) => s.moderation === "PLATFORM_DISABLED",
  );

  return (
    <PageContainer>
      <PageHeader
        title="Moderation"
        description="Suspended accounts, disabled Services and every moderation action."
      />
      <div className="flex flex-col gap-6">
        <Panel
          id="users"
          headingLevel="h2"
          title={`Suspended accounts (${users.length})`}
          description="Open an account to restore it."
        >
          {users.length === 0 ? (
            <p className="text-body-sm text-foreground-secondary">No accounts are suspended.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {users.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <NextLink href={`/admin/users/${u.id}`} className={linkClass}>
                    {u.fullName}
                  </NextLink>
                  <StatusBadge status={accountStatusLabel(u.accountStatus)} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          id="services"
          headingLevel="h2"
          title={`Services disabled by the platform (${disabled.length})`}
          description="Disabled Services take no new Requests. Existing Requests continue."
        >
          {disabled.length === 0 ? (
            <p className="text-body-sm text-foreground-secondary">No Services are disabled.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {disabled.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <span className="flex flex-col gap-0.5">
                    <NextLink href={`/admin/services/${s.id}`} className={linkClass}>
                      {s.name}
                    </NextLink>
                    <span className="text-caption text-foreground-secondary">
                      By {props.names[s.creativeId] ?? "Unknown Creative"}
                    </span>
                  </span>
                  <StatusBadge status={serviceStatusLabel(s.lifecycle, s.moderation)} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel id="history" headingLevel="h2" title="Moderation history">
          <AuditList events={audit} names={props.names} empty="No moderation actions yet." />
        </Panel>
      </div>
    </PageContainer>
  );
}
