import type { PaymentMethod, Request, RequestDetail } from "@/types";

export interface RequestRepository {
  /** Newest first. */
  listForCreative(creativeId: string): Promise<Request[]>;
  /** Newest first. */
  listForClient(clientId: string): Promise<Request[]>;
  getDetail(requestId: string): Promise<RequestDetail | null>;
  /**
   * Payment instructions for the signed-in Client of this Request (PAY-003):
   * the active methods its Service offers, only while the stored Request is at
   * the payment stage. Empty otherwise.
   */
  paymentMethodsForClient(requestId: string): Promise<PaymentMethod[]>;
}
