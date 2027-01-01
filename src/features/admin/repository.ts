import type {
  AuditEvent,
  CapacityPriceRecord,
  Project,
  Request,
  Service,
  ServiceCategory,
  Subscription,
  SubscriptionBillingEvent,
  User,
} from "@/types";
import type { InsightPeriod, InsightsData } from "./insights-model";

/** Read-only operational views; Admins never act for participants (docs/04 §29). */
export interface AdminRepository {
  isAdmin(userId: string): Promise<boolean>;
  listUsers(): Promise<User[]>;
  listServices(): Promise<Service[]>;
  /** Every category, including disabled ones, in display order. */
  listCategories(): Promise<ServiceCategory[]>;
  listRequests(): Promise<Request[]>;
  /** Newest started first. */
  listProjects(): Promise<Project[]>;
  listSubscriptions(): Promise<Subscription[]>;
  /** Every Paystack billing event, newest first. Platform billing only. */
  listBillingEvents(): Promise<SubscriptionBillingEvent[]>;
  /** Every capacity price row, past and current (effective-dated, D-046). */
  listCapacityPriceRecords(): Promise<CapacityPriceRecord[]>;
  /** Newest first. */
  listAuditEvents(): Promise<AuditEvent[]>;
  /** Totals, funnels, metrics and system health for the period (D-081). */
  getInsights(days: InsightPeriod): Promise<InsightsData>;
}
