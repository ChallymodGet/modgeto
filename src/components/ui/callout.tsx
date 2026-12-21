import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

type CalloutTone = "neutral" | "info" | "success" | "warning" | "danger";

const TONES: Record<CalloutTone, { box: string; icon: string; Icon: LucideIcon }> = {
  neutral: { box: "bg-surface-subtle", icon: "text-foreground-muted", Icon: Info },
  info: { box: "border border-info-border bg-info-subtle", icon: "text-info-text", Icon: Info },
  success: {
    box: "border border-success-border bg-success-subtle",
    icon: "text-success-text",
    Icon: CircleCheck,
  },
  warning: {
    box: "border border-warning-border bg-warning-subtle",
    icon: "text-warning-text",
    Icon: TriangleAlert,
  },
  danger: {
    box: "border border-danger-border bg-danger-subtle",
    icon: "text-danger",
    Icon: CircleAlert,
  },
};

type CalloutProps = Omit<ComponentProps<"div">, "title"> & {
  tone?: CalloutTone;
  /** Replaces the tone's default icon. */
  icon?: LucideIcon;
  title?: ReactNode;
  /** A button or link shown beside the message on wider screens, below it on mobile. */
  action?: ReactNode;
};

/**
 * An inline message box: a note, a warning, an error or a confirmation. The icon
 * and wording carry the meaning, so it never relies on colour alone. Pass
 * `role="alert"` or `role="status"` when it appears in response to an action.
 */
function Callout({
  tone = "neutral",
  icon,
  title,
  action,
  className,
  children,
  ...props
}: CalloutProps) {
  const { box, icon: iconClass, Icon: DefaultIcon } = TONES[tone];
  const Icon = icon ?? DefaultIcon;
  return (
    <div
      data-slot="callout"
      className={cn(
        "flex flex-col gap-3 rounded-lg p-4 text-body-sm text-foreground-secondary sm:flex-row sm:items-start",
        box,
        className,
      )}
      {...props}
    >
      <div className="flex min-w-0 flex-1 gap-2.5">
        <Icon aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", iconClass)} />
        <div className="flex min-w-0 flex-col gap-1">
          {title && <p className="text-label text-foreground">{title}</p>}
          {children}
        </div>
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2 sm:self-center">{action}</div>}
    </div>
  );
}

export { Callout };
export type { CalloutProps, CalloutTone };
