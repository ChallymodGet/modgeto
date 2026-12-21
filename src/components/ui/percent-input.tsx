"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { Input } from "./input";

/** A text input for a percentage, with a "%" suffix. Use inside a FormField. */
function PercentInput({ className, ...props }: ComponentProps<typeof Input>) {
  return (
    <div className="relative">
      <Input inputMode="decimal" className={cn("pr-9", className)} {...props} />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-body-sm text-foreground-secondary"
      >
        %
      </span>
    </div>
  );
}

export { PercentInput };
