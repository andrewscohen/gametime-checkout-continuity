export type CheckoutStatus = "held" | "price_changed" | "payment_pending" | "failed" | "expired" | "completed";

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
