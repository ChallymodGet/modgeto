"use client";

/**
 * Create Service: makes a blank Draft and opens the Builder on Basics.
 * Drafts need no paid capacity (SRV-002). With Supabase the server creates
 * it (Phase 8e-2b); in sample-data mode it is SIMULATED in this browser.
 */
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useRealData } from "@/features/data/data-mode";
import type { CreativeProfile } from "@/types";
import { newLocalId, newServiceDraft } from "./builder-model";
import { createServiceAction } from "./service-actions";
import { saveService, serviceStore } from "./simulated-services";

export function NewService({
  creative,
  displayOrder,
}: {
  creative: CreativeProfile;
  displayOrder: number;
}) {
  const router = useRouter();
  const real = useRealData();
  const created = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Strict Mode runs effects twice in development: create exactly one Draft.
    if (created.current) return;
    created.current = true;
    const open = (id: string) => router.replace(`/app/creative/services/${id}?section=basics`);
    if (real) {
      void createServiceAction()
        .catch(() => ({ ok: false as const, message: "Couldn't create the Service." }))
        .then((r) => (r.ok && r.id ? open(r.id) : setError(r.ok ? null : r.message)));
      return;
    }
    const id = newLocalId();
    const now = new Date().toISOString();
    saveService(
      serviceStore(creative.userId),
      newServiceDraft({ id, creative, now, displayOrder }),
    );
    open(id);
  }, [creative, displayOrder, real, router]);

  if (error) {
    return (
      <EmptyState
        headingLevel="h1"
        title="We couldn't create your Service"
        description={`${error} Your other Services are unchanged.`}
        actions={<ButtonLink href="/app/creative/services">Back to Services</ButtonLink>}
      />
    );
  }
  return (
    <p role="status" className="p-6 text-body text-foreground-secondary">
      Creating your Service…
    </p>
  );
}
