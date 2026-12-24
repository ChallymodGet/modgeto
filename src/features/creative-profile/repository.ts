import type { AccountStatus } from "@/lib/domain";
import type { CreativeProfile, PaymentMethod } from "@/types";

/**
 * A Creative as the public sees them: hidden while suspended or pending deletion.
 * The account status is all the public pages learn about the account.
 */
export type PublicCreative = { creative: CreativeProfile; accountStatus: AccountStatus };

export interface CreativeProfileRepository {
  /** Case-insensitive (PROF-003). */
  getByUsername(username: string): Promise<CreativeProfile | null>;
  /** For public pages. Case-insensitive; null when the profile must not be shown. */
  getPublicByUsername(username: string): Promise<PublicCreative | null>;
  getByUserId(userId: string): Promise<CreativeProfile | null>;
  /**
   * Where an old public link now lives after a username (D-047) or Service
   * link (D-070) change, or null when nothing moved.
   */
  findMoved(
    username: string,
    slug?: string,
  ): Promise<{ username: string; slug: string | null } | null>;
  /** Private: only for the owner, or a Client at the payment stage (PAY-003). */
  listPaymentMethods(creativeId: string): Promise<PaymentMethod[]>;
}
