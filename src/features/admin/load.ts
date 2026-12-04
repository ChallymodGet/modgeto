/**
 * Server-side loading for Admin screens. The Admin layout has already checked
 * `admin_users` (D-019) before any of this runs. Read-only: Admin views never
 * load participant actions (docs/04 §29).
 */
import "server-only";
import { repositories } from "@/features/data";
import type { CreativeProfile } from "@/types";
import type { UserRow } from "./model";

export async function loadUserRows(): Promise<UserRow[]> {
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
export async function loadNames(): Promise<Record<string, string>> {
  const rows = await loadUserRows();
  return Object.fromEntries(
    rows.map((r) => [r.user.id, r.creative?.displayName ?? r.user.fullName]),
  );
}

export async function loadOverview() {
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
    names: Object.fromEntries(
      rows.map((r) => [r.user.id, r.creative?.displayName ?? r.user.fullName]),
    ),
  };
}

export async function loadUserDetail(userId: string) {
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
  const [users, services, audit, names] = await Promise.all([
    repositories.admin.listUsers(),
    repositories.admin.listServices(),
    repositories.admin.listAuditEvents(),
    loadNames(),
  ]);
  return { users, services, audit, names };
}

export async function loadServices() {
  const [services, categories, names] = await Promise.all([
    repositories.admin.listServices(),
    repositories.admin.listCategories(),
    loadNames(),
  ]);
  return { services, categories, names };
}

export async function loadServiceDetail(serviceId: string) {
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
  const [categories, services] = await Promise.all([
    repositories.admin.listCategories(),
    repositories.admin.listServices(),
  ]);
  const usage: Record<string, number> = {};
  for (const s of services) if (s.categoryId) usage[s.categoryId] = (usage[s.categoryId] ?? 0) + 1;
  return { categories, usage };
}
