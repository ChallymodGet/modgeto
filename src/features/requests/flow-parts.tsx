"use client";

/** Pieces the Configure, Brief and Review steps share. */
import { RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { cn } from "@/lib/utils";
import type { Service } from "@/types";
import { patchDraft } from "./draft-store";

/** The step header: an eyebrow line, the page title and an optional lead. */
export function FlowHeader({
  eyebrow,
  eyebrowAside,
  title,
  description,
}: {
  eyebrow: ReactNode;
  /** Shown at the end of the eyebrow line, e.g. a save indicator. */
  eyebrowAside?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
}) {
  const line = <p className="text-label text-foreground-secondary">{eyebrow}</p>;
  return (
    <header className="flex flex-col gap-1.5">
      {eyebrowAside ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {line}
          {eyebrowAside}
        </div>
      ) : (
        line
      )}
      <h1 className="text-h2 text-foreground">{title}</h1>
      {description && <p className="text-body text-foreground-secondary">{description}</p>}
    </header>
  );
}

/** The white card around the running price summary in the desktop aside. */
export function FlowSummaryCard({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn("rounded-xl bg-surface p-6 shadow-sm", className)}>{children}</div>;
}

/**
 * The Creative changed the Service after the Client started (CFG-007). "I've
 * checked" records that the Client reviewed the current version.
 */
export function ServiceChangedNotice({
  service,
  children,
}: {
  service: Service;
  children: ReactNode;
}) {
  return (
    <Callout
      role="status"
      tone="info"
      icon={RefreshCw}
      className="text-foreground"
      action={
        <Button
          size="sm"
          variant="secondary"
          onClick={() => patchDraft(service, { validatedAgainstServiceAt: service.updatedAt })}
        >
          I&apos;ve checked
        </Button>
      }
    >
      <p>{children}</p>
    </Callout>
  );
}
