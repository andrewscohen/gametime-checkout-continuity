import {
  acknowledgePriceChange,
  completeCheckoutSession,
  createCheckoutSession,
  resumeCheckoutSession,
  simulateCheckoutEvent,
} from "./state-machine";
import { inventoryService } from "./services";
import { clearCheckoutSessionsForTest, findActiveSessionByFanId, getSession } from "./store";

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
    expect(session.fanId).toBeNull();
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
    // The switch lands in history but must not bump the version -- see the
    // cross-surface completion test below for the race this prevents.
    expect(resumed?.version).toBe(created.version);
    expect(resumed?.history.at(-1)?.event).toBe("surface:mobile");
  });

  it("completes from a second surface even after the first surface polled again", () => {
    const created = createCheckoutSession({
      listingId: "listing-1",
      quantity: 1,
      surface: "web",
    });

    // Phone opens the resume link, then the web tab's background poll fires.
    const phoneView = resumeCheckoutSession(created.id, "mobile");
    const webPoll = resumeCheckoutSession(created.id, "web");

    expect(phoneView?.version).toBe(created.version);
    expect(webPoll?.version).toBe(created.version);

    // The phone completes with the version it last saw. Before surface
    // switches stopped bumping the version, this returned version_conflict
    // even though nothing fan-meaningful had changed.
    const completed = completeCheckoutSession(created.id, phoneView!.version);

    expect(completed.ok).toBe(true);
    if (!completed.ok) {
      throw new Error("expected cross-surface completion to succeed");
    }

    expect(completed.session.status).toBe("completed");
  });

  it("simulates, acknowledges, and rejects stale acknowledgement for a price change", () => {
    const created = createCheckoutSession({
      listingId: "listing-1",
      quantity: 2,
      surface: "web",
    });

    const changed = simulateCheckoutEvent(created.id, "price_change");

    expect(changed.ok).toBe(true);
    if (!changed.ok) {
      throw new Error("expected price change simulation to succeed");
    }

    expect(changed.session.status).toBe("price_changed");
    expect(changed.session.currentPriceCents).not.toBe(created.currentPriceCents);

    const acknowledged = acknowledgePriceChange(created.id, changed.session.version);

    expect(acknowledged.ok).toBe(true);
    if (!acknowledged.ok) {
      throw new Error("expected acknowledgement to succeed");
    }

    expect(acknowledged.session.status).toBe("held");
    expect(acknowledged.session.priceAtCreationCents).toBe(acknowledged.session.currentPriceCents);

    const staleAcknowledgement = acknowledgePriceChange(created.id, changed.session.version);

    expect(staleAcknowledgement).toEqual({ ok: false, error: "version_conflict" });
  });

  it("rejects completion after expiration", () => {
    const created = createCheckoutSession({
      listingId: "listing-1",
      quantity: 2,
      surface: "web",
    });

    const expired = simulateCheckoutEvent(created.id, "expire");

    expect(expired.ok).toBe(true);
    if (!expired.ok) {
      throw new Error("expected expiration simulation to succeed");
    }

    const completed = completeCheckoutSession(created.id, expired.session.version);

    expect(expired.session.status).toBe("expired");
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

    expect(pending.ok).toBe(true);
    if (!pending.ok) {
      throw new Error("expected payment pending simulation to succeed");
    }

    const pendingCompletion = completeCheckoutSession(created.id, pending.session.version);
    const failed = simulateCheckoutEvent(created.id, "payment_failed");

    expect(failed.ok).toBe(true);
    if (!failed.ok) {
      throw new Error("expected payment failed simulation to succeed");
    }

    const failedCompletion = completeCheckoutSession(created.id, failed.session.version);

    expect(pending.session.status).toBe("payment_pending");
    expect(pendingCompletion).toEqual({ ok: false, error: "payment_pending" });
    expect(failed.session.status).toBe("failed");
    expect(failedCompletion).toEqual({ ok: false, error: "failed" });
  });

  it("resets a simulated price change back to held with fresh matching price fields", () => {
    const created = createCheckoutSession({
      listingId: "listing-1",
      quantity: 2,
      surface: "web",
    });

    const changed = simulateCheckoutEvent(created.id, "price_change");

    expect(changed.ok).toBe(true);
    if (!changed.ok) {
      throw new Error("expected price change simulation to succeed");
    }

    expect(changed.session.status).toBe("price_changed");
    expect(changed.session.currentPriceCents).not.toBe(changed.session.priceAtCreationCents);

    const reset = simulateCheckoutEvent(created.id, "reset");

    expect(reset.ok).toBe(true);
    if (!reset.ok) {
      throw new Error("expected reset simulation to succeed");
    }

    expect(reset.session.status).toBe("held");
    expect(reset.session.currentPriceCents).toBe(reset.session.priceAtCreationCents);
    expect(reset.session.currentPriceCents).toBe(inventoryService.getCurrentPrice(created.listingId));
    expect(reset.session.history.at(-1)?.event).toBe("simulated_reset");
  });

  it.each(["expire", "price_change", "payment_pending", "payment_failed"] as const)(
    "rejects simulated %s on an expired session without changing it",
    (event) => {
      const created = createCheckoutSession({
        listingId: `listing-expired-${event}`,
        quantity: 1,
        surface: "web",
      });
      const expired = simulateCheckoutEvent(created.id, "expire");

      expect(expired.ok).toBe(true);
      if (!expired.ok) {
        throw new Error("expected expiration simulation to succeed");
      }

      const before = getSession(created.id);
      const result = simulateCheckoutEvent(created.id, event);
      const after = getSession(created.id);

      expect(result).toEqual({ ok: false, error: "expired" });
      expect(after).toEqual(before);
    },
  );

  it("resets a genuinely TTL-expired session back to held with a fresh hold window", () => {
    const createdAt = new Date("2026-01-01T00:00:00.000Z");
    const afterTtl = new Date("2026-01-01T00:11:00.000Z");
    const created = createCheckoutSession({
      listingId: "listing-expired-reset",
      quantity: 1,
      surface: "web",
      now: createdAt,
    });

    const expired = resumeCheckoutSession(created.id, "web", afterTtl);

    expect(expired?.status).toBe("expired");

    const reset = simulateCheckoutEvent(created.id, "reset", afterTtl);

    expect(reset.ok).toBe(true);
    if (!reset.ok) {
      throw new Error("expected reset simulation to succeed");
    }

    expect(reset.session.status).toBe("held");
    expect(reset.session.currentPriceCents).toBe(reset.session.priceAtCreationCents);
    expect(reset.session.history.at(-1)?.event).toBe("simulated_reset");

    // Without a fresh TTL the very next read would flip straight back to
    // expired, making the reset useless for a hold that expired naturally.
    const readBack = resumeCheckoutSession(created.id, "web", new Date("2026-01-01T00:11:30.000Z"));

    expect(readBack?.status).toBe("held");
  });

  it.each(["expire", "price_change", "payment_pending", "payment_failed", "reset"] as const)(
    "rejects simulated %s after completion without changing the session",
    (event) => {
      const created = createCheckoutSession({
        listingId: `listing-${event}`,
        quantity: 2,
        surface: "web",
      });
      const completed = completeCheckoutSession(created.id, created.version);

      expect(completed.ok).toBe(true);
      if (!completed.ok) {
        throw new Error("expected completion to succeed");
      }

      const before = getSession(created.id);
      const result = simulateCheckoutEvent(created.id, event);
      const after = getSession(created.id);

      expect(result).toEqual({ ok: false, error: "already_completed" });
      expect(after).toEqual(before);
      expect(after).toEqual(completed.session);
    },
  );

  it("finds the most recently active session for a fan id", () => {
    const older = createCheckoutSession({
      fanId: "fan-1",
      listingId: "listing-1",
      quantity: 1,
      surface: "web",
      now: new Date("2026-01-01T00:00:00.000Z"),
    });
    const newer = createCheckoutSession({
      fanId: "fan-1",
      listingId: "listing-2",
      quantity: 1,
      surface: "mobile",
      now: new Date("2026-01-01T00:01:00.000Z"),
    });

    createCheckoutSession({
      fanId: "fan-2",
      listingId: "listing-3",
      quantity: 1,
      surface: "web",
      now: new Date("2026-01-01T00:02:00.000Z"),
    });

    const found = findActiveSessionByFanId("fan-1");

    expect(found?.id).toBe(newer.id);
    expect(found?.id).not.toBe(older.id);
  });

  it("does not return a completed session as active for a fan id", () => {
    const created = createCheckoutSession({
      fanId: "fan-1",
      listingId: "listing-1",
      quantity: 1,
      surface: "web",
    });

    const completed = completeCheckoutSession(created.id, created.version);

    expect(completed.ok).toBe(true);
    expect(findActiveSessionByFanId("fan-1")).toBeUndefined();
  });
});
