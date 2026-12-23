"use client";

/** Pieces shared by Admin screens: record links, audit lists and the reason dialog. */
import { zodResolver } from "@hookform/resolvers/zod";
import NextLink from "next/link";
import type { ComponentProps } from "react";
import { useForm } from "react-hook-form";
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
import { ControlledField } from "@/components/ui/controlled-field";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AuditEvent } from "@/types";
import { auditActionLabel } from "./model";

/**
 * Inline link to another Admin record. Defaults to label text; pass
 * `className` for a list title or a caption-sized link.
 */
export function AdminLink({
  className = "text-label text-foreground",
  ...props
}: ComponentProps<typeof NextLink>) {
  return (
    <NextLink
      className={cn(
        "rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        className,
      )}
      {...props}
    />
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
            <AdminLink href={`/admin/audit/${e.id}`}>{auditActionLabel(e.action)}</AdminLink>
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
  /** Resolve true when the action succeeded, so the form clears. */
  onConfirm: (reason: string) => boolean | Promise<boolean>;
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
          onSubmit={form.handleSubmit(async (v) => {
            if (await onConfirm(v.reason)) form.reset();
          })}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <ControlledField
              control={form.control}
              name="reason"
              label="Reason"
              required
              description="Recorded in the audit log with your name."
            >
              {(field) => <Textarea {...field} rows={3} maxLength={500} />}
            </ControlledField>
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary">Cancel</Button>} />
            <Button
              type="submit"
              variant={destructive ? "destructive" : "primary"}
              disabled={form.formState.isSubmitting}
            >
              {confirm}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
