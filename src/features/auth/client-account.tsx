"use client";

/**
 * Client Account (docs/04 §24): Profile, Security and Notifications. A Client
 * keeps the minimum account information (AUTH-005) and never builds a public
 * profile. With real accounts saves go to Server Actions (8e-2d); in
 * sample-data mode they are SIMULATED in this browser.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Panel } from "@/components/layout/page";
import { ControlledField } from "@/components/ui/controlled-field";
import { Input } from "@/components/ui/input";
import { type SaveOutcome, toastSaved } from "@/components/ui/toast";
import { SaveRow } from "@/features/creative-profile/profile-fields";
import { useRealData } from "@/features/data/data-mode";
import { CLIENT_EMAIL_EVENTS } from "@/features/notifications/email-events";
import { accountNameSchema } from "@/lib/schemas";
import { useMounted } from "@/lib/use-mounted";
import type { User } from "@/types";
import { useServerEmailPreferences } from "@/features/notifications/use-email-preferences";
import { saveAccountNameAction } from "./account-actions";
import {
  ChangePasswordPanel,
  ContactDetailsPanel,
  DeleteAccountPanel,
  EmailPreferencesPanel,
} from "./account-panels";
import { useAccount } from "./simulated-account";

const RETURN_TO = "/app/client/account";

export function ClientProfile({ user }: { user: User }) {
  const simulated = useAccount(user.id, user.fullName);
  const real = useRealData();
  const router = useRouter();
  const fullName = real ? user.fullName : simulated.fullName;
  const saveName = real
    ? (name: string) =>
        saveAccountNameAction({ fullName: name })
          .then((r): SaveOutcome => {
            if (!r.ok) return r.message;
            router.refresh();
            return true;
          })
          .catch(() => false)
    : simulated.saveName;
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

function NameForm({
  initial,
  onSave,
}: {
  initial: string;
  /** Resolves true when saved, or false or the reason when it wasn't. */
  onSave: (name: string) => SaveOutcome | Promise<SaveOutcome>;
}) {
  const form = useForm({
    resolver: zodResolver(accountNameSchema),
    defaultValues: { fullName: initial },
  });
  return (
    <form
      noValidate
      className="flex max-w-md flex-col gap-5"
      onSubmit={form.handleSubmit(async (v) => {
        const ok = await onSave(v.fullName);
        toastSaved(ok, "Name saved.");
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
  return (
    <div className="flex flex-col gap-6">
      <ChangePasswordPanel />
      <DeleteAccountPanel />
    </div>
  );
}

export function ClientNotificationSettings({
  user,
  emailPreferences,
}: {
  user: User;
  /** Saved switches; with real accounts these come from the server. */
  emailPreferences: Record<string, boolean>;
}) {
  const simulated = useAccount(user.id, user.fullName);
  const server = useServerEmailPreferences(emailPreferences);
  const { preferences, save } = useRealData()
    ? server
    : { preferences: simulated.emailPreferences, save: simulated.saveEmailPreference };
  return (
    <EmailPreferencesPanel
      email={user.email}
      events={CLIENT_EMAIL_EVENTS}
      preferences={preferences}
      onChange={save}
    />
  );
}
