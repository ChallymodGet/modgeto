"use client";

/**
 * Creative profile saves: public information, availability, links, business
 * preferences and payment methods.
 *
 * With Supabase (Phase 8e-2a, D-055) each save goes to a Server Action and the
 * page's data is read again from the server. In sample-data mode the changes
 * are SIMULATED in this browser, and the Service Builder reads them too, so a
 * payment method added in Settings is offered there straight away. With
 * real accounts, email switches are saved by their own screens (8e-2d).
 */
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import type { SaveOutcome } from "@/components/ui/toast";
import { useRealData } from "@/features/data/data-mode";
import { createKeyedLocalStore } from "@/lib/local-store";
import type { CreativeProfile, PaymentMethod } from "@/types";
import { setFreeServiceAction } from "@/features/auth/account-actions";
import {
  saveCreativeProfileAction,
  savePaymentMethodsAction,
  setProfileImageAction,
} from "./profile-actions";

type EditableProfile = Pick<
  CreativeProfile,
  | "displayName"
  | "professionalTitle"
  | "introduction"
  | "about"
  | "location"
  | "avatar"
  | "disciplines"
  | "availability"
  | "availabilityNote"
  | "defaultCurrency"
  | "defaultCommitmentBps"
  | "links"
  | "selectedFreeServiceId"
>;

type ProfileStore = {
  profile?: Partial<EditableProfile>;
  /** The full list once the Creative has changed it in this browser. */
  paymentMethods?: PaymentMethod[];
  /** Email on/off per notification event (D-043). Missing means on. */
  emailPreferences?: Record<string, boolean>;
};

const EMPTY: ProfileStore = {};
const profileStore = createKeyedLocalStore<ProfileStore>("mg-sim-profile");

/** The Creative and their payment methods with this browser's changes applied. */
export function useCreativeProfile(base: CreativeProfile, baseMethods: PaymentMethod[]) {
  const store = profileStore(base.userId);
  const value = store.useValue() ?? EMPTY;
  const creative = useMemo(() => ({ ...base, ...value.profile }), [base, value.profile]);
  const paymentMethods = value.paymentMethods ?? baseMethods;

  /** Returns false if the browser refused to save. */
  const saveProfile = (patch: Partial<EditableProfile>) => {
    const current = store.read() ?? {};
    return store.write({ ...current, profile: { ...current.profile, ...patch } });
  };
  const savePaymentMethods = (methods: PaymentMethod[]) => store.patch({ paymentMethods: methods });

  const emailPreferences = value.emailPreferences ?? {};
  const saveEmailPreference = (event: string, on: boolean) => {
    const current = store.read() ?? {};
    return store.write({
      ...current,
      emailPreferences: { ...current.emailPreferences, [event]: on },
    });
  };

  const real = useRealData();
  const router = useRouter();
  if (real) {
    /** Saves on the server, then reads the page's data again. */
    const done = (result: Promise<{ ok: true } | { ok: false; message: string }>) =>
      result
        .then((r): SaveOutcome => {
          if (!r.ok) return r.message;
          router.refresh();
          return true;
        })
        .catch(() => false);
    const saveReal = (patch: Partial<EditableProfile>): SaveOutcome | Promise<SaveOutcome> => {
      if (patch.selectedFreeServiceId)
        return done(setFreeServiceAction(patch.selectedFreeServiceId));
      if ("avatar" in patch) return done(setProfileImageAction(patch.avatar?.assetId ?? null));
      const section = toSection(base, patch);
      // Every other change belongs to a profile section; anything else is refused.
      if (!section) return false;
      return done(saveCreativeProfileAction(section));
    };
    return {
      creative: base,
      paymentMethods: baseMethods,
      emailPreferences,
      saveProfile: saveReal,
      savePaymentMethods: (methods: PaymentMethod[]) =>
        done(
          savePaymentMethodsAction(
            methods.map((m) => ({
              id: m.id,
              type: m.type,
              label: m.label,
              instructions: m.instructions,
              active: m.active,
            })),
          ),
        ),
      saveEmailPreference,
    };
  }

  return {
    creative,
    paymentMethods,
    emailPreferences,
    saveProfile: saveProfile as (
      patch: Partial<EditableProfile>,
    ) => SaveOutcome | Promise<SaveOutcome>,
    savePaymentMethods: savePaymentMethods as (
      methods: PaymentMethod[],
    ) => SaveOutcome | Promise<SaveOutcome>,
    saveEmailPreference,
  };
}

/** The profile section a screen's save belongs to, in the shape the server checks. */
function toSection(base: CreativeProfile, patch: Partial<EditableProfile>) {
  const merged = { ...base, ...patch };
  if ("displayName" in patch || "disciplines" in patch) {
    return {
      section: "info" as const,
      displayName: merged.displayName,
      professionalTitle: merged.professionalTitle,
      introduction: merged.introduction,
      about: merged.about ?? "",
      location: merged.location ?? "",
      disciplines: merged.disciplines,
    };
  }
  if ("availability" in patch) {
    return {
      section: "availability" as const,
      availability: merged.availability,
      availabilityNote: merged.availabilityNote ?? "",
    };
  }
  if ("links" in patch) {
    return {
      section: "links" as const,
      links: merged.links.map((l) => ({ type: l.type, url: l.url, label: l.label ?? "" })),
    };
  }
  if ("defaultCurrency" in patch || "defaultCommitmentBps" in patch) {
    return {
      section: "defaults" as const,
      defaultCurrency: merged.defaultCurrency,
      defaultCommitmentBps: merged.defaultCommitmentBps,
    };
  }
  return null;
}
