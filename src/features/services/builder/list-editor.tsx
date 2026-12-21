"use client";

/**
 * Reorderable lists in the Service Builder: packages, units, deliverables,
 * add-ons, delivery options, work samples and Brief sections. Move up / Move
 * down instead of drag-and-drop (docs/04 §38).
 */
import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ReorderControls } from "@/components/ui/reorder-controls";
import { moveItem, renumber } from "@/lib/collections";
import type { Service } from "@/types";
import type { Update } from "./types";

/** Service fields that hold a list of items with ids. */
type ListKey = {
  [K in keyof Service]: Service[K] extends readonly { id: string }[] ? K : never;
}[keyof Service];
type ItemOf<K extends ListKey> = Service[K][number];

/**
 * Edits one list on the Service. With `renumber`, moves and removals (and
 * anything written through `set`) renumber `displayOrder` to match the list.
 * `extra` lets a removal also tidy what pointed at the item, like dependencies.
 */
export function useListField<K extends ListKey>(
  update: Update,
  key: K,
  { renumber: numbered = false }: { renumber?: boolean } = {},
) {
  type Item = ItemOf<K>;
  const read = (s: Service) => s[key] as readonly Item[];
  const write = (s: Service, list: Item[]) => ({ ...s, [key]: list }) as Service;
  const order = (list: Item[]) =>
    numbered
      ? (renumber(list as unknown as { displayOrder: number }[]) as unknown as Item[])
      : list;

  const set = (fn: (list: Item[]) => Item[], extra?: (s: Service) => Service) =>
    update((s) => {
      const next = write(s, order(fn([...read(s)])));
      return extra ? extra(next) : next;
    });

  return {
    set,
    patch: (id: string, change: Partial<Item>) =>
      update((s) =>
        write(
          s,
          read(s).map((x) => (x.id === id ? { ...x, ...change } : x)),
        ),
      ),
    move: (index: number, delta: -1 | 1) => set((list) => moveItem(list, index, delta)),
    remove: (id: string, extra?: (s: Service) => Service) =>
      set((list) => list.filter((x) => x.id !== id), extra),
    /** Appends the item `make` builds from the current list. */
    add: (make: (list: readonly Item[]) => Item) =>
      update((s) => write(s, [...read(s), make(read(s))])),
  };
}

export function AddButton({
  onClick,
  size = "sm",
  children,
}: {
  onClick: () => void;
  size?: "sm" | "md";
  children: ReactNode;
}) {
  return (
    <Button variant="secondary" size={size} onClick={onClick} className="self-start">
      <Plus aria-hidden="true" />
      {children}
    </Button>
  );
}

/**
 * One item in a reorderable list: a header with its name and Move up / Move
 * down / Remove, then its fields. Focus follows a moved item (BRF-009).
 */
export function ListItem({
  title,
  index,
  count,
  onMove,
  onRemove,
  removeLabel = "Remove",
  children,
}: {
  title: string;
  index: number;
  count: number;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
  removeLabel?: string;
  children: ReactNode;
}) {
  const name = title || `Item ${index + 1}`;
  return (
    <li className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-label text-foreground">{name}</span>
        <ReorderControls
          name={name}
          index={index}
          count={count}
          onMove={onMove}
          onRemove={onRemove}
          removeLabel={`${removeLabel} ${name}`}
        />
      </div>
      {children}
    </li>
  );
}

/** A list of `ListItem`s with an Add button under it. */
export function ListEditor<T extends { id: string }>({
  items,
  title,
  onMove,
  onRemove,
  removeLabel,
  addLabel,
  onAdd,
  addSize,
  className = "flex flex-col gap-4",
  "aria-label": ariaLabel,
  children,
}: {
  items: readonly T[];
  title: (item: T, index: number) => string;
  onMove: (index: number, delta: -1 | 1) => void;
  onRemove: (item: T) => void;
  removeLabel?: string;
  addLabel: string;
  /** Leave out to hide the Add button, e.g. at a limit. */
  onAdd?: () => void;
  addSize?: "sm" | "md";
  className?: string;
  "aria-label"?: string;
  children: (item: T, index: number) => ReactNode;
}) {
  return (
    <>
      {items.length > 0 && (
        <ol className={className} aria-label={ariaLabel}>
          {items.map((item, i) => (
            <ListItem
              key={item.id}
              title={title(item, i)}
              index={i}
              count={items.length}
              removeLabel={removeLabel}
              onMove={(d) => onMove(i, d)}
              onRemove={() => onRemove(item)}
            >
              {children(item, i)}
            </ListItem>
          ))}
        </ol>
      )}
      {onAdd && (
        <AddButton onClick={onAdd} size={addSize}>
          {addLabel}
        </AddButton>
      )}
    </>
  );
}
