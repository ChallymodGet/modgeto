/**
 * Server-side loading for Admin screens. Every loader checks the viewer is an
 * Admin itself (8e-2e), as well as the Admin layout (D-019), and with real
 * accounts the database returns everyone's rows only to Admins. Read-only:
 * Admin views never load participant actions (docs/04 §29).
 */
import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getAdminViewer } from "@/features/auth/viewer";
import { repositories } from "@/features/data";
import { usedCapacity } from "@/lib/domain";
import type { CreativeProfile } from "@/types";
import type { InsightPeriod } from "./insights-model";
import type { UserRow } from "./model";
import type { SubscriptionRow } from "./subscriptions-model";

/** Once per request: anyone who isn't an Admin gets Not Found. */
const requireAdmin = cache(async () => {
  const viewer = await getAdminViewer();
  if (!viewer.isAdmin) notFound();
});

export async function loadUserRows(): Promise<UserRow[]> {
  await requireAdmin();
  const users = await repositories.admin.listUsers();
  return Promise.all(
    users.map(async (user) => {
      const [creative, isAdmin, clientRequests] = await Promise.all([
        repositories.creatives.getByUserId(user.id),
        repositories.admin.isAdmin(user.id),
        repositories.requests.listForClient(user.id),
      ]);
      return { user, creative, isAdmin, hasClientRequests: clientRequests.length > 0 };
    }),
  );
}

/** Everyone's display name for audit and record views: Creative name if they have one. */
function namesOf(rows: UserRow[]): Record<string, string> {
  return Object.fromEntries(
    rows.map((r) => [r.user.id, r.creative?.displayName ?? r.user.fullName]),
  );
}

async function loadNames(): Promise<Record<string, string>> {
  return namesOf(await loadUserRows());
}

export async function loadOverview() {
  await requireAdmin();
  const [rows, services, requests, projects, subscriptions, audit] = await Promise.all([
    loadUserRows(),
    repositories.admin.listServices(),
    repositories.admin.listRequests(),
    repositories.admin.listProjects(),
    repositories.admin.listSubscriptions(),
    repositories.admin.listAuditEvents(),
  ]);
  return {
    users: rows.map((r) => r.user),
    creativeIds: rows.filter((r) => r.creative).map((r) => r.user.id),
    services,
    requests,
    activeProjects: projects.filter((p) => p.status === "ACTIVE").length,
    subscriptions,
    audit,
    names: namesOf(rows),
  };
}

export async function loadUserDetail(userId: string) {
  await requireAdmin();
  const user = (await repositories.admin.listUsers()).find((u) => u.id === userId) ?? null;
  if (!user) return null;
  const [creative, isAdmin, asClient, asCreative, projectsAsClient, projectsAsCreative, audit] =
    await Promise.all([
      repositories.creatives.getByUserId(userId),
      repositories.admin.isAdmin(userId),
      repositories.requests.listForClient(userId),
      repositories.requests.listForCreative(userId),
      repositories.projects.listForClient(userId),
      repositories.projects.listForCreative(userId),
      repositories.admin.listAuditEvents(),
    ]);
  const [subscription, services] = creative
    ? await Promise.all([
        repositories.subscriptions.getForCreative(userId),
        repositories.services.listByCreative(userId),
      ])
    : [null, []];
  return {
    user,
    creative: creative as CreativeProfile | null,
    isAdmin,
    subscription,
    services,
    requests: { asClient, asCreative },
    projects: { asClient: projectsAsClient, asCreative: projectsAsCreative },
    audit: audit.filter((e) => e.entityId === userId || e.actorUserId === userId),
    names: await loadNames(),
  };
}

export async function loadModeration() {
  await requireAdmin();
  const [users, services, audit, names] = await Promise.all([
    repositories.admin.listUsers(),
    repositories.admin.listServices(),
    repositories.admin.listAuditEvents(),
    loadNames(),
  ]);
  return { users, services, audit, names };
}

export async function loadServices() {
  await requireAdmin();
  const [services, categories, names] = await Promise.all([
    repositories.admin.listServices(),
    repositories.admin.listCategories(),
    loadNames(),
  ]);
  return { services, categories, names };
}

export async function loadServiceDetail(serviceId: string) {
  await requireAdmin();
  const service = (await repositories.admin.listServices()).find((s) => s.id === serviceId);
  if (!service) return null;
  const [creative, categories, requests, audit, names] = await Promise.all([
    repositories.creatives.getByUserId(service.creativeId),
    repositories.admin.listCategories(),
    repositories.admin.listRequests(),
    repositories.admin.listAuditEvents(),
    loadNames(),
  ]);
  return {
    service,
    creative,
    categories,
    requests: requests.filter((r) => r.serviceId === serviceId),
    audit: audit.filter((e) => e.entityId === serviceId),
    names,
  };
}

