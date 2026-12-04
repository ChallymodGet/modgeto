"use client";

/**
 * Project Detail for both actors (docs/04 §13, §23, §44, §50; docs/06 §73–75;
 * PRJ-004/005). Overview, Agreed Scope, Brief, Commercial Summary, Payment
 * Summary and Original Request. Only the Creative sees Close Project, and
 * only on an Active Project. Nothing here tracks work: tasks, milestones,
 * messages, files, revisions and balance stages are V2 (CLAUDE.md §5).
 * The Close command is real (model.ts); storage is SIMULATED until Phase 8.
 */
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { BriefAnswers } from "@/components/brief/brief-answers";
import { PageContainer, PageHeader, Panel } from "@/components/layout/page";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { NotFoundScreen } from "@/components/layout/state-screens";
import { ScopeSummary } from "@/components/request/request-summaries";
import { Button, ButtonLink } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/ui/status-badge";
import { toast } from "@/components/ui/toast";
import { addNotifications } from "@/features/notifications/simulated-notifications";
import { saveProject, useMergedProject } from "@/features/requests/simulated-requests";
import { formatMoney, money, projectStatusLabel } from "@/lib/domain";
import { formatDate, formatPercent, formatTurnaround } from "@/lib/format";
import { useMounted } from "@/lib/use-mounted";
import type { Project } from "@/types";
import { type RequestRef, closeProjectCommand, projectCompletedNotification } from "./model";

type Actor = "CREATIVE" | "CLIENT";

