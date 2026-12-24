"use client";

/**
 * Account panels both workspaces share (docs/04 §16, §24): contact details
 * with verification status (AUTH-003/004), change password (AUTH-007) and
 * per-event email switches (D-043), and delete account (AUTH-008, D-069).
 * With Supabase, changing the password is real (Phase 8e-2a), and so are email
 * switches (8e-2d) and account deletion (14c); in sample-data mode they are
 * SIMULATED.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, CircleCheck, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Panel } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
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
import { Skeleton } from "@/components/ui/skeleton";
import { ControlledField } from "@/components/ui/controlled-field";
import { PasswordInput } from "@/components/ui/password-input";
import { Switch } from "@/components/ui/switch";
import { TextLink } from "@/components/ui/text-link";
import { SAVE_FAILED, toast } from "@/components/ui/toast";
import type { EmailEvent } from "@/features/notifications/email-events";
import { changePasswordAction } from "@/features/creative-profile/profile-actions";
import { type OpenWorkItem, deleteAccountAction, openWorkAction } from "./account-deletion-actions";
import { useRealData } from "@/features/data/data-mode";
import { clearLocalDrafts } from "@/features/requests/draft-store";
import { resetPasswordSchema } from "@/lib/schemas";
import { useMounted } from "@/lib/use-mounted";
import type { User } from "@/types";

function Verified({ at }: { at: string | null }) {
  return at ? (
    <Badge tone="success">
      <CircleCheck aria-hidden="true" />
      Verified
    </Badge>
  ) : (
    <Badge tone="warning">
      <CircleAlert aria-hidden="true" />
      Not verified
    </Badge>
  );
}

/** Email and phone with their verification state. `returnTo` brings the user back here. */
export function ContactDetailsPanel({
  user,
  returnTo,
  description,
  headingLevel,
}: {
  user: User;
  returnTo: string;
  description: string;
  headingLevel?: "h2" | "h3";
}) {
  const rows = [
    {
      label: "Email",
      value: user.email,
      verifiedAt: user.emailVerifiedAt,
      verify: "/auth/verify-email",
    },
    {
      label: "Phone",
      value: user.phone ?? "Not added",
      verifiedAt: user.phoneVerifiedAt,
      verify: "/auth/verify-phone",
    },
  ];
  return (
    <Panel
      title="Sign-in and contact details"
      description={description}
      headingLevel={headingLevel}
    >
      <dl className="flex flex-col divide-y divide-border">
        {rows.map((r) => (
          <div key={r.label} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
            <dt className="w-24 text-label text-foreground-secondary">{r.label}</dt>
            <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
              <span className="text-body break-all text-foreground">{r.value}</span>
              <Verified at={r.verifiedAt} />
              {!r.verifiedAt && (
                <TextLink href={`${r.verify}?next=${returnTo}`}>Verify now</TextLink>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

const changePasswordSchema = z
  .object({ current: z.string().min(1, { error: "Enter your current password." }) })
  .and(resetPasswordSchema);

export function ChangePasswordPanel({ headingLevel }: { headingLevel?: "h2" | "h3" }) {
  const form = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { current: "", password: "", confirm: "" },
  });
  const real = useRealData();
  const done = () => {
    form.reset();
    toast.success("Password changed", {
      description: "Other devices will be asked to sign in again.",
    });
  };
  return (
    <Panel
      title="Change password"
      description="Use at least 8 characters."
      headingLevel={headingLevel}
    >
      <form
        noValidate
        className="flex max-w-md flex-col gap-5"
        onSubmit={form.handleSubmit(async (values) => {
          if (!real) return done();
          const result = await changePasswordAction(values).catch(() => ({
            ok: false as const,
            message: SAVE_FAILED,
          }));
          if (result.ok) return done();
          if ("field" in result) {
            form.setError(result.field, { message: result.message }, { shouldFocus: true });
          } else {
            toast.error(result.message);
          }
        })}
      >
        <ControlledField control={form.control} name="current" label="Current password" required>
          {(field) => <PasswordInput {...field} autoComplete="current-password" />}
        </ControlledField>
        <ControlledField control={form.control} name="password" label="New password" required>
          {(field) => <PasswordInput {...field} autoComplete="new-password" />}
        </ControlledField>
        <ControlledField
          control={form.control}
          name="confirm"
          label="Confirm new password"
          required
        >
          {(field) => <PasswordInput {...field} autoComplete="new-password" />}
        </ControlledField>
        <Button type="submit" className="self-start" loading={form.formState.isSubmitting}>
          Change password
        </Button>
      </form>
    </Panel>
  );
}

/**
 * In-app notifications are always on, so nothing is missed. Email can be
 * turned off per event (D-043). Changes save straight away.
 */
export function EmailPreferencesPanel({
  email,
  events,
  preferences,
  onChange,
  headingLevel,
}: {
  email: string;
  events: readonly EmailEvent[];
  preferences: Record<string, boolean>;
  /** Resolves false if the save failed. */
  onChange: (eventId: string, on: boolean) => boolean | Promise<boolean>;
  headingLevel?: "h2" | "h3";
}) {
  const mounted = useMounted();
  const [status, setStatus] = useState("");
  return (
    <Panel
      title="Email notifications"
      description={`Choose what we also send to ${email}. Everything always appears in your notifications here.`}
      headingLevel={headingLevel}
    >
      <ul className="flex flex-col divide-y divide-border">
        {events.map((e) => {
          const on = preferences[e.id] ?? true;
          return (
            <li key={e.id} className="flex items-center gap-4 py-3">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-body-sm text-foreground">{e.label}</span>
                <span className="text-caption text-foreground-secondary">
                  In-app always · Email {on ? "on" : "off"}
                </span>
              </div>
              <Switch
                aria-label={`Email when ${e.label.charAt(0).toLowerCase()}${e.label.slice(1)}`}
                checked={on}
                disabled={!mounted}
                onCheckedChange={async (next) => {
                  const ok = await onChange(e.id, next);
                  if (!ok) toast.error(SAVE_FAILED);
                  setStatus(ok ? `Email ${next ? "on" : "off"}: ${e.label}.` : "");
                }}
              />
            </li>
          );
        })}
      </ul>
      <p role="status" className="sr-only">
        {status}
      </p>
      <p className="text-body-sm text-foreground-secondary">
        Your phone is only used for sign-in codes. We never send routine updates by SMS.
      </p>
    </Panel>
  );
}

// ------------------------------------------------------------- delete account

const deleteSchema = z.object({ password: z.string().min(1, { error: "Enter your password." }) });

type WorkState =
  { status: "loading" } | { status: "error" } | { status: "ready"; items: OpenWorkItem[] };

/**
 * Delete account (AUTH-008, D-069): refused while Requests are open or
 * Projects are Active, listing them; otherwise confirmed with the password.
 * The account is locked at once and anonymised 30 days later.
 */
export function DeleteAccountPanel({ headingLevel }: { headingLevel?: "h2" | "h3" }) {
  const real = useRealData();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [work, setWork] = useState<WorkState>({ status: "loading" });
  const form = useForm({ resolver: zodResolver(deleteSchema), defaultValues: { password: "" } });

  const loadWork = () => {
    if (!real) return setWork({ status: "ready", items: [] });
    setWork({ status: "loading" });
    void openWorkAction()
      .catch(() => ({ ok: false as const }))
      .then((r) => setWork(r.ok ? { status: "ready", items: r.items } : { status: "error" }));
  };

  const items = work.status === "ready" ? work.items : [];
  const blocked = work.status === "ready" && items.length > 0;

  return (
    <Panel
      title="Delete account"
      description="Remove your account and personal details from Modgeto."
      headingLevel={headingLevel}
    >
      <div className="flex max-w-xl flex-col gap-4 text-body-sm text-foreground-secondary">
        <ul className="flex list-disc flex-col gap-1.5 pl-5">
          <li>You&apos;re signed out at once and can&apos;t sign in again.</li>
          <li>
            If you&apos;re a Creative, your public profile and Services go offline and any paid
            capacity ends without a refund.
          </li>
          <li>
            After 30 days your name, email, phone, photo, links and payment methods are removed.
          </li>
          <li>
            Requests and Projects you shared stay with the other person, without your details.
          </li>
        </ul>
        <p>You can delete your account once your Requests are closed and Projects completed.</p>
        <Button
          variant="destructive-outline"
          className="self-start"
          onClick={() => {
            form.reset();
            loadWork();
            setOpen(true);
          }}
        >
          <Trash2 aria-hidden="true" />
          Delete account
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          {work.status === "loading" ? (
            <>
              <DialogHeader>
                <DialogTitle>Delete your account?</DialogTitle>
                <DialogDescription>Checking for open Requests and Projects.</DialogDescription>
              </DialogHeader>
              <DialogBody>
                <div role="status" aria-label="Checking" className="flex flex-col gap-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              </DialogBody>
            </>
          ) : work.status === "error" ? (
            <>
              <DialogHeader>
                <DialogTitle>Couldn&apos;t check your account</DialogTitle>
                <DialogDescription>Check your connection and try again.</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose render={<Button variant="secondary">Close</Button>} />
                <Button onClick={loadWork}>Try again</Button>
              </DialogFooter>
            </>
          ) : blocked ? (
            <>
              <DialogHeader>
                <DialogTitle>Finish your open work first</DialogTitle>
                <DialogDescription>
                  Close or complete these, then delete your account.
                </DialogDescription>
              </DialogHeader>
              <DialogBody>
                <ul className="flex flex-col gap-2">
                  {items.map((item) => (
                    <li key={item.href}>
                      <TextLink href={item.href}>{item.label}</TextLink>
                    </li>
                  ))}
                </ul>
              </DialogBody>
              <DialogFooter>
                <DialogClose render={<Button variant="secondary">Close</Button>} />
              </DialogFooter>
            </>
          ) : (
            <form
              noValidate
              className="contents"
              onSubmit={form.handleSubmit(async ({ password }) => {
                if (!real) {
                  setOpen(false);
                  toast.info("Sample data: nothing was deleted.");
                  return;
                }
                const result = await deleteAccountAction({ password }).catch(() => ({
                  ok: false as const,
                  message: "Couldn't delete your account. Check your connection and try again.",
                }));
                if (result.ok) {
                  // Signed out: drafts leave this browser, as on sign-out (D-054).
                  clearLocalDrafts();
                  router.replace("/auth/account-deleted");
                  router.refresh();
                  return;
                }
                if ("work" in result && result.work) {
                  setWork({ status: "ready", items: result.work });
                } else if ("field" in result && result.field) {
                  form.setError("password", { message: result.message }, { shouldFocus: true });
                } else {
                  toast.error(result.message);
                }
              })}
            >
              <DialogHeader>
                <DialogTitle>Delete your account?</DialogTitle>
                <DialogDescription>
                  You&apos;ll be signed out now. This can&apos;t be undone from your side; contact
                  Modgeto support within 30 days if it was a mistake.
                </DialogDescription>
              </DialogHeader>
              <DialogBody className="flex flex-col gap-4">
                <Callout tone="danger">
                  Any paid capacity ends now without a refund, and a saved card is removed.
                </Callout>
                <ControlledField control={form.control} name="password" label="Password" required>
                  {(field) => <PasswordInput {...field} autoComplete="current-password" />}
                </ControlledField>
              </DialogBody>
              <DialogFooter>
                <DialogClose render={<Button variant="secondary">Keep account</Button>} />
                <Button type="submit" variant="destructive" loading={form.formState.isSubmitting}>
                  Delete account
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
