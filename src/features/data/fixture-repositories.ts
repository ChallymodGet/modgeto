/** In-memory repositories over the fixtures. Replaced by Supabase in Phase 8. */
import * as data from "@/lib/fixtures";
import { sampleInsights } from "@/lib/fixtures/insights";
import type { Repositories } from "./index";
import { isPubliclyVisible } from "@/features/services/model";
import { byDisplayOrder } from "@/lib/collections";

/** Callers get copies, so a screen can never mutate shared fixture data. */
const copy = <T>(value: T): T => structuredClone(value);
const newestFirst = <T extends { submittedAt?: string; createdAt?: string; occurredAt?: string }>(
  a: T,
  b: T,
) =>
  (b.submittedAt ?? b.createdAt ?? b.occurredAt ?? "").localeCompare(
    a.submittedAt ?? a.createdAt ?? a.occurredAt ?? "",
  );

const requests = () => data.requestDetails.map((d) => d.request);

export const fixtureRepositories: Repositories = {
  users: {
    async getById(userId) {
      return copy(data.users.find((u) => u.id === userId) ?? null);
    },
    async namesFor(userIds) {
      return Object.fromEntries(
        data.users
          .filter((u) => userIds.includes(u.id))
          .map((u) => [
            u.id,
            {
              fullName: u.fullName,
              displayName: data.creatives.find((c) => c.userId === u.id)?.displayName ?? null,
            },
          ]),
      );
    },
    async emailPreferences() {
      // Sample data keeps the switches in this browser (simulated-account.ts).
      return {};
    },
  },

  creatives: {
    async getByUsername(username) {
      const normalized = username.trim().toLowerCase();
      return copy(data.creatives.find((c) => c.username === normalized) ?? null);
    },
    async getPublicByUsername(username) {
      const normalized = username.trim().toLowerCase();
      const creative = data.creatives.find((c) => c.username === normalized);
      const user = creative && data.users.find((u) => u.id === creative.userId);
      if (!creative || !user) return null;
      if (user.accountStatus === "SUSPENDED" || user.accountStatus === "DELETION_PENDING") {
        return null;
      }
      return copy({ creative, accountStatus: user.accountStatus });
    },
    async getByUserId(userId) {
      return copy(data.creatives.find((c) => c.userId === userId) ?? null);
    },
    // The sample data has no changed links.
    async findMoved() {
      return null;
    },
    async listPaymentMethods(creativeId) {
      return copy(data.paymentMethods.filter((m) => m.creativeId === creativeId));
    },
  },

  services: {
    async listByCreative(creativeId) {
      return copy(data.services.filter((s) => s.creativeId === creativeId).sort(byDisplayOrder));
    },
    async listPublicByCreative(creativeId) {
      return copy(
        data.services
          .filter((s) => s.creativeId === creativeId && isPubliclyVisible(s))
          .sort(byDisplayOrder),
      );
    },
    async getBySlug(creativeId, slug) {
      return copy(
        data.services.find((s) => s.creativeId === creativeId && s.slug === slug) ?? null,
      );
    },
    async getById(serviceId) {
      return copy(data.services.find((s) => s.id === serviceId) ?? null);
    },
    async getForBuilder(creativeId, serviceId) {
      const live = data.services.find((s) => s.id === serviceId && s.creativeId === creativeId);
      return live ? { live: copy(live), workingCopy: null } : null;
    },
    async listCategories() {
      return copy(data.categories.filter((c) => c.active).sort(byDisplayOrder));
    },
  },

  requests: {
    async listForCreative(creativeId) {
      return copy(
        requests()
          .filter((r) => r.creativeId === creativeId)
          .sort(newestFirst),
      );
    },
    async listForClient(clientId) {
      return copy(
        requests()
          .filter((r) => r.clientId === clientId)
          .sort(newestFirst),
      );
    },
    async getDetail(requestId) {
      return copy(data.requestDetails.find((d) => d.request.id === requestId) ?? null);
    },
    async paymentMethodsForClient(requestId) {
      // FIXTURE PHASE: progress made in the browser isn't visible to the server, so the
      // Service's methods are returned at any stage and the screen shows them only at the
      // payment stage. With Supabase the database decides from the stored status.
      const detail = data.requestDetails.find((d) => d.request.id === requestId);
      const service = data.services.find((s) => s.id === detail?.request.serviceId);
      if (!detail || !service) return [];
      return copy(
        data.paymentMethods.filter(
          (m) =>
            m.active &&
            m.creativeId === detail.request.creativeId &&
            service.paymentMethodIds.includes(m.id),
        ),
      );
    },
  },

  // The fixtures hold no files: sample uploads show as "Uploaded file".
  files: {
    async describe() {
      return {};
    },
  },

  projects: {
    async listForCreative(creativeId) {
      return copy(data.projects.filter((p) => p.creativeId === creativeId));
    },
    async listForClient(clientId) {
      return copy(data.projects.filter((p) => p.clientId === clientId));
    },
    async getById(projectId) {
      return copy(data.projects.find((p) => p.id === projectId) ?? null);
    },
  },

  subscriptions: {
    async getForCreative(creativeId) {
      return copy(data.subscriptions.find((s) => s.creativeId === creativeId) ?? null);
    },
    async listCapacityPrices(at = data.FIXTURE_NOW) {
      const iso = at.toISOString();
      return copy(
        data.capacityPrices.filter(
          (p) => p.effectiveFrom <= iso && (p.effectiveUntil === null || p.effectiveUntil > iso),
        ),
      );
    },
    async listBillingEvents(subscriptionId) {
      return copy(
        data.billingEvents.filter((e) => e.subscriptionId === subscriptionId).sort(newestFirst),
      );
    },
    // Sample data has no Paystack checkouts: the screen simulates them (D-065).
    async getCheckout() {
      return null;
    },
  },

  notifications: {
    async listForUser(userId) {
      return copy(data.notifications.filter((n) => n.userId === userId).sort(newestFirst));
    },
    async unreadCount(userId) {
      return data.notifications.filter((n) => n.userId === userId && n.readAt === null).length;
    },
  },

  admin: {
    async isAdmin(userId) {
      return data.adminUsers.some((a) => a.userId === userId);
    },
    async listUsers() {
      return copy(data.users);
    },
    async listServices() {
      return copy(data.services);
    },
    async listCategories() {
      return copy([...data.categories].sort(byDisplayOrder));
    },
    async listRequests() {
      return copy(requests().sort(newestFirst));
    },
    async listProjects() {
      return copy([...data.projects].sort((a, b) => b.startedAt.localeCompare(a.startedAt)));
    },
    async listSubscriptions() {
      return copy(data.subscriptions);
    },
    async listBillingEvents() {
      return copy([...data.billingEvents].sort(newestFirst));
    },
    async listCapacityPriceRecords() {
      return copy(data.capacityPrices);
    },
    async listAuditEvents() {
      return copy([...data.auditEvents].sort(newestFirst));
    },
    async getInsights(days) {
      return sampleInsights(days);
    },
  },
};
