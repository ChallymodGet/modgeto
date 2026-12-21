"use client";

/** Terms (SRV-024). */
import { Panel } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { codeError } from "./blockers";
import type { SectionProps } from "./types";

const TERMS_TEMPLATE = [
  "Work starts once the commitment payment is confirmed and the Project is started on Modgeto.",
  "Revision rounds are counted per Deliverable. Extra rounds are quoted separately.",
  "Final files are delivered after the full Project total is paid.",
  "Either party can end the Project with written notice. Work completed so far is billed.",
].join("\n\n");

export function TermsSection({ service, update, blockers }: SectionProps) {
  const live = service.publishedAt !== null;
  const setContent = (content: string) => update((s) => ({ ...s, terms: { ...s.terms, content } }));
  return (
    <Panel
      title="Your terms"
      description="Plain language works best. Clients review these before they submit a Request."
    >
      <FormField
        label="Terms"
        required
        error={codeError(blockers, "TERMS_REQUIRED")}
        description={
          live
            ? `Version ${service.terms.version}. Publishing changed terms creates a new version. Submitted Requests keep the version the Client reviewed.`
            : undefined
        }
      >
        <Textarea
          rows={12}
          maxLength={6000}
          showCount
          value={service.terms.content}
          onChange={(e) => setContent(e.target.value)}
        />
      </FormField>
      {!service.terms.content.trim() && (
        <Button
          variant="secondary"
          size="sm"
          className="self-start"
          onClick={() => setContent(TERMS_TEMPLATE)}
        >
          Start from a template
        </Button>
      )}
    </Panel>
  );
}
