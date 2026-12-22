import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getViewer } from "@/features/auth/viewer";
import { OnboardingFlow } from "@/features/creative-profile/onboarding-flow";

export const metadata: Metadata = { title: "Set up your Creative profile" };

async function Onboarding({ step }: { step: Promise<string | undefined> }) {
  const viewer = await getViewer();
  // Already a Creative: nothing to set up (PROF-001), except the closing step
  // shown right after the profile is created.
  if (viewer.creative && (await step) !== "done") redirect("/app/creative");
  return <OnboardingFlow userId={viewer.user.id} fullName={viewer.user.fullName} />;
}

export default function OnboardingPage({ searchParams }: PageProps<"/app/onboarding">) {
  const step = searchParams.then((p) => (typeof p.step === "string" ? p.step : undefined));
  return (
    <Suspense>
      <Onboarding step={step} />
    </Suspense>
  );
}
