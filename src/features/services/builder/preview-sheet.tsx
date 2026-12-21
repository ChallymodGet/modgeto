"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

/**
 * The Builder's large side sheet (full screen on phones): previews and the
 * question editor. Closes with Escape, the close button or the footer action.
 */
export function BuilderSheet({
  title,
  description,
  onClose,
  footer,
  className,
  bodyClassName = "flex flex-col gap-8",
  children,
}: {
  title: string;
  description: ReactNode;
  onClose: () => void;
  /** Defaults to a Close preview button. */
  footer?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent size="lg" className={className}>
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <SheetBody className={bodyClassName}>{children}</SheetBody>
        <SheetFooter>
          {footer ?? (
            <Button variant="secondary" onClick={onClose}>
              Close preview
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
