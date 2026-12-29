"use client";

/**
 * Creative Onboarding (docs/06 §5, docs/05 §4, PROF-001–006, PAY-002).
 * Introduction → Public identity → Professional profile → Business
 * preferences → Payment setup (skippable) → First Service entry.
 * Progress saves after every step so it can be resumed (PROF-006). With
 * Supabase, finishing creates the Creative profile on the server in one step
 * (Phase 8e-2a); until then the answers stay on this device.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  CircleCheck,
  Landmark,
  Link2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button, ButtonLink } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { ControlledField } from "@/components/ui/controlled-field";
import { FormField, FormFieldset } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useRealData } from "@/features/data/data-mode";
import type { Availability, Currency } from "@/lib/domain";
import { createLocalStore } from "@/lib/local-store";
import {
  businessPreferencesSchema,
  creativeLinkSchema,
  creativeProfileSchema,
} from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { type UsernameCheck, checkUsername } from "./actions";
import { completeOnboardingAction } from "./profile-actions";
import {
  AvailabilityNoteField,
  AvailabilityRadio,
  CommitmentFields,
  CurrencySelect,
  DisciplineCheckboxes,
  IntroductionField,
  LinkTypeSelect,
  LocationField,
  PaymentMethodForm,
  ProfessionalTitleField,
} from "./profile-fields";

// ------------------------------------------------------------------ draft

type Draft = {
  identity?: { displayName: string; username: string; professionalTitle: string };
  profile?: {
    introduction: string;
    location: string;
    disciplines: string[];
    links: { type: string; url: string }[];
  };
  business?: {
    availability: Availability;
    availabilityNote: string;
    defaultCurrency: Currency;
    commitment: "NONE" | "PERCENT";
    commitmentPercent: string;
  };
  paymentMethods?: { type: string; label: string; instructions: string }[];
  paymentSkipped?: boolean;
  completedAt?: string;
};

const STEPS = [
  { id: "identity", label: "Public identity" },
  { id: "profile", label: "Professional profile" },
  { id: "business", label: "Business preferences" },
  { id: "payment", label: "Payment setup" },
] as const;
type StepId = "intro" | (typeof STEPS)[number]["id"] | "done";

// ------------------------------------------------------------------ shared

function StepHeader({
  index,
  title,
  description,
}: {
  index: number;
  title: string;
  description?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <p className="text-caption text-foreground-secondary">
          Step {index + 1} of {STEPS.length} ·{" "}
          <span className="font-semibold text-foreground">{STEPS[index].label}</span>
        </p>
        <span aria-hidden="true" className="flex gap-1">
          {STEPS.map((s, i) => (
            <span
              key={s.id}
              className={cn(
                "h-1 flex-1 rounded-full",
                i <= index ? "bg-primary" : "bg-border-strong",
              )}
            />
          ))}
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        <h1 tabIndex={-1} className="text-h2 text-foreground">
          {title}
        </h1>
        {description && <p className="text-body text-foreground-secondary">{description}</p>}
      </div>
    </div>
  );
}

function Actions({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  return (
    <div className="flex flex-col-reverse gap-3 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
      <Button type="button" variant="ghost" onClick={onBack}>
        <ArrowLeft aria-hidden="true" />
        Back
      </Button>
      <div className="flex flex-col-reverse gap-2 sm:flex-row">{children}</div>
    </div>
  );
}

// ------------------------------------------------------------------ flow

export function OnboardingFlow({ userId, fullName }: { userId: string; fullName: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const store = useMemo(() => createLocalStore<Draft>(`mg-onboarding:${userId}`), [userId]);
  const draft = store.useValue() ?? {};
  const step = (params.get("step") as StepId | null) ?? "intro";
  const index = STEPS.findIndex((s) => s.id === step);
  const headingRef = useRef<HTMLDivElement>(null);

  const go = (id: StepId) => {
    router.push(id === "intro" ? "/app/onboarding" : `/app/onboarding?step=${id}`, {
      scroll: false,
    });
    window.scrollTo({ top: 0 });
  };
  const save = (patch: Partial<Draft>) => store.write({ ...store.read(), ...patch });
  const real = useRealData();
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);
  const [usernameError, setUsernameError] = useState<string | null>(null);

  const finish = async (skipped: boolean) => {
    if (real) {
      const d = store.read() ?? {};
      setFinishing(true);
      setFinishError(null);
      const result = await completeOnboardingAction({
        identity: d.identity,
        profile: d.profile,
        business: d.business,
        paymentMethods: skipped ? [] : (d.paymentMethods ?? []),
      }).catch(() => ({
        ok: false as const,
        message: "Couldn't save. Check your connection and try again.",
      }));
      setFinishing(false);
      if (!result.ok) {
        if ("field" in result && result.field === "username") {
          setUsernameError(result.message);
          go("identity");
        } else {
          setFinishError(result.message);
        }
        return;
      }
    }
    // Keep only what the finished screen shows. The rest, payment details
    // included, has no reason to stay in this browser.
    store.write({
      identity: store.read()?.identity,
      paymentSkipped: skipped,
      completedAt: new Date().toISOString(),
    });
    go("done");
  };

  // Move focus to the new step's heading so screen readers announce it.
  useEffect(() => {
    headingRef.current?.querySelector<HTMLElement>("h1")?.focus();
  }, [step]);

  const content = (() => {
    switch (step) {
      case "identity":
        return (
          <IdentityStep
            draft={draft}
            fullName={fullName}
            onBack={() => go("intro")}
            initialError={usernameError}
            onDone={(v) => (setUsernameError(null), save({ identity: v }), go("profile"))}
          />
        );
      case "profile":
        return (
          <ProfileStep
            draft={draft}
            onBack={() => go("identity")}
            onDone={(v) => (save({ profile: v }), go("business"))}
          />
        );
      case "business":
        return (
          <BusinessStep
            draft={draft}
            onBack={() => go("profile")}
            onDone={(v) => (save({ business: v }), go("payment"))}
          />
        );
      case "payment":
        return (
          <PaymentStep
            draft={draft}
            onBack={() => go("business")}
            onChange={(methods) => save({ paymentMethods: methods })}
            finishing={finishing}
            error={finishError}
            onDone={(skipped) => void finish(skipped)}
          />
        );
      case "done":
        return <DoneStep draft={draft} simulated={!real} />;
      default:
        return (
          <IntroStep
            resuming={Boolean(draft.identity)}
            onStart={() => go(draft.identity ? nextIncomplete(draft) : "identity")}
          />
        );
    }
  })();

  return (
    <div ref={headingRef} className="[&_h1]:outline-none" data-step-index={index}>
      {content}
    </div>
  );
}

function nextIncomplete(d: Draft): StepId {
  if (d.completedAt) return "done";
  if (!d.identity) return "identity";
  if (!d.profile) return "profile";
  if (!d.business) return "business";
  if (!d.completedAt) return "payment";
  return "done";
}

// ------------------------------------------------------------------ intro

function IntroStep({ resuming, onStart }: { resuming: boolean; onStart: () => void }) {
  return (
    <div className="flex flex-col gap-6">
      <span
        aria-hidden="true"
        className="flex size-12 items-center justify-center rounded-full bg-primary-subtle text-primary-text"
      >
        <Sparkles className="size-6" />
      </span>
      <div className="flex flex-col gap-2">
        <h1 tabIndex={-1} className="text-h2 text-foreground">
          Set up your Creative profile
        </h1>
        <p className="text-body text-foreground-secondary">
          Give Clients one link to start working with you. It takes about five minutes, and you can
          stop and come back any time.
        </p>
      </div>
      <ol className="flex flex-col gap-3">
        {[
          ["Public identity", "Your name, title and link."],
          ["Professional profile", "A short introduction and where to see your work."],
          ["Business preferences", "Availability, currency and commitment."],
          ["Payment setup", "How Clients pay you directly. You can skip this for now."],
        ].map(([title, body], i) => (
          <li key={title} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-subtle text-caption font-semibold text-primary-text"
            >
              {i + 1}
            </span>
            <span className="flex flex-col">
              <span className="text-label text-foreground">{title}</span>
              <span className="text-body-sm text-foreground-secondary">{body}</span>
            </span>
          </li>
        ))}
      </ol>
      <Button size="lg" fullWidth onClick={onStart}>
        {resuming ? "Continue where you left off" : "Get started"}
        <ArrowRight aria-hidden="true" />
      </Button>
    </div>
  );
}

// ------------------------------------------------------------------ identity

const identitySchema = creativeProfileSchema.pick({
  displayName: true,
  username: true,
  professionalTitle: true,
});

function IdentityStep({
  draft,
  fullName,
  initialError,
  onBack,
  onDone,
}: {
  draft: Draft;
  fullName: string;
  /** Set when finishing found the username taken after all. */
  initialError?: string | null;
  onBack: () => void;
  onDone: (v: NonNullable<Draft["identity"]>) => void;
}) {
  const form = useForm({
    resolver: zodResolver(identitySchema),
    defaultValues: draft.identity ?? { displayName: fullName, username: "", professionalTitle: "" },
  });
  useEffect(() => {
    if (initialError) form.setError("username", { message: initialError }, { shouldFocus: true });
  }, [initialError, form]);
  const [check, setCheck] = useState<UsernameCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const username = useWatch({ control: form.control, name: "username" });

  // Debounced availability check via a Server Action (PROF-003).
  useEffect(() => {
    if (!username || username.trim().length < 3) return;
    const t = setTimeout(async () => {
      setChecking(true);
      const result = await checkUsername(username);
      setCheck(result);
      setChecking(false);
    }, 400);
    return () => clearTimeout(t);
  }, [username]);
  const current = check && check.username === username.trim().toLowerCase() ? check : null;

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={form.handleSubmit(async (values) => {
        const result = await checkUsername(values.username);
        setCheck(result);
        if (result.status !== "available") {
          form.setError("username", { message: result.message });
          return;
        }
        onDone(values);
      })}
    >
      <StepHeader
        index={0}
        title="Your public identity"
        description="This is what Clients see first on your link."
      />
      <ControlledField
        control={form.control}
        name="displayName"
        label="Display name"
        description="Your name or studio name."
        required
      >
        {(field) => <Input {...field} autoComplete="name" />}
      </ControlledField>
      <Controller
        control={form.control}
        name="username"
        render={({ field, fieldState }) => (
          <FormField
            label="Username"
            description="3 to 30 characters: letters, numbers and hyphens. This becomes your link."
            error={
              fieldState.error?.message ??
              (current && current.status !== "available" ? current.message : null)
            }
            required
          >
            <div className="flex items-stretch overflow-hidden rounded-md border border-border-control focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/20">
              <span
                aria-hidden="true"
                className="flex items-center bg-surface-subtle px-3 text-body-sm text-foreground-secondary"
              >
                modgeto.com/
              </span>
              <Input
                {...field}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className="rounded-none border-0 focus-visible:ring-0"
              />
            </div>
          </FormField>
        )}
      />
      <p aria-live="polite" className="-mt-4 flex min-h-5 items-center gap-1.5 text-body-sm">
        {checking ? (
          <>
            <Spinner className="text-foreground-muted" />{" "}
            <span className="text-foreground-secondary">Checking…</span>
          </>
        ) : current?.status === "available" ? (
          <>
            <CircleCheck aria-hidden="true" className="size-4 text-success-text" />
            <span className="text-success-text">modgeto.com/{current.username} is available</span>
          </>
        ) : null}
      </p>
      <ProfessionalTitleField control={form.control} name="professionalTitle" />
      <Actions onBack={onBack}>
        <Button type="submit" loading={form.formState.isSubmitting}>
          Continue
          <ArrowRight aria-hidden="true" />
        </Button>
      </Actions>
    </form>
  );
}

