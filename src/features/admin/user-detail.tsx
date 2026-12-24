"use client";

/**
 * Admin User Detail (docs/04 §27, docs/05 §26, docs/06 §78): Account,
 * Verification, Creative profile, Subscription, Services, Requests,
 * Projects, Moderation and Audit history. The only actions are Suspend and
 * Restore, each with a reason and an audit event. Admins never act for the
 * user and there is no impersonation (docs/04 §32).
 */
import { RotateCcw, UserX } from "lucide-react";
import { useState } from "react";
import { PageContainer, PageHeader, Panel } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { FactList } from "@/components/ui/fact-list";
import { StatusBadge } from "@/components/ui/status-badge";
import { SAVE_FAILED, toast } from "@/components/ui/toast";
import {
  accountStatusLabel,
  availabilityLabel,
  clientRequestLabel,
  creativeRequestLabel,
  projectStatusLabel,
  serviceStatusLabel,
  subscriptionStatusLabel,
} from "@/lib/domain";
import { newId } from "@/lib/id";
import { formatDate, formatDateTime } from "@/lib/format";
import type {
  AuditEvent,
  CreativeProfile,
  Project,
  Request,
  Service,
  Subscription,
  User,
} from "@/types";
import { AdminLink, AuditList, ReasonDialog } from "./admin-parts";
import { applyAccountCommand, isModerationEvent, userRoles } from "./model";
import {
  saveAccountResult,
  useMergedAudit,
  useMergedUser,
  useModeratedServices,
} from "./simulated-admin";
import { type AdminActionResult, setAccountStatusAction } from "./admin-actions";
import { useRealData } from "@/features/data/data-mode";
import { useRouter } from "next/navigation";

type Props = {
  adminId: string;
  user: User;
  creative: CreativeProfile | null;
  isAdmin: boolean;
  subscription: Subscription | null;
  services: Service[];
  requests: { asClient: Request[]; asCreative: Request[] };
  projects: { asClient: Project[]; asCreative: Project[] };
  audit: AuditEvent[];
  names: Record<string, string>;
};

function RecordList<T>({
  items,
  empty,
  render,
}: {
  items: T[];
  empty: string;
  render: (item: T) => React.ReactNode;
}) {
  if (items.length === 0) return <p className="text-body-sm text-foreground-secondary">{empty}</p>;
  return <ul className="flex flex-col divide-y divide-border">{items.map(render)}</ul>;
}

