import type { CheckoutSession } from "./types";

type CheckoutStoreGlobal = typeof globalThis & {
  __gametimeCheckoutSessions?: Map<string, CheckoutSession>;
};

const checkoutGlobal = globalThis as CheckoutStoreGlobal;

const sessions =
  checkoutGlobal.__gametimeCheckoutSessions ??
  (checkoutGlobal.__gametimeCheckoutSessions = new Map<string, CheckoutSession>());

function cloneSession(session: CheckoutSession): CheckoutSession {
  return {
    ...session,
    history: session.history.map((entry) => ({ ...entry })),
  };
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
