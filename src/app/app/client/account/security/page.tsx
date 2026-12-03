import type { Metadata } from "next";
import { Section } from "@/components/layout/page";
import { ClientSecurity } from "@/features/auth/client-account";

export const metadata: Metadata = { title: "Security" };

export default function Page() {
  return (
    <Section title="Security">
      <ClientSecurity />
    </Section>
  );
}
