"use client";

/**
 * Notification centre (PRD NOT-001, docs/04 §8 and §21): read and unread,
 * timestamps, and a link to where the Client or Creative acts. One per
 * workspace. Opening a notification marks it read; Mark all as read clears
 * the rest. With real accounts read state is saved on the server (8e-2d);
 * in sample-data mode it is SIMULATED in this browser.
 */
import { Bell, CheckCheck, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageContainer, PageHeader } from "@/components/layout/page";
import { NotificationItem } from "@/components/notifications/activity";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SAVE_FAILED, toast } from "@/components/ui/toast";
import { markNotificationsReadAction } from "@/features/auth/account-actions";
import { useRealData } from "@/features/data/data-mode";
import { useMounted } from "@/lib/use-mounted";
import { cn } from "@/lib/utils";
import type { Notification } from "@/types";
import { type Workspace, groupByDay } from "./model";
import { markRead, useNotifications } from "./simulated-notifications";

type Filter = "ALL" | "UNREAD";

export function NotificationCentre({
  notifications: base,
  userId,
  workspace,
  settingsHref,
}: {
  notifications: Notification[];
  userId: string;
  workspace: Workspace;
  /** Email preferences (D-043), reachable from the centre. */
  settingsHref: string;
}) {
  const mounted = useMounted();
  return (
    <PageContainer size="narrow">
      <PageHeader
        title="Notifications"
        description="Updates on your Requests and Projects. Open one to go straight to it."
        actions={
          <ButtonLink href={settingsHref} variant="ghost" size="sm">
            <Settings2 aria-hidden="true" />
            Email settings
          </ButtonLink>
        }
      />
      {mounted ? (
        <NotificationList base={base} userId={userId} workspace={workspace} />
      ) : (
        <div
          aria-busy="true"
          aria-label="Loading notifications"
          className="h-96 animate-pulse rounded-xl bg-surface-subtle motion-reduce:animate-none"
        />
      )}
    </PageContainer>
  );
}

/** Rendered in the browser only, so times are relative to now and read state is current. */
function NotificationList({
  base,
  userId,
  workspace,
}: {
  base: Notification[];
  userId: string;
  workspace: Workspace;
}) {
  const [now] = useState(() => new Date());
  const [filter, setFilter] = useState<Filter>("ALL");
  const [status, setStatus] = useState("");
  const real = useRealData();
  const router = useRouter();
  const simulated = useNotifications(base, userId, workspace);
  // With real accounts the page already holds this workspace's notifications.
  const all = real ? base : simulated;
  const unread = all.filter((n) => n.readAt === null);
  const shown = filter === "UNREAD" ? unread : all;
  const groups = groupByDay(shown, now);

  /** Returns false if the change wasn't saved. */
  const read = async (ids: string[]): Promise<boolean> => {
    if (ids.length === 0) return true;
    if (!real) return markRead(ids);
    const saved = await markNotificationsReadAction(ids).catch(() => ({ ok: false }));
    if (saved.ok) router.refresh();
    return saved.ok;
  };

  const markAll = async () => {
    if (!(await read(unread.map((n) => n.id)))) {
      toast.error(SAVE_FAILED);
      return;
    }
    setStatus("All notifications marked as read.");
  };

  if (all.length === 0) {
    return (
      <EmptyState
        headingLevel="h2"
        icon={<Bell />}
        title="No notifications yet"
        description="When a Request needs you, or something changes on one, it appears here."
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Show" className="flex gap-2">
          {(
            [
              ["ALL", "All", all.length],
              ["UNREAD", "Unread", unread.length],
            ] as const
          ).map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={cn(
                "flex h-10 items-center gap-2 rounded-full border px-4 text-label whitespace-nowrap transition-colors",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                filter === id
                  ? "border-foreground bg-foreground font-semibold text-surface"
                  : "border-border bg-surface text-foreground-secondary hover:text-foreground",
              )}
            >
              {label}
              <span className="tabular-nums">{count}</span>
            </button>
          ))}
        </div>
        {unread.length > 0 && (
          <Button variant="secondary" size="sm" onClick={() => void markAll()}>
            <CheckCheck aria-hidden="true" />
            Mark all as read
          </Button>
        )}
      </div>

      <p role="status" className="sr-only">
        {status}
      </p>

      {shown.length === 0 ? (
        <EmptyState
          headingLevel="h2"
          icon={<CheckCheck />}
          title="You're all caught up"
          description="There are no unread notifications."
          actions={
            <Button variant="secondary" onClick={() => setFilter("ALL")}>
              Show all
            </Button>
          }
        />
      ) : (
        groups.map((g) => (
          <section key={g.label} aria-labelledby={`ntf-${g.label}`} className="flex flex-col gap-2">
            <h2 id={`ntf-${g.label}`} className="text-label text-foreground-secondary">
              {g.label}
            </h2>
            <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-xl bg-surface">
              {g.items.map((n) => (
                // Opening the link marks it read: click, Enter (fires click) and
                // middle-click to a new tab (auxclick).
                <li
                  key={n.id}
                  onClick={() => n.readAt === null && void read([n.id])}
                  onAuxClick={() => n.readAt === null && void read([n.id])}
                >
                  <NotificationItem notification={n} now={now} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