// ------------------------------------------------------------------ profile

const profileSchema = z.object({
  introduction: creativeProfileSchema.shape.introduction,
  location: z.string().max(80, { error: "Use 80 characters or fewer." }),
  disciplines: z.array(z.string()),
  links: z.array(creativeLinkSchema.pick({ type: true, url: true })).max(5),
});

function ProfileStep({
  draft,
  onBack,
  onDone,
}: {
  draft: Draft;
  onBack: () => void;
  onDone: (v: NonNullable<Draft["profile"]>) => void;
}) {
  const form = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: (draft.profile ?? {
      introduction: "",
      location: "",
      disciplines: [],
      links: [],
    }) as z.input<typeof profileSchema>,
  });
  const links = useFieldArray({ control: form.control, name: "links" });

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={form.handleSubmit((v) => onDone(v as NonNullable<Draft["profile"]>))}
    >
      <StepHeader
        index={1}
        title="Your professional profile"
        description="A short introduction and where Clients can see your work."
      />
      <IntroductionField control={form.control} name="introduction" />
      <LocationField control={form.control} name="location" />
      <Controller
        control={form.control}
        name="disciplines"
        render={({ field }) => (
          <DisciplineCheckboxes value={field.value} onChange={field.onChange} />
        )}
      />
      <FormFieldset legend="Portfolio and professional links" description="Up to five." optional>
        <div className="flex flex-col gap-3">
          {links.fields.map((item, i) => (
            <div
              key={item.id}
              className="flex flex-col gap-2 rounded-md border border-border p-3 sm:flex-row sm:items-start"
            >
              <ControlledField
                control={form.control}
                name={`links.${i}.type`}
                label={`Link ${i + 1} type`}
                className="sm:w-40"
                hideLabel
              >
                {(field) => <LinkTypeSelect value={field.value} onChange={field.onChange} />}
              </ControlledField>
              <ControlledField
                control={form.control}
                name={`links.${i}.url`}
                label={`Link ${i + 1} address`}
                hideLabel
                className="flex-1"
              >
                {(field) => <Input {...field} type="url" inputMode="url" placeholder="https://" />}
              </ControlledField>
              <IconButton
                label={`Remove link ${i + 1}`}
                icon={<Trash2 />}
                variant="ghost"
                onClick={() => links.remove(i)}
              />
            </div>
          ))}
          {links.fields.length < 5 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="self-start"
              onClick={() => links.append({ type: "PORTFOLIO", url: "" })}
            >
              <Plus aria-hidden="true" />
              Add a link
            </Button>
          )}
        </div>
      </FormFieldset>
      <Actions onBack={onBack}>
        <Button type="submit">
          Continue
          <ArrowRight aria-hidden="true" />
        </Button>
      </Actions>
    </form>
  );
}

