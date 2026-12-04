"use client";

/**
 * Admin Project Detail (docs/04 §29, docs/05 §29). The same V1 record the
 * participants see (Overview, Agreed scope, Brief, Commercial and Payment
 * summary, Original Request) plus audit, read-only. Only the Creative closes
 * a Project. No tasks, milestones, chat or deliverables (CLAUDE.md §5).
 */
import { ArrowRight, Eye, ShieldCheck } from "lucide-react";
import NextLink from "next/link";
import { BriefAnswers } from "@/components/brief/brief-answers";
import { PageContainer, PageHeader, Panel } from "@/components/layout/page";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { NotFoundScreen } from "@/components/layout/state-screens";
import { ScopeSummary } from "@/components/request/request-summaries";
import { ButtonLink } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import type { RequestRef } from "@/features/projects/model";
import { useMergedProject } from "@/features/requests/simulated-requests";
import { formatMoney, money, projectStatusLabel } from "@/lib/domain";
import { formatDate, formatPercent, formatTurnaround } from "@/lib/format";
import { useMounted } from "@/lib/use-mounted";
import type { AuditEvent, Project } from "@/types";
import { AuditList, Facts, linkClass } from "./admin-parts";
import { useMergedAudit } from "./simulated-admin";

export function AdminProjectDetail(props: {
  projectId: string;
  /** Null when the Project was started in this browser (fixture phase). */
  project: Project | null;
  requests: Record<string, RequestRef>;
  audit: AuditEvent[];
  names: Record<string, string>;
}) {
  const mounted = useMounted();
  const project = useMergedProject(props.project, props.projectId);
  const audit = useMergedAudit(props.audit).filter((e) => e.entityId === props.projectId);

  if (!project) {
    if (!props.project && !mounted) return <PageSkeleton />;
    return (
      <NotFoundScreen
        headingLevel="h1"
        title="We can't find that Project"
        description="The link may be wrong."
        action={{ href: "/admin/projects", label: "Go to Projects" }}
      />
    );
  }

  const creative = props.names[project.creativeId] ?? project.service.creative.displayName;
  const client = props.names[project.clientId] ?? "Unknown Client";
  const a = project.agreement;
  const pay = project.paymentSummary;
  const fmt = (minor: bigint) => formatMoney(money(minor, pay.currency));
  const request = props.requests[project.requestId];

  return (
    <PageContainer>
      <PageHeader
        title={project.title}
        eyebrow={project.service.name}
        back={{ href: "/admin/projects", label: "Projects" }}
        status={<StatusBadge status={projectStatusLabel(project.status)} />}
        actions={
          <ButtonLink href={`/admin/requests/${project.requestId}`} variant="secondary">
            View original Request
            <ArrowRight aria-hidden="true" />
          </ButtonLink>
        }
      />

      <div className="flex flex-col gap-6">
        <p className="flex items-start gap-2 rounded-lg bg-surface-subtle px-4 py-3 text-body-sm text-foreground-secondary">
          <Eye aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-foreground-muted" />
          Read-only. Only {creative.split(" ")[0]} can close this Project.
        </p>

        <Panel id="overview" headingLevel="h2" title="Overview">
          <Facts
            rows={[
              [
                "Creative",
                <NextLink
                  key="cr"
                  href={`/admin/users/${project.creativeId}`}
                  className={linkClass}
                >
                  {creative}
                </NextLink>,
              ],
              [
                "Client",
                <NextLink key="cl" href={`/admin/users/${project.clientId}`} className={linkClass}>
                  {client}
                </NextLink>,
              ],
              ["Started", formatDate(project.startedAt)],
              ["Completed", project.completedAt ? formatDate(project.completedAt) : "Not yet"],
              ["Agreed timeline", formatTurnaround(project.agreedTimeline)],
              ["Original Request", request?.reference ?? "Not available"],
            ]}
          />
        </Panel>

        <Panel
          id="scope"
          headingLevel="h2"
          title="Agreed scope"
          description="As agreed before the Project started."
        >
          <ScopeSummary scope={a.scope} currency={a.currency} />
        </Panel>

        <Panel id="brief" headingLevel="h2" title="Brief" description="As the Client submitted it.">
          <BriefAnswers snapshot={project.brief} />
        </Panel>

        <Panel id="commercial" headingLevel="h2" title="Commercial summary">
          <Facts
            rows={[
              ["Agreed price", fmt(a.agreedPriceMinor)],
              [
                "Commitment",
                a.commitmentAmountMinor
                  ? `${fmt(a.commitmentAmountMinor)}${a.commitmentBps ? ` (${formatPercent(a.commitmentBps)})` : ""}`
                  : "None",
              ],
              ["Agreed on", formatDate(a.agreedAt)],
            ]}
          />
        </Panel>

        <Panel
          id="payment"
          headingLevel="h2"
          title="Payment summary"
          description="Captured when the Project started. Confirmed is what the Creative recorded as received."
        >
          <Facts
            rows={[
              ["Project total", fmt(pay.projectTotalMinor)],
              [
                "Commitment",
                pay.requiredCommitmentMinor ? fmt(pay.requiredCommitmentMinor) : "None",
              ],
              ["Confirmed", fmt(pay.totalConfirmedMinor)],
              ["Outstanding balance", fmt(pay.outstandingBalanceMinor)],
            ]}
          />
          <p className="flex items-start gap-2 text-body-sm text-foreground-secondary">
            <ShieldCheck
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-foreground-muted"
            />
            Modgeto does not collect Client Project payments. Any balance is settled directly
            between {client} and {creative}.
          </p>
        </Panel>

        <Panel id="audit" headingLevel="h2" title="Audit events">
          <AuditList events={audit} names={props.names} empty="No audit events for this Project." />
        </Panel>
      </div>
    </PageContainer>
  );
}
