"use client";

/** Pieces shared by Admin screens: audit lists, fact rows and the reason dialog. */
import { zodResolver } from "@hookform/resolvers/zod";
import NextLink from "next/link";
import type { ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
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
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import type { AuditEvent } from "@/types";
import { auditActionLabel } from "./model";

/** Inline link to another Admin record. */
export const linkClass =
  "rounded-sm text-label text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
      {rows.map(([k, v]) => (
        <div key={k} className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-caption text-foreground-muted">{k}</dt>
          <dd className="text-body-sm font-medium wrap-break-word text-foreground">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const ROLE_WORDS: Record<AuditEvent["actorRole"], string> = {
  ADMIN: "Admin",
  CREATIVE: "Creative",
  CLIENT: "Client",
  SYSTEM: "System",
};

export function actorName(e: AuditEvent, names: Record<string, string>): string {
  if (!e.actorUserId) return ROLE_WORDS[e.actorRole];
  return `${names[e.actorUserId] ?? "Unknown user"} (${ROLE_WORDS[e.actorRole]})`;
}

/** A compact audit timeline. Each entry links to its event detail. */
export function AuditList({
  events,
  names,
  empty = "Nothing recorded yet.",
}: {
  events: AuditEvent[];
  names: Record<string, string>;
  empty?: string;
}) {
  if (events.length === 0) return <p className="text-body-sm text-foreground-secondary">{empty}</p>;
  return (
    <ol className="flex flex-col divide-y divide-border">
      {events.map((e) => (
        <li key={e.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <NextLink
              href={`/admin/audit/${e.id}`}
              className="rounded-sm text-label text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {auditActionLabel(e.action)}
            </NextLink>
            <time dateTime={e.occurredAt} className="text-caption text-foreground-secondary">
              {formatDateTime(e.occurredAt)}
            </time>
          </div>
          <p className="text-body-sm text-foreground-secondary">
            By {actorName(e, names)}
            {e.reason ? ` · Reason: ${e.reason}` : ""}
          </p>
        </li>
      ))}
    </ol>
  );
}

const reasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, { error: "Enter a reason. It's saved in the audit log." })
    .max(500, { error: "Keep the reason under 500 characters." }),
});

/** Consequential Admin actions need a reason and explicit confirmation (docs/06 §78). */
export function ReasonDialog({
  open,
  title,
  description,
  confirm,
  destructive,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirm: string;
  destructive: boolean;
  onClose: () => void;
  /** Return true when the action succeeded, so the form clears. */
  onConfirm: (reason: string) => boolean;
}) {
  const form = useForm({ resolver: zodResolver(reasonSchema), defaultValues: { reason: "" } });
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          form.reset();
          onClose();
        }
      }}
    >
      <DialogContent size="sm">
        <form
          noValidate
          onSubmit={form.handleSubmit((v) => {
            if (onConfirm(v.reason)) form.reset();
          })}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Controller
              control={form.control}
              name="reason"
              render={({ field, fieldState }) => (
                <FormField
                  label="Reason"
                  required
                  description="Recorded in the audit log with your name."
                  error={fieldState.error?.message}
                >
                  <Textarea {...field} rows={3} maxLength={500} />
                </FormField>
              )}
            />
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary">Cancel</Button>} />
            <Button type="submit" variant={destructive ? "destructive" : "primary"}>
              {confirm}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