// ------------------------------------------------------------------ business

function BusinessStep({
  draft,
  onBack,
  onDone,
}: {
  draft: Draft;
  onBack: () => void;
  onDone: (v: NonNullable<Draft["business"]>) => void;
}) {
  const form = useForm({
    resolver: zodResolver(businessPreferencesSchema),
    defaultValues: (draft.business ?? {
      availability: "AVAILABLE",
      availabilityNote: "",
      defaultCurrency: "NGN",
      commitment: "PERCENT",
      commitmentPercent: "50",
    }) as z.input<typeof businessPreferencesSchema>,
  });
  const availability = useWatch({ control: form.control, name: "availability" });

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={form.handleSubmit(() => onDone(form.getValues() as NonNullable<Draft["business"]>))}
    >
      <StepHeader
        index={2}
        title="Business preferences"
        description="Defaults for every Service. You can change them per Service later."
      />
      <Controller
        control={form.control}
        name="availability"
        render={({ field }) => <AvailabilityRadio value={field.value} onChange={field.onChange} />}
      />
      {availability === "LIMITED" && (
        <AvailabilityNoteField control={form.control} name="availabilityNote" />
      )}
      <Controller
        control={form.control}
        name="defaultCurrency"
        render={({ field }) => <CurrencySelect value={field.value} onChange={field.onChange} />}
      />
      <CommitmentFields control={form.control} legend="Commitment before a Project starts" />
      <Actions onBack={onBack}>
        <Button type="submit">
          Continue
          <ArrowRight aria-hidden="true" />
        </Button>
      </Actions>
    </form>
  );
}

