"use client";

/**
 * Admin Audit Event detail (docs/04 §31): who did what to which record,
 * the state before and after, the reason and when. Read-only. Events made
 * in this browser during the fixture phase are found once it has loaded.
 */
import { ArrowRight } from "lucide-react";
import NextLink from "next/link";
import { PageContainer, PageHeader, Panel } from "@/components/layout/page";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { NotFoundScreen } from "@/components/layout/state-screens";
import { ButtonLink } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import { useMounted } from "@/lib/use-mounted";
import type { AuditEvent } from "@/types";
import { Facts, actorName, linkClass } from "./admin-parts";
import { entityHref, entityWord, stateWords } from "./audit-model";
import { auditActionLabel } from "./model";
import { useMergedAudit } from "./simulated-admin";

export function AdminAuditEvent(props: {
  eventId: string;
  audit: AuditEvent[];
  names: Record<string, string>;
  records: Record<string, string>;
}) {
  const mounted = useMounted();
  const event = useMergedAudit(props.audit).find((e) => e.id === props.eventId);

  if (!event) {
    if (!mounted) return <PageSkeleton />;
    return (
      <NotFoundScreen
        headingLevel="h1"
        title="We can't find that audit event"
        description="The link may be wrong."
        action={{ href: "/admin/audit", label: "Go to Audit" }}
      />
    );
  }

  const to = entityHref(event);
  const record = props.records[event.entityId] ?? event.entityId;

  return (
    <PageContainer>
      <PageHeader
        title={auditActionLabel(event.action)}
        eyebrow="Audit event"
        back={{ href: "/admin/audit", label: "Audit" }}
        actions={
          to ? (
            <ButtonLink href={to} variant="secondary">
              Open {entityWord(event.entityType).toLowerCase()}
              <ArrowRight aria-hidden="true" />
            </ButtonLink>
          ) : undefined
        }
      />
      <div className="flex flex-col gap-6">
        <Panel id="event" headingLevel="h2" title="What happened">
          <Facts
            rows={[
              [
                "By",
                event.actorUserId ? (
                  <NextLink
                    key="by"
                    href={`/admin/users/${event.actorUserId}`}
                    className={linkClass}
                  >
                    {actorName(event, props.names)}
                  </NextLink>
                ) : (
                  actorName(event, props.names)
                ),
              ],
              ["When", formatDateTime(event.occurredAt)],
              [
                entityWord(event.entityType),
                to ? (
                  <NextLink key="rec" href={to} className={linkClass}>
                    {record}
                  </NextLink>
                ) : (
                  record
                ),
              ],
              ["Event reference", event.id],
              ["Before", stateWords(event.previousState)],
              ["After", stateWords(event.newState)],
            ]}
          />
        </Panel>
        <Panel id="reason" headingLevel="h2" title="Reason">
          <p className="text-body-sm whitespace-pre-line text-foreground">
            {event.reason ?? "No reason was recorded for this action."}
          </p>
        </Panel>
      </div>
    </PageContainer>
  );
}
