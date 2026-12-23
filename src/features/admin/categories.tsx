"use client";

/**
 * Admin Categories (docs/04 §28, docs/05 §28): create, rename, disable or
 * enable, and reorder with Move up and Move down (CLAUDE.md §8: no
 * drag-and-drop only). Categories are never deleted. The launch list is
 * roadmap Q6. With real accounts each change is a Server Action (8e-2e); in
 * sample-data mode writes are SIMULATED in this browser.
 */
import { ArrowDown, ArrowUp, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { PageContainer, PageHeader, Panel } from "@/components/layout/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { SAVE_FAILED, toast } from "@/components/ui/toast";
import { useRealData } from "@/features/data/data-mode";
import { newId } from "@/lib/id";
import type { ServiceCategory } from "@/types";
import { type CategoryCommand, applyCategoryCommand, orderCategories } from "./services-model";
import { type AdminActionResult, categoryCommandAction } from "./admin-actions";
import { saveCategories, useCategories } from "./simulated-admin";

export function Categories({
  categories: base,
  usage,
}: {
  categories: ServiceCategory[];
  /** Services per category id. */
  usage: Record<string, number>;
}) {
  const categories = orderCategories(useCategories(base));
  const [newName, setNewName] = useState("");
  const [newError, setNewError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<ServiceCategory | null>(null);
  const [status, setStatus] = useState("");
  const listRef = useRef<HTMLOListElement>(null);

  const real = useRealData();
  const router = useRouter();
  const busy = useRef(false);

  const run = async (command: CategoryCommand): Promise<{ ok: boolean; error?: string }> => {
    // The same rules first, for a clear answer straight away.
    const r = applyCategoryCommand(categories, command, () => newId("cat"));
    if (!r.ok) return { ok: false, error: r.error.message };
    if (real) {
      if (busy.current) return { ok: false };
      busy.current = true;
      const saved = await categoryCommandAction(command).catch((): AdminActionResult => ({
        ok: false,
        message: SAVE_FAILED,
      }));
      busy.current = false;
      if (!saved.ok) return { ok: false, error: saved.message };
      router.refresh();
      return { ok: true };
    }
    if (!saveCategories(r.value)) {
      toast.error(SAVE_FAILED);
      return { ok: false };
    }
    return { ok: true };
  };

  const move = async (c: ServiceCategory, direction: "UP" | "DOWN") => {
    const r = await run({ type: "MOVE", id: c.id, direction });
    if (!r.ok) {
      if (r.error) toast.error(r.error);
      return;
    }
    const position = c.displayOrder + (direction === "UP" ? -1 : 1);
    setStatus(`${c.name} moved to position ${position} of ${categories.length}.`);
    // Keep focus on the same button of the moved category.
    requestAnimationFrame(() => {
      const btn = listRef.current?.querySelector<HTMLButtonElement>(
        `[data-move="${c.id}-${direction}"]:not(:disabled)`,
      );
      (
        btn ??
        listRef.current?.querySelector<HTMLButtonElement>(`[data-move^="${c.id}-"]:not(:disabled)`)
      )?.focus();
    });
  };

  return (
    <PageContainer>
      <PageHeader
        title="Categories"
        description="Service categories Creatives choose from. Disabled categories stay on the Services already in them."
        back={{ href: "/admin/services", label: "Services" }}
      />
      <div className="flex flex-col gap-6">
        <Panel headingLevel="h2" title="Add a category">
          <form
            noValidate
            className="flex flex-col gap-3 sm:flex-row sm:items-start"
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await run({ type: "CREATE", name: newName });
              if (!r.ok) {
                setNewError(r.error ?? null);
                return;
              }
              toast.success(`${newName.trim()} added.`);
              setNewName("");
              setNewError(null);
            }}
          >
            <FormField
              label="Category name"
              error={newError ?? undefined}
              className="sm:max-w-sm sm:flex-1"
            >
              <Input
                value={newName}
                maxLength={60}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (newError) setNewError(null);
                }}
              />
            </FormField>
            <Button type="submit" className="sm:mt-7">
              <Plus aria-hidden="true" />
              Add category
            </Button>
          </form>
        </Panel>

        <Panel
          headingLevel="h2"
          title={`Categories (${categories.length})`}
          description="The order here is the order Creatives see."
        >
          <ol ref={listRef} className="flex flex-col divide-y divide-border">
            {categories.map((c, i) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                <span
                  className="w-6 text-caption text-foreground-muted tabular-nums"
                  aria-hidden="true"
                >
                  {i + 1}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-label text-foreground">{c.name}</span>
                    {!c.active && <Badge tone="neutral">Disabled</Badge>}
                  </span>
                  <span className="text-caption text-foreground-secondary">
                    {usage[c.id] ?? 0} {(usage[c.id] ?? 0) === 1 ? "Service" : "Services"}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <IconButton
                    label={`Move ${c.name} up`}
                    icon={<ArrowUp />}
                    variant="ghost"
                    data-move={`${c.id}-UP`}
                    disabled={i === 0}
                    onClick={() => void move(c, "UP")}
                  />
                  <IconButton
                    label={`Move ${c.name} down`}
                    icon={<ArrowDown />}
                    variant="ghost"
                    data-move={`${c.id}-DOWN`}
                    disabled={i === categories.length - 1}
                    onClick={() => void move(c, "DOWN")}
                  />
                  <IconButton
                    label={`Rename ${c.name}`}
                    icon={<Pencil />}
                    variant="ghost"
                    onClick={() => setRenaming(c)}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={async () => {
                      const r = await run({ type: "SET_ACTIVE", id: c.id, active: !c.active });
                      if (!r.ok) {
                        if (r.error) toast.error(r.error);
                        return;
                      }
                      toast.success(
                        c.active
                          ? `${c.name} disabled. Creatives can't choose it for new Services.`
                          : `${c.name} enabled.`,
                      );
                    }}
                  >
                    {c.active ? "Disable" : "Enable"}
                    <span className="sr-only"> {c.name}</span>
                  </Button>
                </div>
              </li>
            ))}
          </ol>
          <p role="status" className="sr-only">
            {status}
          </p>
        </Panel>
      </div>

      <RenameDialog
        category={renaming}
        onClose={() => setRenaming(null)}
        onSave={async (name) => {
          const r = await run({ type: "RENAME", id: renaming!.id, name });
          if (r.ok) {
            toast.success("Category renamed.");
            setRenaming(null);
          }
          return r.error ?? null;
        }}
      />
    </PageContainer>
  );
}

function RenameDialog({
  category,
  onClose,
  onSave,
}: {
  category: ServiceCategory | null;
  onClose: () => void;
  /** Resolves to an error message, or null when saved. */
  onSave: (name: string) => Promise<string | null>;
}) {
  return (
    <Dialog open={category !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="sm">
        {category && <RenameForm key={category.id} initial={category.name} onSave={onSave} />}
      </DialogContent>
    </Dialog>
  );
}

function RenameForm({
  initial,
  onSave,
}: {
  initial: string;
  onSave: (name: string) => Promise<string | null>;
}) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setError(await onSave(name));
      }}
    >
      <DialogHeader>
        <DialogTitle>Rename category</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <FormField label="Category name" required error={error ?? undefined}>
          <Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </FormField>
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="secondary">Cancel</Button>} />
        <Button type="submit">Save name</Button>
      </DialogFooter>
    </form>
  );
}
