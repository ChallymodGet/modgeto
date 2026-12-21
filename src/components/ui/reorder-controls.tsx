"use client";

import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useRef } from "react";
import { IconButton } from "./icon-button";

type ReorderControlsProps = {
  /** The item's name, used in the accessible labels: "Move {name} up". */
  name: string;
  index: number;
  count: number;
  onMove: (delta: -1 | 1) => void;
  /** Shows a Remove button when given. */
  onRemove?: () => void;
  /** Accessible name for Remove. Defaults to "Remove {name}". */
  removeLabel?: string;
  variant?: "ghost" | "secondary";
  /** Applied to each button, e.g. to line them up with a field. */
  buttonClassName?: string;
};

/**
 * Move up / Move down (and optional Remove) buttons for a reorderable list,
 * instead of drag-and-drop (CLAUDE.md §8). Render it inside an element keyed by
 * the item so it moves with the item. After a move, focus stays on the pressed
 * button, or moves to its partner when the item reaches the top or bottom.
 */
function ReorderControls({
  name,
  index,
  count,
  onMove,
  onRemove,
  removeLabel,
  variant = "ghost",
  buttonClassName,
}: ReorderControlsProps) {
  const up = useRef<HTMLButtonElement>(null);
  const down = useRef<HTMLButtonElement>(null);

  const move = (delta: -1 | 1) => {
    onMove(delta);
    requestAnimationFrame(() => {
      const [pressed, partner] =
        delta < 0 ? [up.current, down.current] : [down.current, up.current];
      (pressed && !pressed.disabled ? pressed : partner)?.focus();
    });
  };

  return (
    <>
      <IconButton
        ref={up}
        size="sm"
        variant={variant}
        label={`Move ${name} up`}
        icon={<ArrowUp />}
        disabled={index === 0}
        onClick={() => move(-1)}
        className={buttonClassName}
      />
      <IconButton
        ref={down}
        size="sm"
        variant={variant}
        label={`Move ${name} down`}
        icon={<ArrowDown />}
        disabled={index === count - 1}
        onClick={() => move(1)}
        className={buttonClassName}
      />
      {onRemove && (
        <IconButton
          size="sm"
          variant={variant}
          label={removeLabel ?? `Remove ${name}`}
          icon={<Trash2 />}
          onClick={onRemove}
          className={buttonClassName}
        />
      )}
    </>
  );
}

export { ReorderControls };
export type { ReorderControlsProps };
