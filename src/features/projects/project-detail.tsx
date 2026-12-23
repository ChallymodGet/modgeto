"use client";

/**
 * Project Detail for both actors (docs/04 §13, §23, §44, §50; docs/06 §73–75;
 * PRJ-004/005). Overview, Agreed Scope, Brief, Commercial Summary, Payment
 * Summary and Original Request. Only the Creative sees Close Project, and
 * only on an Active Project. Nothing here tracks work: tasks, milestones,
 * messages, files, revisions and balance stages are V2 (CLAUDE.md §5).
 * The Close command is real (model.ts); storage is SIMULATED until Phase 8.
 */
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { BriefAnswers } from "@/components/brief/brief-answers";
import { PageContainer, PageHeader, Panel } from "@/components/layout/page";
import { PageSkeleton } from "@/components/layout/route-helpers";
import { NotFoundScreen } from "@/components/layout/state-screens";
import { ExternalPaymentNote } from "@/components/payment/payment";
import { DetailLayout } from "@/components/request/detail-layout";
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
import { FactList } from "@/components/ui/fact-list";
import { StatusBadge } from "@/components/ui/status-badge";
import { SAVE_FAILED, toast } from "@/components/ui/toast";
import { useRealData } from "@/features/data/data-mode";
import { addNotifications } from "@/features/notifications/simulated-notifications";
import { closeProjectAction } from "@/features/requests/command-actions";
import { saveProject, useMergedProject } from "@/features/requests/simulated-requests";
import { type Participant, projectStatusLabel } from "@/lib/domain";
import { formatDate, formatPercent, formatTurnaround, formatAmount } from "@/lib/format";
import { newId } from "@/lib/id";
import { useMounted } from "@/lib/use-mounted";
import type { Project } from "@/types";
import { type RequestRef, closeProjectCommand, projectCompletedNotification } from "./model";

export function ProjectDetail({
  actor,
  viewerId,
  viewerName,
  projectId,
  project: base,
  names,
  requests,
}: {
  actor: Participant;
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
  const real = useRealData();
  const router = useRouter();
  const closing = useRef(false);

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
  const active = project.status === "ACTIVE";
  const canClose = actor === "CREATIVE" && active;
  const request = requests[project.requestId];

  const close = async () => {
    const now = new Date().toISOString();
    const result = closeProjectCommand(project, { actor, userId: viewerId, now });
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    if (real) {
      // With real accounts the server checks and closes it (8e-2c-2).
      if (closing.current) return;
      closing.current = true;
      const saved = await closeProjectAction(project.id).catch(() => ({
        ok: false as const,
        message: SAVE_FAILED,
      }));
      closing.current = false;
      if (!saved.ok) {
        toast.error(saved.message);
        return;
      }
      setConfirming(false);
      toast.success(`${project.title} is completed.`);
      router.refresh();
      return;
    }
    if (!saveProject(result.value.project)) {
      toast.error(SAVE_FAILED);
      return;
    }
    // NOT-002. A notification failure never undoes the close.
    addNotifications([
      projectCompletedNotification(result.value.project, viewerName, now, newId("ntf")),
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
    ["Agreed price", formatAmount(a.agreedPriceMinor, pay.currency)],
    [
      "Commitment",
      a.commitmentAmountMinor
        ? `${formatAmount(a.commitmentAmountMinor, pay.currency)}${a.commitmentBps ? ` (${formatPercent(a.commitmentBps)})` : ""}`
        : "None",
    ],
    ["Agreed on", formatDate(a.agreedAt)],
  ];

  const payment: [string, string][] = [
    ["Project total", formatAmount(pay.projectTotalMinor, pay.currency)],
    [
      "Commitment",
      pay.requiredCommitmentMinor
        ? formatAmount(pay.requiredCommitmentMinor, pay.currency)
        : "None",
    ],
    ["Confirmed", formatAmount(pay.totalConfirmedMinor, pay.currency)],
    ["Outstanding balance", formatAmount(pay.outstandingBalanceMinor, pay.currency)],
  ];

  return (
    <PageContainer>
      <PageHeader
        title={project.title}
        back={{ href: `${base_}/projects`, label: "Projects" }}
        status={<StatusBadge status={projectStatusLabel(project.status)} />}
      />

      <DetailLayout
        asideLabel="Project summary"
        aside={
          <>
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
                {formatAmount(a.agreedPriceMinor, pay.currency)}
              </span>
            </div>
            {canClose && (
              <Button onClick={() => setConfirming(true)} className="w-full">
                <CheckCircle2 aria-hidden="true" />
                Close Project
              </Button>
            )}
          </>
        }
      >
        <Panel id="overview" headingLevel="h2" title="Overview">
          <ProjectFacts rows={overview} />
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
          <ProjectFacts rows={commercial} />
        </Panel>

        <Panel
          id="payment"
          headingLevel="h2"
          title="Payment summary"
          description={`Confirmed is what ${actor === "CREATIVE" ? "you" : first} recorded as received when the Project started.`}
        >
          <ProjectFacts rows={payment} />
          <ExternalPaymentNote>
            Modgeto does not collect Client Project payments. Any balance is settled directly
            between you and {first}.
          </ExternalPaymentNote>
        </Panel>

        <Panel id="request" headingLevel="h2" title="Original Request">
          <ProjectFacts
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
      </DetailLayout>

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
            <Button onClick={() => void close()}>
              <CheckCircle2 aria-hidden="true" />
              Close Project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}

/** Two columns on phones and tablets, four on wide screens; amounts use tabular figures. */
function ProjectFacts({ rows }: { rows: [string, string][] }) {
  return <FactList className="grid-cols-2 gap-x-4 tabular-nums sm:gap-x-6" rows={rows} />;
}
