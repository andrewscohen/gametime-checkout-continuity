import { randomUUID } from "crypto";
import { inventoryService, paymentService } from "./services";
import { createSession, getSession, updateSession } from "./store";
import type { CheckoutSession, CheckoutStatus } from "./types";

const SESSION_TTL_MS = 10 * 60 * 1000;

type Surface = CheckoutSession["lastSurface"];

export type AcknowledgePriceResult =
  | { ok: true; session: CheckoutSession }
  | { ok: false; error: "version_conflict" | "not_price_changed" };

export type CompleteResult =
  | { ok: true; session: CheckoutSession }
  | {
      ok: false;
      error: "already_completed" | "expired" | "price_changed" | "payment_pending" | "failed" | "version_conflict";
    };

export type SimulateEvent = "expire" | "price_change" | "payment_pending" | "payment_failed" | "reset";
export type SimulateResult =
  | { ok: true; session: CheckoutSession }
  | { ok: false; error: "already_completed" | "expired" };
type CompleteFailureReason = Extract<CompleteResult, { ok: false }>["error"];

const terminalStatuses: ReadonlySet<CheckoutStatus> = new Set(["completed", "expired"]);

function isoNow(now = new Date()): string {
  return now.toISOString();
}

function appendMutation(
  session: CheckoutSession,
  event: string,
  now = new Date(),
  changes: Partial<CheckoutSession> = {},
): CheckoutSession {
  return {
    ...session,
    ...changes,
    version: session.version + 1,
    history: [...session.history, { at: isoNow(now), event }],
  };
}

function completeFailureForStatus(status: CheckoutStatus): CompleteFailureReason | undefined {
  switch (status) {
    case "completed":
      return "already_completed";
    case "expired":
      return "expired";
    case "price_changed":
      return "price_changed";
    case "payment_pending":
      return "payment_pending";
    case "failed":
      return "failed";
    case "held":
      return undefined;
  }
}

/**
 * Starts a hold from the inventory price visible at checkout entry time.
 *
 * Expiration and later inventory drift are not scheduled here because this
 * prototype has no persistently running worker that can be trusted across
 * serverless/dev reload lifetimes. Those checks happen lazily whenever a
 * session is read back through resumeCheckoutSession.
 */
export function createCheckoutSession(input: {
  fanId?: string | null;
  listingId: string;
  quantity: number;
  surface: Surface;
  now?: Date;
}): CheckoutSession {
  const now = input.now ?? new Date();
  const createdAt = isoNow(now);
  const currentPriceCents = inventoryService.getCurrentPrice(input.listingId);

  return createSession({
    id: randomUUID(),
    fanId: input.fanId ?? null,
    listingId: input.listingId,
    quantity: input.quantity,
    status: "held",
    priceAtCreationCents: currentPriceCents,
    currentPriceCents,
    createdAt,
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS).toISOString(),
    version: 1,
    lastSurface: input.surface,
    history: [{ at: createdAt, event: "created" }],
  });
}

/**
 * Recomputes volatile checkout state on every read.
 *
 * The read path doubles as the "clock tick" for hold expiration and price
 * drift, which keeps web, mobile, and logged-in resume links consistent
 * without depending on a background timer. Surface switches are recorded in
 * history for the activity trail but deliberately do not bump the version:
 * the version token guards fan-meaningful state (price, expiry, status), and
 * two surfaces polling the same session would otherwise ping-pong the version
 * on every read, making another device merely *looking* at the session enough
 * to fail an honest completion attempt with a false version_conflict.
 */
export function resumeCheckoutSession(id: string, surface: Surface, now = new Date()): CheckoutSession | undefined {
  return updateSession(id, (startingSession) => {
    let session = startingSession;

    if (!terminalStatuses.has(session.status) && now.getTime() > Date.parse(session.expiresAt)) {
      session = appendMutation(session, "expired", now, { status: "expired" });
    }

    if (session.status !== "expired") {
      const latestPrice = inventoryService.getCurrentPrice(session.listingId);

      if (latestPrice !== session.currentPriceCents) {
        session = appendMutation(session, "price_changed", now, {
          currentPriceCents: latestPrice,
          status: "price_changed",
        });
      }
    }

    if (session.lastSurface !== surface) {
      session = {
        ...session,
        lastSurface: surface,
        history: [...session.history, { at: isoNow(now), event: `surface:${surface}` }],
      };
    }

    return session;
  });
}