export async function loadCategories() {
  await requireAdmin();
  const [categories, services] = await Promise.all([
    repositories.admin.listCategories(),
    repositories.admin.listServices(),
  ]);
  const usage: Record<string, number> = {};
  for (const s of services) if (s.categoryId) usage[s.categoryId] = (usage[s.categoryId] ?? 0) + 1;
  return { categories, usage };
}

export async function loadRequests() {
  await requireAdmin();
  const [requests, names] = await Promise.all([repositories.admin.listRequests(), loadNames()]);
  return { requests, names };
}

export async function loadRequestDetail(requestId: string) {
  await requireAdmin();
  const detail = await repositories.requests.getDetail(requestId);
  if (!detail) return null;
  const [audit, names] = await Promise.all([repositories.admin.listAuditEvents(), loadNames()]);
  return {
    detail,
    audit: audit.filter((e) => e.entityId === requestId),
    names,
  };
}

export async function loadProjects() {
  await requireAdmin();
  const [projects, names] = await Promise.all([repositories.admin.listProjects(), loadNames()]);
  return { projects, names };
}

/**
 * The repository's copy may be null for a Project started in this browser
 * during the fixture phase; the screen resolves it from the simulated store.
 */
export async function loadProjectDetail(projectId: string) {
  await requireAdmin();
  const [project, requests, audit, names] = await Promise.all([
    repositories.projects.getById(projectId),
    repositories.admin.listRequests(),
    repositories.admin.listAuditEvents(),
    loadNames(),
  ]);
  return {
    project,
    requests: Object.fromEntries(
      requests.map((r) => [r.id, { reference: r.reference, submittedAt: r.submittedAt }]),
    ),
    audit: audit.filter((e) => e.entityId === projectId),
    names,
  };
}

/** One row per Creative subscription with the facts docs/05 §30 asks for. */
export async function loadSubscriptions(): Promise<{ rows: SubscriptionRow[] }> {
  await requireAdmin();
  const [subscriptions, users, services] = await Promise.all([
    repositories.admin.listSubscriptions(),
    repositories.admin.listUsers(),
    repositories.admin.listServices(),
  ]);
  const rows = await Promise.all(
    subscriptions.map(async (subscription) => {
      const creative = await repositories.creatives.getByUserId(subscription.creativeId);
      const user = users.find((u) => u.id === subscription.creativeId);
      return {
        subscription,
        name: creative?.displayName ?? user?.fullName ?? "Unknown Creative",
        username: creative?.username ?? null,
        email: user?.email ?? "",
        servicesUsed: usedCapacity(
          services.filter((s) => s.creativeId === subscription.creativeId),
        ),
      };
    }),
  );
  return { rows };
}

export async function loadSubscriptionDetail(subscriptionId: string) {
  await requireAdmin();
  const subscription = (await repositories.admin.listSubscriptions()).find(
    (s) => s.id === subscriptionId,
  );
  if (!subscription) return null;
  const [creative, services, events, audit, names] = await Promise.all([
    repositories.creatives.getByUserId(subscription.creativeId),
    repositories.services.listByCreative(subscription.creativeId),
    repositories.subscriptions.listBillingEvents(subscriptionId),
    repositories.admin.listAuditEvents(),
    loadNames(),
  ]);
  return {
    subscription,
    creative,
    services,
    events,
    audit: audit.filter((e) => e.entityId === subscriptionId),
    names,
  };
}

export async function loadBillingEvents() {
  await requireAdmin();
  const [events, subscriptions, names] = await Promise.all([
    repositories.admin.listBillingEvents(),
    repositories.admin.listSubscriptions(),
    loadNames(),
  ]);
  return {
    events,
    /** Subscription id to its Creative and billing market. */
    owners: Object.fromEntries(
      subscriptions.map((s) => [s.id, { creativeId: s.creativeId, market: s.market }]),
    ),
    names,
  };
}

export async function loadCapacityPricing() {
  await requireAdmin();
  return { records: await repositories.admin.listCapacityPriceRecords() };
}

/** All audit events, newest first, for the log and for event detail. */
export async function loadAudit() {
  await requireAdmin();
  const [audit, names, services, requests, projects, subscriptions] = await Promise.all([
    repositories.admin.listAuditEvents(),
    loadNames(),
    repositories.admin.listServices(),
    repositories.admin.listRequests(),
    repositories.admin.listProjects(),
    repositories.admin.listSubscriptions(),
  ]);
  /** Readable names for the records events touch, by id. */
  const records: Record<string, string> = {
    ...names,
    ...Object.fromEntries(services.map((x) => [x.id, x.name])),
    ...Object.fromEntries(requests.map((x) => [x.id, `${x.title} (${x.reference})`])),
    ...Object.fromEntries(projects.map((x) => [x.id, x.title])),
    ...Object.fromEntries(
      subscriptions.map((x) => [x.id, names[x.creativeId] ?? "Unknown Creative"]),
    ),
  };
  return { audit, names, records };
}

/** Admin Insights for the period (D-081): totals and ratios only. */
export async function loadInsights(days: InsightPeriod) {
  await requireAdmin();
  return repositories.admin.getInsights(days);
}
