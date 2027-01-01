import type { Metadata } from "next";
import NextLink from "next/link";
import { ShowcaseSection, Specimen } from "../components/_demos/section";
import { radii, scales, semanticGroups, shadows, spacing, typeRoles } from "./tokens";

export const metadata: Metadata = { title: "Design tokens" };

const contents = [
  ["colour", "Semantic colour"],
  ["scales", "Brand scales"],
  ["type", "Typography"],
  ["spacing", "Spacing"],
  ["radius", "Radius"],
  ["shadow", "Shadows"],
] as const;

const linkClass =
  "w-fit text-label text-primary-text underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** Token reference (Phase 1 exit, docs/08). Values come from globals.css, checked by tokens.test.ts. */
export default function TokensPage() {
  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 md:px-8">
          <p className="text-caption font-medium tracking-wide text-primary-text uppercase">
            Internal
          </p>
          <h1 className="text-h1 text-foreground">Design tokens</h1>
          <p className="max-w-2xl text-body text-foreground-secondary">
            The Modgeto tokens from docs/08, as they are defined in code. Components use the
            semantic tokens; the raw scales are for reference.
          </p>
          <NextLink href="/dev/components" className={linkClass}>
            Component showcase →
          </NextLink>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-10 px-4 py-10 md:px-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Token contents" className="min-w-0 lg:sticky lg:top-8 lg:self-start">
          <ul className="flex [scrollbar-width:none] gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1">
            {contents.map(([id, label]) => (
              <li key={id} className="shrink-0">
                <a
                  href={`#${id}`}
                  className="flex h-10 items-center rounded-full border border-border bg-surface px-4 text-label whitespace-nowrap text-foreground-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus lg:rounded-md lg:border-0 lg:bg-transparent lg:px-3"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <main className="flex min-w-0 flex-col gap-16">
          <ShowcaseSection
            id="colour"
            title="Semantic colour"
            description="Use these as Tailwind classes, for example bg-surface, text-foreground-secondary or border-danger-border."
          >
            {semanticGroups.map((group) => (
              <Specimen key={group.title} label={group.title}>
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {group.tokens.map((token) => (
                    <li key={token.name} className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden
                        className="size-12 shrink-0 rounded-md border border-border"
                        style={{ background: `var(--${token.name})` }}
                      />
                      <span className="flex min-w-0 flex-col">
                        <code className="truncate text-label text-foreground">{token.name}</code>
                        <span className="text-caption text-foreground-muted">
                          {token.value} · {token.use}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Specimen>
            ))}
          </ShowcaseSection>

          <ShowcaseSection
            id="scales"
            title="Brand scales"
            description="Raw palette steps. Reach for a semantic token first; use a step only where no token fits."
          >
            {scales.map((scale) => (
              <Specimen key={scale.name} label={scale.name}>
                <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-7">
                  {scale.steps.map((step) => (
                    <li key={step} className="flex min-w-0 flex-col gap-1.5">
                      <span
                        aria-hidden
                        className="h-10 rounded-md border border-border"
                        style={{ background: `var(--color-${scale.name}-${step})` }}
                      />
                      <code className="text-caption text-foreground-secondary">{step}</code>
                    </li>
                  ))}
                </ul>
              </Specimen>
            ))}
          </ShowcaseSection>

          <ShowcaseSection
            id="type"
            title="Typography"
            description="Inter only. Each role is a utility class that sets size, line height and tracking."
          >
            <Specimen label="Roles" className="flex flex-col divide-y divide-border p-0 md:p-0">
              {typeRoles.map((role) => (
                <div
                  key={role.className}
                  className="flex flex-col gap-1 px-4 py-4 md:flex-row md:items-baseline md:gap-6 md:px-6"
                >
                  <div className="flex shrink-0 flex-col md:w-44">
                    <code className="text-label text-foreground">{role.className}</code>
                    <span className="text-caption text-foreground-muted">{role.use}</span>
                  </div>
                  <p className={`${role.className} min-w-0 break-words text-foreground`}>
                    {role.label}: One link to start working with you.
                  </p>
                </div>
              ))}
            </Specimen>
            <Specimen label="Numerals (D-031)">
              <p className="text-h1 text-numeral text-foreground">₦150,000</p>
              <p className="mt-1 text-caption text-foreground-muted">
                text-numeral: light weight, tabular figures, for counts and prices.
              </p>
            </Specimen>
          </ShowcaseSection>

          <ShowcaseSection
            id="spacing"
            title="Spacing"
            description="The approved scale on Tailwind's 4px steps: a class number is the px value divided by 4."
          >
            <Specimen label="Scale">
              <ul className="flex flex-col gap-3">
                {spacing.map((px) => (
                  <li key={px} className="flex items-center gap-4">
                    <code className="w-24 shrink-0 text-caption text-foreground-secondary">
                      {px}px · {px / 4}
                    </code>
                    <span aria-hidden className="h-3 rounded-sm bg-primary" style={{ width: px }} />
                  </li>
                ))}
              </ul>
            </Specimen>
          </ShowcaseSection>

          <ShowcaseSection id="radius" title="Radius" description="Usage follows D-032.">
            <Specimen label="Scale">
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {radii.map((r) => (
                  <li key={r.name} className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className="size-14 shrink-0 border border-border-strong bg-primary-subtle"
                      style={{ borderRadius: r.value }}
                    />
                    <span className="flex min-w-0 flex-col">
                      <code className="text-label text-foreground">rounded-{r.name}</code>
                      <span className="text-caption text-foreground-muted">
                        {r.name === "full" ? "Pill" : r.value} · {r.use}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </Specimen>
          </ShowcaseSection>

          <ShowcaseSection
            id="shadow"
            title="Shadows"
            description="Two levels only. Most operational cards use a border, not a shadow."
          >
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              {shadows.map((s) => (
                <div
                  key={s.name}
                  className="flex flex-col gap-1 rounded-lg bg-surface p-6"
                  style={{ boxShadow: s.value }}
                >
                  <code className="text-label text-foreground">shadow-{s.name}</code>
                  <span className="text-caption text-foreground-muted">{s.use}</span>
                </div>
              ))}
            </div>
          </ShowcaseSection>
        </main>
      </div>
    </div>
  );
}
