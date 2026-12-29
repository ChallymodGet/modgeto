import NextLink from "next/link";
import { LEGAL_PAGES } from "@/lib/legal";
import { cn } from "@/lib/utils";

/** Footer links to the privacy notice, terms and refund policy (D-074). */
export function LegalLinks({ className }: { className?: string }) {
  return (
    <nav aria-label="Legal" className={className}>
      <ul className="flex flex-wrap items-center gap-x-1 gap-y-1">
        {LEGAL_PAGES.map((page) => (
          <li key={page.href}>
            <NextLink
              href={page.href}
              className={cn(
                "inline-flex min-h-11 items-center rounded-md px-2 text-body-sm text-foreground-secondary underline decoration-border-strong underline-offset-4 transition-colors",
                "hover:text-foreground hover:decoration-foreground",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              )}
            >
              {page.label}
            </NextLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
