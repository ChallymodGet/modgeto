"use client";

/**
 * Pieces both sides of a Request share: payment figures, the history
 * timeline, the summary side panel, the reason dialog and the command runner.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useRef } from "react";
import { Controller, useForm } from "react-hook-form";
import { CommitmentProgress } from "@/components/payment/payment";
import { RequestStatus } from "@/components/request/request-status";
import { RequestPrice } from "@/components/request/request-summaries";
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
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { SAVE_FAILED, toast } from "@/components/ui/toast";
import { notificationsForEvents } from "@/features/notifications/model";
import { addNotifications } from "@/features/notifications/simulated-notifications";
import { type Participant, type Result, isClosed } from "@/lib/domain";
import { formatDateTime, formatAmount } from "@/lib/format";
import { newId } from "@/lib/id";
import { closureReasonSchema } from "@/lib/schemas";
import type { RequestDetail } from "@/types";
import { type HistoryEntry, requestView } from "./model";
import type { CommandActionResult } from "./command-actions";
import type { CommandContext, CommandResult } from "./request-actions";
import { saveResult } from "./simulated-requests";

/** Project total, commitment, confirmed and still due, all from records (PAY-005). */
export function PaymentFacts({ detail }: { detail: RequestDetail }) {
  const r = detail.request;
  const currency = r.snapshot.service.currency;
  const fmt = (minor: bigint) => (
    <span className="tabular-nums">{formatAmount(minor, currency)}</span>
  );
  const due =
    r.requiredCommitmentMinor && r.requiredCommitmentMinor > r.confirmedMinor
      ? r.requiredCommitmentMinor - r.confirmedMinor
      : 0n;
  return (
    <FactList
      className="grid-cols-2 gap-4 sm:grid-cols-4"
      rows={[
        [
          "Project total",
          detail.agreement ? fmt(detail.agreement.agreedPriceMinor) : "Not agreed yet",
        ],
        ["Commitment", r.requiredCommitmentMinor ? fmt(r.requiredCommitmentMinor) : "None"],
        ["Confirmed", fmt(r.confirmedMinor)],
        ["Still due", fmt(due)],
      ]}
    />
  );
}

export function HistoryList({ entries }: { entries: HistoryEntry[] }) {
  return (
    <ol className="flex flex-col gap-3 border-l border-border pl-4">
      {entries.map((h, i) => (
        <li key={`${h.at}-${i}`} className="relative flex flex-col gap-0.5">
          <span
            aria-hidden="true"
            className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-border-strong"
          />
          <span className="text-body-sm text-foreground">{h.text}</span>
          <time dateTime={h.at} className="text-caption text-foreground-secondary">
            {formatDateTime(h.at)}
          </time>
        </li>
      ))}
    </ol>
  );
}

/**
 * The Request side panel: status, price, commitment progress, the link to
 * the Project once started, and the actions the viewer can take now.
 */
export function RequestSidePanel({
  detail,
  actor,
  counterpart,
  primary,
  secondary,
  hasActions,
}: {
  detail: RequestDetail;
  actor: Participant;
  counterpart: string;
  /** The one main action for this state. */
  primary: ReactNode;
  secondary: ReactNode;
  /** True when the domain allows any action right now. */
  hasActions: boolean;
}) {
  const r = detail.request;
  const closed = isClosed(r.status);
  return (
    <>
      <RequestStatus
        view={requestView(detail)}
        actor={actor}
        counterpart={counterpart}
        variant="banner"
      />
      <RequestPrice
        price={r.snapshot.price}
        agreedMinor={detail.agreement?.agreedPriceMinor ?? null}
      />
      {r.requiredCommitmentMinor !== null && r.requiredCommitmentMinor > 0n && !closed && (
        <CommitmentProgress
          requiredMinor={r.requiredCommitmentMinor}
          confirmedMinor={r.confirmedMinor}
          currency={r.snapshot.service.currency}
        />
      )}
      {r.projectId && (
        <ButtonLink href={`/app/${actor.toLowerCase()}/projects/${r.projectId}`}>
          View Project
          <ArrowRight aria-hidden="true" />
        </ButtonLink>
      )}
      {!closed && (primary || hasActions) && (
        <div className="flex flex-col gap-2 [&>*]:w-full">
          {primary}
          {secondary}
        </div>
      )}
    </>
  );
}

/** Confirms a closing or declining step with an optional note for the other person. */
export function ReasonDialog({
  open,
  title,
  description,
  label,
  confirm,
  cancel,
  destructive,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: ReactNode;
  label: string;
  confirm: string;
  cancel: string;
  destructive: boolean;
  onClose: () => void;
  onConfirm: (reason: string | null) => void;
}) {
  const form = useForm({
    resolver: zodResolver(closureReasonSchema),
    defaultValues: { reason: "" },
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        <form noValidate onSubmit={form.handleSubmit((v) => onConfirm(v.reason))}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Controller
              control={form.control}
              name="reason"
              render={({ field, fieldState }) => (
                <FormField label={label} optional error={fieldState.error?.message}>
                  <Textarea {...field} value={field.value ?? ""} rows={3} maxLength={500} />
                </FormField>
              )}
            />
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary">{cancel}</Button>} />
            <Button type="submit" variant={destructive ? "destructive" : "primary"}>
              {confirm}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Runs a Request command for the viewer and saves it. With real accounts the
 * Server Action checks and saves it, then the page reloads the Request
 * (8e-2c-2); in sample-data mode it is saved in this browser and the other
 * person is told (NOT-002). Resolves false and explains if the command was
 * refused or not saved. A notification failure never undoes the action.
 */
export function useRequestCommand<C>({
  detail,
  actor,
  names,
  apply,
  server,
  onDone,
}: {
  detail: RequestDetail;
  actor: Participant;
  names: { creative: string; client: string };
  apply: (detail: RequestDetail, command: C, ctx: CommandContext) => Result<CommandResult>;
  /** The Server Action that saves it with real accounts; left out in sample-data mode. */
  server?: (requestId: string, command: C) => Promise<CommandActionResult>;
  /** Runs after a successful save, e.g. to leave the page once a Project starts. */
  onDone?: (outcome: { projectStarted: boolean }) => void;
}) {
  const r = detail.request;
  const router = useRouter();
  const inFlight = useRef(false);
  return async (command: C, message: string): Promise<boolean> => {
    // A quick check first, so a refused command explains itself straight away.
    const result = apply(detail, command, {
      now: new Date().toISOString(),
      userId: actor === "CLIENT" ? r.clientId : r.creativeId,
      newId,
    });
    if (!result.ok) {
      toast.error(result.error.message);
      return false;
    }
    if (server) {
      if (inFlight.current) return false;
      inFlight.current = true;
      const saved = await server(r.id, command).catch((): CommandActionResult => ({
        ok: false,
        message: SAVE_FAILED,
      }));
      inFlight.current = false;
      if (!saved.ok) {
        toast.error(saved.message);
        return false;
      }
      toast.success(message);
      onDone?.({ projectStarted: Boolean(saved.projectId) });
      router.refresh();
      return true;
    }
    if (!saveResult(result.value)) {
      toast.error(SAVE_FAILED);
      return false;
    }
    addNotifications(
      notificationsForEvents({
        events: result.value.events,
        detail: result.value.detail,
        actor,
        names,
        now: new Date().toISOString(),
        newId: () => newId("ntf"),
      }),
    );
    toast.success(message);
    onDone?.({ projectStarted: Boolean(result.value.project) });
    return true;
  };
}
