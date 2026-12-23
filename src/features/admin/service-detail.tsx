"use client";

/**
 * Admin Service Detail (docs/04 §28, docs/05 §27, docs/06 §78). Read-only
 * view of the Creative's Service with one Admin action: disable or restore
 * it, with a reason, confirmation and audit event. Admins never edit the
 * Service itself. Moderation is an overlay, so the Creative's own state is
 * kept and shown separately (docs/03 §14).
 */
import { ExternalLink, RotateCcw, ShieldOff } from "lucide-react";
import { useState } from "react";
import { PageContainer, PageHeader, Panel } from "@/components/layout/page";
import { Button, ButtonLink } from "@/components/ui/button";
import { FactList } from "@/components/ui/fact-list";
import { StatusBadge } from "@/components/ui/status-badge";
import { SAVE_FAILED, toast } from "@/components/ui/toast";
import { creativeRequestLabel, serviceStatusLabel } from "@/lib/domain";
import { newId } from "@/lib/id";
import { formatDate } from "@/lib/format";
import type { AuditEvent, CreativeProfile, Request, Service, ServiceCategory } from "@/types";
import { AdminLink, AuditList, ReasonDialog } from "./admin-parts";
import { PRICING_MODE_WORDS, applyModerationCommand } from "./services-model";
import {
  saveModerationResult,
  useCategories,
  useMergedAudit,
  useModeratedServices,
} from "./simulated-admin";
import { type AdminActionResult, setServiceModerationAction } from "./admin-actions";
import { useRealData } from "@/features/data/data-mode";
import { useRouter } from "next/navigation";

const LIFECYCLE_WORDS: Record<Service["lifecycle"], string> = {
  DRAFT: "Draft",
  PUBLISHED: "Published",
  UNAVAILABLE: "Unavailable",
  SUBSCRIPTION_INACTIVE: "Subscription inactive",
  ARCHIVED: "Archived",
};

