import {
  acknowledgePriceChange,
  completeCheckoutSession,
  createCheckoutSession,
  resumeCheckoutSession,
  simulateCheckoutEvent,
} from "./state-machine";
import { inventoryService } from "./services";
import { clearCheckoutSessionsForTest } from "./store";

describe("checkout state machine", () => {
  beforeEach(() => {
    clearCheckoutSessionsForTest();
    inventoryService.clearPriceOverridesForTest();
  });

  it("creates a held session with version 1 and matching price fields", () => {
    const session = createCheckoutSession({
      listingId: "listing-1",
      quantity: 2,
      surface: "web",
    });

    expect(session.status).toBe("held");
    expect(session.version).toBe(1);
    expect(session.priceAtCreationCents).toBe(session.currentPriceCents);
  });

  it("resumes the same session from another surface and updates lastSurface", () => {
    const created = createCheckoutSession({
      listingId: "listing-1",
      quantity: 2,
      surface: "web",
    });

    const resumed = resumeCheckoutSession(created.id, "mobile");

    expect(resumed).toMatchObject({
      id: created.id,
      listingId: created.listingId,
      quantity: created.quantity,
      status: created.status,
      priceAtCreationCents: created.priceAtCreationCents,
      currentPriceCents: created.currentPriceCents,
      createdAt: created.createdAt,
      expiresAt: created.expiresAt,
      lastSurface: "mobile",
    });
    expect(resumed?.version).toBe(created.version + 1);
  });

  it("simulates, acknowledges, and rejects stale acknowledgement for a price change", () => {
    const created = createCheckoutSession({
      listingId: "listing-1",
      quantity: 2,
      surface: "web",
    });

    const changed = simulateCheckoutEvent(created.id, "price_change");

    expect(changed?.status).toBe("price_changed");
    expect(changed?.currentPriceCents).not.toBe(created.currentPriceCents);

    const acknowledged = acknowledgePriceChange(created.id, changed!.version);

    expect(acknowledged.ok).toBe(true);
    if (!acknowledged.ok) {
      throw new Error("expected acknowledgement to succeed");
    }

    expect(acknowledged.session.status).toBe("held");
    expect(acknowledged.session.priceAtCreationCents).toBe(acknowledged.session.currentPriceCents);

    const staleAcknowledgement = acknowledgePriceChange(created.id, changed!.version);

    expect(staleAcknowledgement).toEqual({ ok: false, error: "version_conflict" });
  });

  it("rejects completion after expiration", () => {
    const created = createCheckoutSession({
      listingId: "listing-1",
      quantity: 2,
      surface: "web",
    });

    const expired = simulateCheckoutEvent(created.id, "expire");
    const completed = completeCheckoutSession(created.id, expired!.version);

    expect(expired?.status).toBe("expired");
    expect(completed).toEqual({ ok: false, error: "expired" });
  });

  it("prevents duplicate order completion with the same starting version", () => {
    const created = createCheckoutSession({
      listingId: "listing-1",
      quantity: 2,
      surface: "web",
    });

    const firstCompletion = completeCheckoutSession(created.id, created.version);
    const secondCompletion = completeCheckoutSession(created.id, created.version);

    expect(firstCompletion.ok).toBe(true);
    if (!firstCompletion.ok) {
      throw new Error("expected first completion to succeed");
    }

    expect(firstCompletion.session.status).toBe("completed");
    expect(secondCompletion).toEqual({ ok: false, error: "already_completed" });
  });

  it("simulates payment pending and failed states and rejects completion in both", () => {
    const created = createCheckoutSession({
      listingId: "listing-1",
      quantity: 2,
      surface: "web",
    });

    const pending = simulateCheckoutEvent(created.id, "payment_pending");
    const pendingCompletion = completeCheckoutSession(created.id, pending!.version);
    const failed = simulateCheckoutEvent(created.id, "payment_failed");
    const failedCompletion = completeCheckoutSession(created.id, failed!.version);

    expect(pending?.status).toBe("payment_pending");
    expect(pendingCompletion).toEqual({ ok: false, error: "payment_pending" });
    expect(failed?.status).toBe("failed");
    expect(failedCompletion).toEqual({ ok: false, error: "failed" });
  });
});
