export type CheckoutStatus = "held" | "price_changed" | "payment_pending" | "failed" | "expired" | "completed";

/**
 * Prototype checkout hold shared between the web and mobile surfaces.
 *
 * fanId is an unauthenticated demo identity rather than a real account, and
 * version is the optimistic-concurrency token used to reject stale mutations.
 */
export interface CheckoutSession {
  id: string;
  fanId: string | null;
  listingId: string;
  quantity: number;
  status: CheckoutStatus;
  priceAtCreationCents: number;
  currentPriceCents: number;
  createdAt: string;
  expiresAt: string;
  version: number;
  lastSurface: "web" | "mobile";
  history: Array<{ at: string; event: string }>;
}
