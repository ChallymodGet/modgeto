/**
 * The single data-access entry point for screens and Server Actions.
 * Fixtures by default. DATA_SOURCE=supabase reads public pages from Supabase
 * (Phase 8e-1); the rest moves over with sign-in (Phase 9, 8e-2). Same
 * interfaces either way (D-022).
 */
import "server-only";
import type { AdminRepository } from "@/features/admin/repository";
import type { UserRepository } from "@/features/auth/repository";
import type { CreativeProfileRepository } from "@/features/creative-profile/repository";
import type { FileRepository } from "@/features/files/repository";
import type { NotificationRepository } from "@/features/notifications/repository";
import type { ProjectRepository } from "@/features/projects/repository";
import type { RequestRepository } from "@/features/requests/repository";
import type { ServiceRepository } from "@/features/services/repository";
import type { SubscriptionRepository } from "@/features/subscriptions/repository";
import { fixtureRepositories } from "./fixture-repositories";
import { createSupabaseRepositories } from "./supabase-repositories";

export type Repositories = {
  users: UserRepository;
  creatives: CreativeProfileRepository;
  services: ServiceRepository;
  requests: RequestRepository;
  projects: ProjectRepository;
  subscriptions: SubscriptionRepository;
  notifications: NotificationRepository;
  admin: AdminRepository;
  files: FileRepository;
};

export const repositories: Repositories =
  process.env.DATA_SOURCE === "supabase" ? createSupabaseRepositories() : fixtureRepositories;
