import type { ReactNode } from "react";
import { Callout } from "@/components/ui/callout";
import { LEGAL_DRAFT, LEGAL_UPDATED } from "@/lib/legal";

export type LegalSection = {
  /** Anchor id, used by the contents list. */
  id: string;
  title: string;
  body: ReactNode;
};

/** Body copy styles for the sections, so each page writes plain elements. */
const PROSE =
  "text-body text-foreground-secondary [&_a]:font-medium [&_a]:text-primary-text [&_a]:underline [&_a]:decoration-primary/40 [&_a]:underline-offset-4 [&_a:hover]:decoration-primary-text [&_h3]:mt-6 [&_h3]:text-h4 [&_h3]:text-foreground [&_li]:mt-2 [&_p]:mt-3 [&_strong]:font-semibold [&_strong]:text-foreground [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5";

/**
 * A privacy notice, terms or refund policy (D-074): title, draft notice, last
 * updated date, a contents list and numbered sections. Placeholders stay in
 * [brackets] so nobody mistakes them for final text.
 */
export function LegalDocument({
  title,
  summary,
  sections,
}: {
  title: string;
  /** One or two sentences under the title. */
  summary: ReactNode;
  sections: LegalSection[];
}) {
  return (
    <article className="mx-auto w-full max-w-[72ch] px-4 py-10 md:px-6 md:py-14">
      <header>
        <h1 className="text-h1 text-balance text-foreground">{title}</h1>
        <p className="mt-2 text-body-sm text-foreground-muted">Last updated {LEGAL_UPDATED}</p>
        {LEGAL_DRAFT && (
          <Callout tone="warning" title="Draft for review" className="mt-6">
            This text is a draft and may change before Modgeto launches. Words in [brackets] are
            still to be filled in.
          </Callout>
        )}
        <p className="mt-6 text-body-lg text-foreground-secondary">{summary}</p>
      </header>

      <nav aria-labelledby="contents-heading" className="mt-8 rounded-lg bg-surface-subtle p-5">
        <h2 id="contents-heading" className="text-label text-foreground">
          On this page
        </h2>
        <ol className="mt-2 list-decimal pl-5 text-body-sm">
          {sections.map((section) => (
            <li key={section.id} className="mt-1">
              <a
                href={`#${section.id}`}
                className="inline-flex min-h-9 items-center rounded-sm text-foreground-secondary underline decoration-border-strong underline-offset-4 hover:text-foreground hover:decoration-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {section.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {sections.map((section, index) => (
        <section
          key={section.id}
          id={section.id}
          aria-labelledby={`${section.id}-heading`}
          className="mt-10 scroll-mt-6"
        >
          <h2 id={`${section.id}-heading`} className="text-h3 text-foreground">
            {index + 1}. {section.title}
          </h2>
          <div className={PROSE}>{section.body}</div>
        </section>
      ))}
    </article>
  );
}
