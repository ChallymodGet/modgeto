"use client";

/**
 * Client Account (docs/04 §24): Profile, Security and Notifications. A Client
 * keeps the minimum account information (AUTH-005) and never builds a public
 * profile. Saves are SIMULATED in this browser until Phase 9.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Panel } from "@/components/layout/page";
import { ControlledField } from "@/components/ui/controlled-field";
import { Input } from "@/components/ui/input";
import { toastSaved } from "@/components/ui/toast";
import { SaveRow } from "@/features/creative-profile/profile-fields";
import { accountNameSchema } from "@/lib/schemas";
import { useMounted } from "@/lib/use-mounted";
import type { User } from "@/types";
import {
  ChangePasswordPanel,
  ContactDetailsPanel,
  type EmailEvent,
  EmailPreferencesPanel,
} from "./account-panels";
import { useAccount } from "./simulated-account";

const RETURN_TO = "/app/client/account";

export function ClientProfile({ user }: { user: User }) {
  const { fullName, saveName } = useAccount(user.id, user.fullName);
  const mounted = useMounted();
  return (
    <div className="flex flex-col gap-6">
      <Panel title="Your name" description="Creatives see this name on your Requests and Projects.">
        {/* Wait for the browser so the form starts from the saved name. */}
        {mounted ? (
          <NameForm key={fullName} initial={fullName} onSave={saveName} />
        ) : (
          <div className="h-32" aria-hidden="true" />
        )}
      </Panel>
      <ContactDetailsPanel
        user={user}
        returnTo={RETURN_TO}
        description="Private. Creatives never see your email or phone."
      />
    </div>
  );
}

function NameForm({ initial, onSave }: { initial: string; onSave: (name: string) => boolean }) {
  const form = useForm({
    resolver: zodResolver(accountNameSchema),
    defaultValues: { fullName: initial },
  });
  return (
    <form
      noValidate
      className="flex max-w-md flex-col gap-5"
      onSubmit={form.handleSubmit((v) => {
        toastSaved(onSave(v.fullName), "Name saved.");
      })}
    >
      <ControlledField control={form.control} name="fullName" label="Full name" required>
        {(field) => <Input {...field} autoComplete="name" maxLength={100} />}
      </ControlledField>
      <SaveRow dirty={form.formState.isDirty}>Save name</SaveRow>
    </form>
  );
}

export function ClientSecurity() {
  return <ChangePasswordPanel />;
}

/** What reaches a Client by email as well as in-app, from PRD NOT-002. */
const CLIENT_EVENTS: EmailEvent[] = [
  { id: "PROPOSAL_RECEIVED", label: "A Creative sends a quote or suggests changes" },
  { id: "REQUEST_ACCEPTED", label: "A Creative accepts your Request" },
  { id: "REQUEST_DECLINED", label: "A Creative declines your Request" },
  { id: "PAYMENT_CONFIRMED", label: "A Creative confirms a payment you made" },
  { id: "READY_TO_START", label: "A Request is Ready to Start" },
  { id: "PROJECT_STARTED", label: "A Creative starts your Project" },
  { id: "PROJECT_COMPLETED", label: "A Creative closes your Project" },
];

export function ClientNotificationSettings({ user }: { user: User }) {
  const { emailPreferences, saveEmailPreference } = useAccount(user.id, user.fullName);
  return (
    <EmailPreferencesPanel
      email={user.email}
      events={CLIENT_EVENTS}
      preferences={emailPreferences}
      onChange={saveEmailPreference}
    />
  );
}