export function UserDetail(props: Props) {
  const user = useMergedUser(props.user);
  const allAudit = useMergedAudit(props.audit);
  const services = useModeratedServices(props.services);
  const audit = allAudit.filter((e) => e.entityId === user.id || e.actorUserId === user.id);
  const [dialog, setDialog] = useState<"SUSPEND" | "RESTORE" | null>(null);
  const roles = userRoles({
    user,
    creative: props.creative,
    isAdmin: props.isAdmin,
    hasClientRequests: props.requests.asClient.length > 0,
  });
  const name = props.creative?.displayName ?? user.fullName;
  const first = user.fullName.split(" ")[0];
  const suspended = user.accountStatus === "SUSPENDED";
  // Until it is anonymised, a requested deletion can be cancelled (D-069).
  const deleting = user.accountStatus === "DELETION_PENDING";
  // Admins can't suspend themselves or another Admin (D-059).
  const canSuspend =
    !suspended &&
    user.accountStatus !== "DELETION_PENDING" &&
    user.id !== props.adminId &&
    !props.isAdmin;

  const real = useRealData();
  const router = useRouter();
  const run = async (type: "SUSPEND" | "RESTORE", reason: string): Promise<boolean> => {
    if (real) {
      // The server checks the Admin and the rules, and records the audit event.
      const saved = await setAccountStatusAction({ userId: user.id, type, reason }).catch(
        (): AdminActionResult => ({ ok: false, message: SAVE_FAILED }),
      );
      if (!saved.ok) {
        toast.error(saved.message);
        return false;
      }
      setDialog(null);
      toast.success(
        type === "SUSPEND"
          ? `${user.fullName} is suspended.`
          : deleting
            ? `${user.fullName}'s deletion is cancelled.`
            : `${user.fullName} is restored.`,
      );
      router.refresh();
      return true;
    }
    const result = applyAccountCommand(
      user,
      { type, reason },
      {
        adminId: props.adminId,
        now: new Date().toISOString(),
        newId: () => newId("ae"),
      },
    );
    if (!result.ok) {
      toast.error(result.error.message);
      return false;
    }
    if (!saveAccountResult(result.value)) {
      toast.error(SAVE_FAILED);
      return false;
    }
    setDialog(null);
    toast.success(
      type === "SUSPEND" ? `${user.fullName} is suspended.` : `${user.fullName} is restored.`,
    );
    return true;
  };

  return (
    <PageContainer>
      <PageHeader
        title={name}
        eyebrow={roles.join(" and ")}
        back={{ href: "/admin/users", label: "Users" }}
        status={<StatusBadge status={accountStatusLabel(user.accountStatus)} />}
        actions={
          suspended || deleting ? (
            <Button variant="secondary" onClick={() => setDialog("RESTORE")}>
              <RotateCcw aria-hidden="true" />
              {deleting ? "Cancel deletion" : "Restore account"}
            </Button>
          ) : canSuspend ? (
            <Button variant="destructive" onClick={() => setDialog("SUSPEND")}>
              <UserX aria-hidden="true" />
              Suspend account
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-col gap-6">
        <Panel id="account" headingLevel="h2" title="Account">
          <FactList
            rows={[
              ["Full name", user.fullName],
              ["Email", user.email],
              ["Phone", user.phone ?? "Not added"],
              ["Joined", formatDate(user.createdAt)],
            ]}
          />
        </Panel>

        <Panel id="verification" headingLevel="h2" title="Verification">
          <FactList
            rows={[
              [
                "Email",
                user.emailVerifiedAt
                  ? `Verified ${formatDateTime(user.emailVerifiedAt)}`
                  : "Not verified",
              ],
              [
                "Phone",
                user.phoneVerifiedAt
                  ? `Verified ${formatDateTime(user.phoneVerifiedAt)}`
                  : "Not verified",
              ],
            ]}
          />
        </Panel>

        {props.creative && (
          <Panel id="creative" headingLevel="h2" title="Creative profile">
            <FactList
              rows={[
                ["Display name", props.creative.displayName],
                ["Username", `@${props.creative.username}`],
                ["Title", props.creative.professionalTitle],
                [
                  "Availability",
                  <StatusBadge key="a" status={availabilityLabel(props.creative.availability)} />,
                ],
              ]}
            />
          </Panel>
        )}

        {props.creative && (
          <Panel id="subscription" headingLevel="h2" title="Subscription">
            {props.subscription ? (
              <FactList
                rows={[
                  [
                    "Status",
                    <StatusBadge
                      key="s"
                      status={subscriptionStatusLabel(props.subscription.status)}
                    />,
                  ],
                  ["Capacity", `${props.subscription.publishedServiceLimit} Services`],
                  [
                    "Market",
                    props.subscription.market === "NG"
                      ? "Nigeria (₦)"
                      : props.subscription.market === "INTL"
                        ? "International ($)"
                        : "Not chosen",
                  ],
                  [
                    "Renews",
                    props.subscription.currentPeriodEnd
                      ? formatDate(props.subscription.currentPeriodEnd)
                      : "Not applicable",
                  ],
                ]}
              />
            ) : (
              <p className="text-body-sm text-foreground-secondary">
                No subscription record. One free Service applies.
              </p>
            )}
          </Panel>
        )}

        {props.creative && (
          <Panel id="services" headingLevel="h2" title={`Services (${services.length})`}>
            <RecordList
              items={services}
              empty="No Services yet."
              render={(s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <AdminLink href={`/admin/services/${s.id}`}>{s.name}</AdminLink>
                  <StatusBadge status={serviceStatusLabel(s.lifecycle, s.moderation)} />
                </li>
              )}
            />
          </Panel>
        )}

        <Panel
          id="requests"
          headingLevel="h2"
          title="Requests"
          description="Read-only. Admins can't act on a Request for either person."
        >
          {props.creative && (
            <div className="flex flex-col gap-2">
              <h3 className="text-label text-foreground-secondary">
                Received as a Creative ({props.requests.asCreative.length})
              </h3>
              <RecordList
                items={props.requests.asCreative}
                empty="None."
                render={(r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <AdminLink href={`/admin/requests/${r.id}`}>
                      {r.title} · {r.reference}
                    </AdminLink>
                    <StatusBadge
                      status={creativeRequestLabel({
                        status: r.status,
                        awaitingClientReason: r.awaitingClientReason,
                      })}
                    />
                  </li>
                )}
              />
            </div>
          )}
          <div className="flex flex-col gap-2">
            <h3 className="text-label text-foreground-secondary">
              Sent as a Client ({props.requests.asClient.length})
            </h3>
            <RecordList
              items={props.requests.asClient}
              empty="None."
              render={(r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <AdminLink href={`/admin/requests/${r.id}`}>
                    {r.title} · {r.reference}
                  </AdminLink>
                  <StatusBadge
                    status={clientRequestLabel({
                      status: r.status,
                      awaitingClientReason: r.awaitingClientReason,
                    })}
                  />
                </li>
              )}
            />
          </div>
        </Panel>

        <Panel id="projects" headingLevel="h2" title="Projects">
          <RecordList
            items={[...props.projects.asCreative, ...props.projects.asClient]}
            empty="No Projects."
            render={(p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <AdminLink href={`/admin/projects/${p.id}`}>
                  {p.title} · {p.creativeId === user.id ? "as Creative" : "as Client"}
                </AdminLink>
                <StatusBadge status={projectStatusLabel(p.status)} />
              </li>
            )}
          />
        </Panel>

        <Panel id="moderation" headingLevel="h2" title="Moderation">
          <AuditList
            events={audit.filter(isModerationEvent)}
            names={props.names}
            empty="No moderation actions on this account."
          />
        </Panel>

        <Panel id="audit" headingLevel="h2" title="Audit history">
          <AuditList events={audit} names={props.names} />
        </Panel>
      </div>

      <ReasonDialog
        open={dialog === "SUSPEND"}
        title={`Suspend ${user.fullName}?`}
        description={`${props.creative ? `${first}'s Services stop accepting new Requests. ` : ""}Existing Requests and Projects keep their status, and Start Project is blocked while the suspension lasts.`}
        confirm="Suspend account"
        destructive
        onClose={() => setDialog(null)}
        onConfirm={(reason) => run("SUSPEND", reason)}
      />
      <ReasonDialog
        open={dialog === "RESTORE"}
        title={deleting ? `Cancel ${user.fullName}'s deletion?` : `Restore ${user.fullName}?`}
        description={
          deleting
            ? "The account becomes Active again (or goes back to verifying) and they can sign in. Paid capacity, the saved card and drafts were already removed and don't come back."
            : "The account becomes Active. Services and the subscription are checked again by their own rules; nothing is republished automatically."
        }
        confirm={deleting ? "Cancel deletion" : "Restore account"}
        destructive={false}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => run("RESTORE", reason)}
      />
    </PageContainer>
  );
}
