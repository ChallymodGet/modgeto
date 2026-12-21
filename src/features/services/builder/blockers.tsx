/**
 * Publish problems shown inside the Builder. They come from the domain's
 * publish rules, so the Builder and Publish never disagree about what's missing.
 */
import type { ReactNode } from "react";
import { Callout } from "@/components/ui/callout";
import type { PublishBlocker } from "@/lib/domain";

/** First error message for an item, by its id. */
export function errorFor(blockers: readonly PublishBlocker[], target: string): string | null {
  return blockers.find((b) => b.target === target)?.message ?? null;
}

/** The message for a section-level problem, by its code. */
export function codeError(blockers: readonly PublishBlocker[], code: string): string | null {
  return blockers.find((b) => b.code === code)?.message ?? null;
}

/** A section-level problem under its field, when there is one. `children` replaces the message. */
export function BlockerMessage({
  blockers,
  code,
  children,
}: {
  blockers: readonly PublishBlocker[];
  code: string;
  children?: ReactNode;
}) {
  const message = codeError(blockers, code);
  if (!message) return null;
  return <p className="text-body-sm font-medium text-danger">{children ?? message}</p>;
}

/** "Before you can publish" list for the current section. Not an alert: it's guidance. */
export function SectionBlockers({ blockers }: { blockers: readonly PublishBlocker[] }) {
  if (blockers.length === 0) return null;
  return (
    <Callout tone="warning" title="Before you can publish">
      <ul className="list-disc pl-5">
        {blockers.map((b, i) => (
          <li key={`${b.code}-${b.target ?? i}`}>{b.message}</li>
        ))}
      </ul>
    </Callout>
  );
}