export function ProjectDetail({
  actor,
  viewerId,
  viewerName,
  projectId,
  project: base,
  names,
  requests,
}: {
  actor: Actor;
  viewerId: string;
  viewerName: string;
  projectId: string;
  /** The repository's copy; null when the Project was started in this browser. */
  project: Project | null;
  /** The other person, by user id. */
  names: Record<string, string>;
  /** The viewer's Requests, for the Original Request section. */
  requests: Record<string, RequestRef>;
}) {
  const mounted = useMounted();
  const found = useMergedProject(base, projectId);
  const owns =
    found !== null && (actor === "CREATIVE" ? found.creativeId : found.clientId) === viewerId;
  const project = owns ? found : null;
  const [confirming, setConfirming] = useState(false);

  if (!project) {
    // A browser-started Project is only known once the browser has loaded.
    if (!base && !mounted) return <PageSkeleton />;
    return (
      <NotFoundScreen
        headingLevel="h1"
        title="We can't find that Project"
        description="It may belong to another account, or the link may be wrong."
        action={{ href: `/app/${actor.toLowerCase()}/projects`, label: "Go to Projects" }}
      />
    );
  }

  const base_ = `/app/${actor.toLowerCase()}`;
  const counterpartId = actor === "CREATIVE" ? project.clientId : project.creativeId;
  const counterpart = names[counterpartId] ?? (actor === "CREATIVE" ? "Client" : "Creative");
  const first = counterpart.split(" ")[0];
  const a = project.agreement;
  const pay = project.paymentSummary;
  const fmt = (minor: bigint) => formatMoney(money(minor, pay.currency));
  const active = project.status === "ACTIVE";
  const canClose = actor === "CREATIVE" && active;
  const request = requests[project.requestId];

  const close = () => {
    const now = new Date().toISOString();
    const result = closeProjectCommand(project, { actor, userId: viewerId, now });
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    if (!saveProject(result.value.project)) {
      toast.error("Couldn't save. Check your connection and try again.");
      return;
    }
    // NOT-002. A notification failure never undoes the close.
    addNotifications([
      projectCompletedNotification(
        result.value.project,
        viewerName,
        now,
        `ntf-${crypto.randomUUID().slice(0, 8)}`,
      ),
    ]);
    setConfirming(false);
    toast.success(`${project.title} is completed. ${first} has been told.`);
  };

  const overview: [string, string][] = [
    ["Service", project.service.name],
    [actor === "CREATIVE" ? "Client" : "Creative", counterpart],
    ["Started", formatDate(project.startedAt)],
    ["Agreed timeline", formatTurnaround(project.agreedTimeline)],
    ...(project.completedAt
      ? ([["Completed", formatDate(project.completedAt)]] as [string, string][])
      : []),
  ];

  const commercial: [string, string][] = [
    ["Agreed price", fmt(a.agreedPriceMinor)],
    [
      "Commitment",
      a.commitmentAmountMinor
        ? `${fmt(a.commitmentAmountMinor)}${a.commitmentBps ? ` (${formatPercent(a.commitmentBps)})` : ""}`
        : "None",
    ],
    ["Agreed on", formatDate(a.agreedAt)],
  ];

  const payment: [string, string][] = [
    ["Project total", fmt(pay.projectTotalMinor)],
    ["Commitment", pay.requiredCommitmentMinor ? fmt(pay.requiredCommitmentMinor) : "None"],
    ["Confirmed", fmt(pay.totalConfirmedMinor)],
    ["Outstanding balance", fmt(pay.outstandingBalanceMinor)],
  ];

  return (
    <PageContainer>
      <PageHeader
        title={project.title}
        back={{ href: `${base_}/projects`, label: "Projects" }}
        status={<StatusBadge status={projectStatusLabel(project.status)} />}
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8">
        <aside
          aria-label="Project summary"
          className="flex flex-col gap-4 lg:col-start-2 lg:row-start-1"
        >
          <div className="flex flex-col gap-4 rounded-xl bg-surface p-5 lg:sticky lg:top-24">
            <p className="text-body-sm text-foreground-secondary">
              {active
                ? actor === "CREATIVE"
                  ? `You started this Project on ${formatDate(project.startedAt)}. Work with ${first} as you agreed. Close the Project when it's finished.`
                  : `${first} started this Project on ${formatDate(project.startedAt)}. ${first} closes it when the work is finished.`
                : `${actor === "CREATIVE" ? "You" : first} closed this Project on ${formatDate(project.completedAt!)}.`}
            </p>
            <div className="flex flex-col gap-0.5">
              <span className="text-caption text-foreground-muted">Agreed price</span>
              <span className="text-h4 text-foreground tabular-nums">
                {fmt(a.agreedPriceMinor)}
              </span>
            </div>
            {canClose && (
              <Button onClick={() => setConfirming(true)} className="w-full">
                <CheckCircle2 aria-hidden="true" />
                Close Project
              </Button>
            )}
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-start-1">
          <Panel id="overview" headingLevel="h2" title="Overview">
            <Facts rows={overview} />
          </Panel>

          <Panel
            id="scope"
            headingLevel="h2"
            title="Agreed scope"
            description="What you both agreed before the Project started. It doesn't change if the Service changes."
          >
            <ScopeSummary scope={a.scope} currency={a.currency} />
          </Panel>

          <Panel
            id="brief"
            headingLevel="h2"
            title={actor === "CREATIVE" ? "Client Brief" : "Your Brief"}
            description="As submitted with the Request."
          >
            <BriefAnswers snapshot={project.brief} />
          </Panel>

          <Panel id="commercial" headingLevel="h2" title="Commercial summary">
            <Facts rows={commercial} />
          </Panel>

          <Panel
            id="payment"
            headingLevel="h2"
            title="Payment summary"
            description={`Confirmed is what ${actor === "CREATIVE" ? "you" : first} recorded as received when the Project started.`}
          >
            <Facts rows={payment} />
            <p className="flex items-start gap-2 text-body-sm text-foreground-secondary">
              <ShieldCheck
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-foreground-muted"
              />
              Modgeto does not collect Client Project payments. Any balance is settled directly
              between you and {first}.
            </p>
          </Panel>

          <Panel id="request" headingLevel="h2" title="Original Request">
            <Facts
              rows={[
                ["Reference", request?.reference ?? "Not available"],
                ["Submitted", request ? formatDate(request.submittedAt) : "Not available"],
              ]}
            />
            <ButtonLink
              href={`${base_}/requests/${project.requestId}`}
              variant="secondary"
              className="self-start"
            >
              View original Request
              <ArrowRight aria-hidden="true" />
            </ButtonLink>
          </Panel>
        </div>
      </div>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Close {project.title}?</DialogTitle>
            <DialogDescription>
              The Project moves to Completed and {first} is told.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-body-sm text-foreground-secondary">
              <li>Closing records that the Project is finished. It can&apos;t be reopened.</li>
              <li>
                Modgeto doesn&apos;t track delivery or balance payments. Agree those directly with{" "}
                {first}.
              </li>
              <li>The agreed scope, Brief and payment summary stay here for both of you.</li>
            </ul>
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary">Keep it active</Button>} />
            <Button onClick={close}>
              <CheckCircle2 aria-hidden="true" />
              Close Project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}

function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:gap-x-6 xl:grid-cols-4">
      {rows.map(([k, v]) => (
        <div key={k} className="flex flex-col gap-0.5">
          <dt className="text-caption text-foreground-muted">{k}</dt>
          <dd className="text-body-sm font-medium wrap-break-word text-foreground tabular-nums">
            {v}
          </dd>
        </div>
      ))}
    </dl>
  );
}
