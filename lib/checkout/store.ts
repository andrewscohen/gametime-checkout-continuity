import type { CheckoutSession } from "./types";

type CheckoutStoreGlobal = typeof globalThis & {
  __gametimeCheckoutSessions?: Map<string, CheckoutSession>;
};

const checkoutGlobal = globalThis as CheckoutStoreGlobal;

// Keep the in-memory prototype store stable across Next.js dev-mode hot reloads.
const sessions =
  checkoutGlobal.__gametimeCheckoutSessions ??
  (checkoutGlobal.__gametimeCheckoutSessions = new Map<string, CheckoutSession>());

function cloneSession(session: CheckoutSession): CheckoutSession {
  return {
    ...session,
    history: session.history.map((entry) => ({ ...entry })),
  };
}

function latestHistoryTimestamp(session: CheckoutSession): number {
  const latestEntry = session.history[session.history.length - 1];
  return Date.parse(latestEntry?.at ?? session.createdAt);
}

export function createSession(session: CheckoutSession): CheckoutSession {
  const copy = cloneSession(session);
  sessions.set(copy.id, copy);
  return cloneSession(copy);
}

export function getSession(id: string): CheckoutSession | undefined {
  const session = sessions.get(id);
  return session ? cloneSession(session) : undefined;
}

export function findActiveSessionByFanId(fanId: string): CheckoutSession | undefined {
  // A fan should not be silently dropped back into completed, expired, or failed work.
  // "Latest" follows the last history mutation, not createdAt, because cross-device
  // resume activity is what makes one active checkout more relevant than another.
  const deadStatuses = new Set(["completed", "expired", "failed"]);
  let latest: CheckoutSession | undefined;

  for (const session of sessions.values()) {
    if (session.fanId !== fanId || deadStatuses.has(session.status)) {
      continue;
    }

    if (!latest || latestHistoryTimestamp(session) > latestHistoryTimestamp(latest)) {
      latest = session;
    }
  }

  return latest ? cloneSession(latest) : undefined;
}

export function updateSession(
  id: string,
  updater: (session: CheckoutSession) => CheckoutSession,
): CheckoutSession | undefined {
  const existing = sessions.get(id);

  if (!existing) {
    return undefined;
  }

  const updated = cloneSession(updater(cloneSession(existing)));
  sessions.set(id, updated);

  return cloneSession(updated);
}

export function clearCheckoutSessionsForTest(): void {
  sessions.clear();
}
