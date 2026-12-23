import type { User } from "@/types";

export type ParticipantName = { fullName: string; displayName: string | null };

export interface UserRepository {
  getById(userId: string): Promise<User | null>;
  /**
   * Names of the people who share a Request with the signed-in person (and
   * their own): full name, and display name for Creatives. Never contact
   * details. People they don't share a Request with are left out.
   */
  namesFor(userIds: string[]): Promise<Record<string, ParticipantName>>;
  /** The person's own email switches (D-043): event id → on. Missing means on. */
  emailPreferences(userId: string): Promise<Record<string, boolean>>;
}