/**
 * Accepts the latest price only for the exact version the UI last rendered.
 *
 * The version is the optimistic-concurrency token: a stale tab cannot accept a
 * price after another surface has already moved the session forward. Acks only
 * reopen a session from price_changed so they do not accidentally revive an
 * unrelated terminal or payment state.
 */
export function acknowledgePriceChange(id: string, version: number, now = new Date()): AcknowledgePriceResult {
  const existing = getSession(id);

  if (!existing) {
    return { ok: false, error: "version_conflict" };
  }

  if (existing.version !== version) {
    return { ok: false, error: "version_conflict" };
  }

  if (existing.status !== "price_changed") {
    return { ok: false, error: "not_price_changed" };
  }

  const session = updateSession(id, (current) =>
    appendMutation(current, "price_acknowledged", now, {
      priceAtCreationCents: current.currentPriceCents,
      status: "held",
    }),
  );

  if (!session) {
    return { ok: false, error: "version_conflict" };
  }

  return { ok: true, session };
}

/**
 * Completes only a currently held session at the version the buyer saw.
 *
 * Status-specific failures are returned before version conflicts so a request
 * racing with expiration, a price change, or completion gets a reason the UI
 * can explain directly instead of a generic stale-write error. The version
 * check then prevents double submits from charging against an older view of an
 * otherwise-completable hold.
 */
export function completeCheckoutSession(id: string, version: number, now = new Date()): CompleteResult {
  const existing = getSession(id);

  if (!existing) {
    return { ok: false, error: "version_conflict" };
  }

  const statusFailure = completeFailureForStatus(existing.status);

  if (statusFailure) {
    return { ok: false, error: statusFailure };
  }

  if (existing.version !== version) {
    return { ok: false, error: "version_conflict" };
  }

  paymentService.authorize();

  const session = updateSession(id, (current) => appendMutation(current, "completed", now, { status: "completed" }));

  if (!session) {
    return { ok: false, error: "version_conflict" };
  }

  return { ok: true, session };
}

/**
 * Forces prototype-only state transitions for the demo controls.
 *
 * Completed sessions reject every simulated event, including reset, before any
 * update callback runs so the dev backdoor cannot mutate a terminal order.
 * Expired sessions reject everything except reset: a dead hold has no live
 * price to change and no payment in flight, so the only meaningful move is
 * explicitly starting it over. A reset reads the live inventory stub instead
 * of restoring creation price, matching the production expectation that a
 * recovered hold resumes from the market's current price, not a stale
 * historical one.
 */
export function simulateCheckoutEvent(id: string, event: SimulateEvent, now = new Date()): SimulateResult {
  const existing = getSession(id);

  if (existing?.status === "completed") {
    return { ok: false, error: "already_completed" };
  }

  if (existing?.status === "expired" && event !== "reset") {
    return { ok: false, error: "expired" };
  }

  const session = updateSession(id, (current) => {
    switch (event) {
      case "expire":
        return appendMutation(current, "simulated_expire", now, { status: "expired" });
      case "price_change": {
        const currentPriceCents = inventoryService.bumpCurrentPrice(current.listingId);
        return appendMutation(current, "simulated_price_change", now, {
          currentPriceCents,
          status: "price_changed",
        });
      }
      case "payment_pending":
        return appendMutation(current, "simulated_payment_pending", now, { status: "payment_pending" });
      case "payment_failed":
        return appendMutation(current, "simulated_payment_failed", now, { status: "failed" });
      case "reset": {
        const currentPriceCents = inventoryService.getCurrentPrice(current.listingId);
        // A reset is a brand-new hold, so it gets a fresh TTL window too --
        // otherwise a session whose original expiresAt has genuinely passed
        // would flip straight back to expired on the next read.
        return appendMutation(current, "simulated_reset", now, {
          currentPriceCents,
          priceAtCreationCents: currentPriceCents,
          expiresAt: new Date(now.getTime() + SESSION_TTL_MS).toISOString(),
          status: "held",
        });
      }
    }
  });

  if (!session) {
    throw new Error("session_not_found");
  }

  return { ok: true, session };
}
