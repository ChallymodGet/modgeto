"use client";

/**
 * Account panels both workspaces share (docs/04 §16, §24): contact details
 * with verification status (AUTH-003/004), change password (AUTH-007) and
 * per-event email switches (D-043). Saves are SIMULATED until Phase 9.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, CircleCheck } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Panel } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { PasswordInput } from "@/components/ui/password-input";
import { Switch } from "@/components/ui/switch";
import { TextLink } from "@/components/ui/text-link";
import { toast } from "@/components/ui/toast";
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
  return (
    <Panel
      title="Change password"
      description="Use at least 8 characters."
      headingLevel={headingLevel}
    >
      <form
        noValidate
        className="flex max-w-md flex-col gap-5"
        onSubmit={form.handleSubmit(() => {
          form.reset();
          toast.success("Password changed", {
            description: "Other devices will be asked to sign in again.",
          });
        })}
      >
        <Controller
          control={form.control}
          name="current"
          render={({ field, fieldState }) => (
            <FormField label="Current password" required error={fieldState.error?.message}>
              <PasswordInput {...field} autoComplete="current-password" />
            </FormField>
          )}
        />
        <Controller
          control={form.control}
          name="password"
          render={({ field, fieldState }) => (
            <FormField label="New password" required error={fieldState.error?.message}>
              <PasswordInput {...field} autoComplete="new-password" />
            </FormField>
          )}
        />
        <Controller
          control={form.control}
          name="confirm"
          render={({ field, fieldState }) => (
            <FormField label="Confirm new password" required error={fieldState.error?.message}>
              <PasswordInput {...field} autoComplete="new-password" />
            </FormField>
          )}
        />
        <Button type="submit" className="self-start">
          Change password
        </Button>
      </form>
    </Panel>
  );
}

export type EmailEvent = { id: string; label: string };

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
  events: EmailEvent[];
  preferences: Record<string, boolean>;
  /** Returns false if the save failed. */
  onChange: (eventId: string, on: boolean) => boolean;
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
                onCheckedChange={(next) => {
                  const ok = onChange(e.id, next);
                  if (!ok) toast.error("Couldn't save. Check your connection and try again.");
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
