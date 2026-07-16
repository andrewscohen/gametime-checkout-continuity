import type { CheckoutSession } from "@/lib/checkout/types";

type ApiError = {
  error?: string;
};

export type CheckoutActionResult =
  | { ok: true; session: CheckoutSession }
  | { ok: false; error: string; status: number };

async function readJson<T>(response: Response): Promise<T | null> {
  return (await response.json().catch(() => null)) as T | null;
}

async function postCheckoutAction(path: string, body: Record<string, string | number>): Promise<CheckoutActionResult> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const responseBody = await readJson<CheckoutSession | ApiError>(response);

  if (!response.ok) {
    // Prefer exact API reasons when present; otherwise use one generic fallback that callers can map back to their own copy.
    const error = responseBody && "error" in responseBody && responseBody.error ? responseBody.error : "unknown_error";
    return { ok: false, error, status: response.status };
  }

  if (responseBody && "id" in responseBody) {
    return { ok: true, session: responseBody };
  }

  // Keep malformed success responses generic so callers can translate known API reasons without inventing copy here.
  return { ok: false, error: "unknown_error", status: response.status };
}

export function acknowledgePrice(sessionId: string, version: number): Promise<CheckoutActionResult> {
  return postCheckoutAction(`/api/checkout/${encodeURIComponent(sessionId)}/acknowledge-price`, { version });
}

export function completeCheckout(sessionId: string, version: number): Promise<CheckoutActionResult> {
  return postCheckoutAction(`/api/checkout/${encodeURIComponent(sessionId)}/complete`, { version });
}

export function simulateCheckoutEvent(sessionId: string, event: string): Promise<CheckoutActionResult> {
  return postCheckoutAction(`/api/checkout/${encodeURIComponent(sessionId)}/simulate`, { event });
}