export function AdminServiceDetail(props: {
  adminId: string;
  service: Service;
  creative: CreativeProfile | null;
  categories: ServiceCategory[];
  requests: Request[];
  audit: AuditEvent[];
  names: Record<string, string>;
}) {
  const [service] = useModeratedServices([props.service]);
  const categories = useCategories(props.categories);
  const audit = useMergedAudit(props.audit).filter((e) => e.entityId === service.id);
  const [dialog, setDialog] = useState<"DISABLE" | "RESTORE" | null>(null);
  const disabled = service.moderation === "PLATFORM_DISABLED";
  const creativeName = props.names[service.creativeId] ?? "Unknown Creative";
  const firstName = creativeName.split(" ")[0];
  const takesRequests = service.lifecycle === "PUBLISHED" && !disabled;

  const real = useRealData();
  const router = useRouter();
  const run = async (type: "DISABLE" | "RESTORE", reason: string): Promise<boolean> => {
    if (real) {
      // The server checks the Admin and the rules, and records the audit event.
      const saved = await setServiceModerationAction({ serviceId: service.id, type, reason }).catch(
        (): AdminActionResult => ({ ok: false, message: SAVE_FAILED }),
      );
      if (!saved.ok) {
        toast.error(saved.message);
        return false;
      }
      setDialog(null);
      toast.success(
        type === "DISABLE" ? `${service.name} is disabled.` : `${service.name} is restored.`,
      );
      router.refresh();
      return true;
    }
    const result = applyModerationCommand(
      service,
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
    if (!saveModerationResult(result.value)) {
      toast.error(SAVE_FAILED);
      return false;
    }
    setDialog(null);
    toast.success(
      type === "DISABLE" ? `${service.name} is disabled.` : `${service.name} is restored.`,
    );
    return true;
  };

  return (
    <PageContainer>
      <PageHeader
        title={service.name}
        eyebrow={`By ${creativeName}`}
        back={{ href: "/admin/services", label: "Services" }}
        status={<StatusBadge status={serviceStatusLabel(service.lifecycle, service.moderation)} />}
        actions={
          <>
            {props.creative && (
              <ButtonLink
                href={`/${props.creative.username}/${service.slug}`}
                variant="secondary"
                target="_blank"
                rel="noopener"
              >
                Open public page
                <ExternalLink aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </ButtonLink>
            )}
            {disabled ? (
              <Button variant="secondary" onClick={() => setDialog("RESTORE")}>
                <RotateCcw aria-hidden="true" />
                Restore Service
              </Button>
            ) : (
              <Button variant="destructive" onClick={() => setDialog("DISABLE")}>
                <ShieldOff aria-hidden="true" />
                Disable Service
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-col gap-6">
        <Panel id="status" headingLevel="h2" title="Status">
          <FactList
            rows={[
              ["Creative's setting", LIFECYCLE_WORDS[service.lifecycle]],
              ["Platform", disabled ? "Disabled by the platform" : "No restriction"],
              ["New Requests", takesRequests ? "Accepted" : "Not accepted"],
              [
                "Published",
                service.publishedAt ? formatDate(service.publishedAt) : "Never published",
              ],
            ]}
          />
          {disabled && (
            <p className="text-body-sm text-foreground-secondary">
              Existing Requests for this Service continue. Restoring lifts the platform restriction
              only; {firstName}&apos;s own setting decides whether it takes Requests again.
            </p>
          )}
        </Panel>

        <Panel id="overview" headingLevel="h2" title="Overview">
          <FactList
            rows={[
              [
                "Creative",
                <AdminLink key="c" href={`/admin/users/${service.creativeId}`}>
                  {creativeName}
                </AdminLink>,
              ],
              ["Category", categories.find((c) => c.id === service.categoryId)?.name ?? "None"],
              ["Pricing", PRICING_MODE_WORDS[service.pricingMode]],
              ["Updated", formatDate(service.updatedAt)],
            ]}
          />
          <p className="text-body-sm text-foreground">{service.shortDescription}</p>
        </Panel>

        <Panel id="offer" headingLevel="h2" title="What's offered">
          {service.packages.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="text-label text-foreground-secondary">Packages</h3>
              <p className="text-body-sm text-foreground">
                {service.packages.map((p) => p.name).join(", ")}
              </p>
            </div>
          )}
          <div className="flex flex-col gap-1">
            <h3 className="text-label text-foreground-secondary">Deliverables</h3>
            {service.deliverables.length > 0 ? (
              <ul className="list-disc pl-5 text-body-sm text-foreground">
                {/* Package-specific deliverables can share a name; list each once. */}
                {[...new Set(service.deliverables.map((d) => d.name))].map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
            ) : (
              <p className="text-body-sm text-foreground-secondary">None listed.</p>
            )}
          </div>
        </Panel>

        <Panel
          id="requests"
          headingLevel="h2"
          title={`Requests (${props.requests.length})`}
          description="Read-only. Admins can't act on a Request for either person."
        >
          {props.requests.length === 0 ? (
            <p className="text-body-sm text-foreground-secondary">No Requests for this Service.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {props.requests.map((r) => (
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
              ))}
            </ul>
          )}
        </Panel>

        <Panel id="moderation" headingLevel="h2" title="Moderation history">
          <AuditList
            events={audit}
            names={props.names}
            empty="No moderation actions on this Service."
          />
        </Panel>
      </div>

      <ReasonDialog
        open={dialog === "DISABLE"}
        title={`Disable ${service.name}?`}
        description={`It stops accepting new Requests and its public page shows it as unavailable, without giving a reason. Existing Requests continue. ${firstName} keeps their own settings.`}
        confirm="Disable Service"
        destructive
        onClose={() => setDialog(null)}
        onConfirm={(reason) => run("DISABLE", reason)}
      />
      <ReasonDialog
        open={dialog === "RESTORE"}
        title={`Restore ${service.name}?`}
        description={`The platform restriction is lifted. ${firstName}'s own setting and subscription capacity still decide whether it takes Requests.`}
        confirm="Restore Service"
        destructive={false}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => run("RESTORE", reason)}
      />
    </PageContainer>
  );
}