// ------------------------------------------------------------------ payment

function PaymentStep({
  draft,
  onBack,
  onChange,
  onDone,
  finishing = false,
  error = null,
}: {
  draft: Draft;
  onBack: () => void;
  onChange: (methods: NonNullable<Draft["paymentMethods"]>) => void;
  onDone: (skipped: boolean) => void;
  finishing?: boolean;
  error?: string | null;
}) {
  const methods = draft.paymentMethods ?? [];
  const [adding, setAdding] = useState(methods.length === 0);

  return (
    <div className="flex flex-col gap-6">
      <StepHeader
        index={3}
        title="How Clients pay you"
        description="Clients pay you directly. These details are only shown to a Client when their Request reaches the payment stage. Modgeto does not collect Client Project payments."
      />

      {methods.length > 0 && (
        <ul className="flex flex-col gap-2">
          {methods.map((m, i) => (
            <li
              key={`${m.label}-${i}`}
              className="flex items-start gap-3 rounded-md border border-border p-4"
            >
              <Landmark
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-foreground-muted"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="text-label text-foreground">{m.label}</p>
                <p className="text-body-sm whitespace-pre-line text-foreground-secondary">
                  {m.instructions}
                </p>
              </div>
              <IconButton
                size="sm"
                label={`Remove ${m.label}`}
                icon={<Trash2 />}
                onClick={() => onChange(methods.filter((_, j) => j !== i))}
              />
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <PaymentMethodForm
          title="Add a payment method"
          onSave={(v) => {
            onChange([...methods, v]);
            setAdding(false);
          }}
          onCancel={methods.length > 0 ? () => setAdding(false) : undefined}
        />
      ) : (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="self-start"
          onClick={() => setAdding(true)}
        >
          <Plus aria-hidden="true" />
          Add another method
        </Button>
      )}

      {error && (
        <Callout tone="danger" role="alert">
          {error}
        </Callout>
      )}

      <Actions onBack={onBack}>
        {methods.length === 0 && (
          <Button type="button" variant="ghost" loading={finishing} onClick={() => onDone(true)}>
            Skip for now
          </Button>
        )}
        <Button
          type="button"
          disabled={methods.length === 0}
          loading={finishing && methods.length > 0}
          onClick={() => onDone(false)}
        >
          Finish setup
          <ArrowRight aria-hidden="true" />
        </Button>
      </Actions>
      {methods.length === 0 && (
        <p className="-mt-3 text-body-sm text-foreground-secondary">
          You can skip this now. You&apos;ll need a payment method before a Service that asks for a
          commitment can reach the payment stage.
        </p>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ done

function DoneStep({ draft, simulated }: { draft: Draft; simulated: boolean }) {
  const username = draft.identity?.username ?? "your-name";
  return (
    <div className="flex flex-col gap-6">
      <span
        aria-hidden="true"
        className="flex size-14 items-center justify-center rounded-full bg-success-subtle text-success-text"
      >
        <CircleCheck className="size-7" />
      </span>
      <div className="flex flex-col gap-2">
        <h1 tabIndex={-1} className="text-h2 text-foreground">
          Your profile is ready
        </h1>
        <p className="text-body text-foreground-secondary">
          Next, create your first Service. Your first Published Service is free.
        </p>
      </div>
      <div className="flex items-center gap-2 rounded-full border border-border bg-background px-4 py-3">
        <Link2 aria-hidden="true" className="size-4 shrink-0 text-primary-text" />
        <span className="truncate text-body-sm text-foreground-secondary">
          modgeto.com/<span className="font-semibold text-foreground">{username}</span>
        </span>
      </div>
      {draft.paymentSkipped && (
        <p className="rounded-md bg-surface-subtle px-4 py-3 text-body-sm text-foreground-secondary">
          You skipped payment setup. Add a payment method in Settings before you ask Clients for a
          commitment.
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <ButtonLink href="/app/creative/services/new" size="lg">
          Create your first Service
        </ButtonLink>
        <ButtonLink href="/app/creative" variant="secondary" size="lg">
          Go to your Dashboard
        </ButtonLink>
      </div>
      {simulated && (
        <div className="flex flex-col gap-1 rounded-md border border-dashed border-border-strong px-4 py-3 text-caption text-foreground-secondary">
          <p className="font-semibold tracking-wide uppercase">Simulated: sample-data mode</p>
          <p>
            Your answers are saved on this device only. With Supabase, finishing creates the
            Creative profile on the server.
          </p>
        </div>
      )}
    </div>
  );
}
