"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CheckoutSession } from "@/lib/checkout/types";
import { formatDollars } from "../listings";

type CheckoutLiveProps = {
  initialSession: CheckoutSession;
  listingName: string;
};

type ApiError = {
  error?: string;
};

type BusyAction = "accept" | "complete" | "expire" | "price_change" | "payment_pending" | "payment_failed" | null;

const statusCopy: Record<CheckoutSession["status"], string> = {
  held: "Tickets are held while you finish checkout.",
  price_changed: "The ticket price changed before purchase.",
  payment_pending: "Payment is processing. We will refresh this checkout as the session updates.",
  failed: "Payment failed. This checkout can no longer be completed.",
  expired: "This checkout session expired. Start a new checkout to continue.",
  completed: "Purchase complete. Your tickets are confirmed.",
};

async function readJson<T>(response: Response): Promise<T | null> {
  return (await response.json().catch(() => null)) as T | null;
}

export default function CheckoutLive({ initialSession, listingName }: CheckoutLiveProps) {
  const [session, setSession] = useState(initialSession);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [completeResult, setCompleteResult] = useState("Ready to complete.");
  const [notice, setNotice] = useState("");
  const [pollError, setPollError] = useState("");
  const sessionId = initialSession.id;

  const mobileResumePath = `/m/checkout/${session.id}`;
  const canComplete = session.status === "held";
  const currentPrice = useMemo(() => formatDollars(session.currentPriceCents), [session.currentPriceCents]);
  const oldPrice = useMemo(() => formatDollars(session.priceAtCreationCents), [session.priceAtCreationCents]);

  const pollSession = useCallback(async () => {
    const response = await fetch(`/api/checkout/${sessionId}?surface=web`, {
      cache: "no-store",
    });

    if (!response.ok) {
      const body = await readJson<ApiError>(response);
      setPollError(body?.error ?? `poll_failed_${response.status}`);
      return;
    }

    const nextSession = (await response.json()) as CheckoutSession;
    setSession(nextSession);
    setPollError("");
  }, [sessionId]);

  useEffect(() => {
    const mountPollId = window.setTimeout(() => {
      void pollSession();
    }, 0);

    const intervalId = window.setInterval(() => {
      void pollSession();
    }, 4000);

    function handleFocus() {
      void pollSession();
    }

    window.addEventListener("focus", handleFocus);

    return () => {
      window.clearTimeout(mountPollId);
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
    };
  }, [pollSession]);

  async function postVersionedAction(path: "acknowledge-price" | "complete", action: BusyAction) {
    setBusyAction(action);
    setNotice("");

    if (path === "complete") {
      setCompleteResult("Completing purchase...");
    }

    try {
      const response = await fetch(`/api/checkout/${session.id}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: session.version }),
      });

      const body = await readJson<CheckoutSession | ApiError>(response);

      if (!response.ok) {
        const reason = body && "error" in body && body.error ? body.error : `request_failed_${response.status}`;

        if (path === "complete") {
          setCompleteResult(reason);
        } else {
          setNotice(reason);
        }

        await pollSession();
        return;
      }

      if (body && "id" in body) {
        setSession(body);
      }

      if (path === "complete") {
        setCompleteResult("completed");
      } else {
        setNotice("New price accepted. You can complete the purchase now.");
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function simulate(event: Exclude<BusyAction, "accept" | "complete" | null>) {
    setBusyAction(event);
    setNotice("");

    try {
      const response = await fetch(`/api/checkout/${session.id}/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event }),
      });

      const body = await readJson<CheckoutSession | ApiError>(response);

      if (response.ok && body && "id" in body) {
        setSession(body);
      } else if (body && "error" in body && body.error) {
        setNotice(body.error);
      }

      await pollSession();
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="mt-6 space-y-5">
      <div className="grid gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4 sm:grid-cols-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-600">Status</p>
          <p className="mt-1 text-lg font-semibold text-zinc-950" data-testid="session-status">
            {session.status}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-600">Current price</p>
          <p className="mt-1 text-lg font-semibold text-zinc-950" data-testid="session-price">
            {currentPrice}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-600">Quantity</p>
          <p className="mt-1 text-lg font-semibold text-zinc-950">{session.quantity}</p>
        </div>
      </div>

      <a
        className="inline-flex rounded-lg text-sm font-semibold text-rose-800 underline-offset-4 hover:underline focus:outline-none focus:ring-2 focus:ring-rose-700 focus:ring-offset-2"
        data-testid="resume-link"
        href={mobileResumePath}
      >
        Resume on mobile: {mobileResumePath}
      </a>

      {session.status === "price_changed" ? (
        <div
          className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950"
          data-testid="price-change-banner"
          role="alert"
        >
          <h2 className="text-base font-semibold tracking-normal">Price changed</h2>
          <p className="mt-2 text-sm leading-6">
            {listingName} moved from {oldPrice} to {currentPrice}. Accept the new price before completing checkout.
          </p>
          <button
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-amber-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-amber-950 focus:outline-none focus:ring-2 focus:ring-amber-900 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-zinc-400"
            data-testid="accept-price-btn"
            disabled={busyAction !== null}
            onClick={() => void postVersionedAction("acknowledge-price", "accept")}
            type="button"
          >
            {busyAction === "accept" ? "Accepting..." : "Accept new price"}
          </button>
        </div>
      ) : null}

      {session.status === "payment_pending" ? (
        <div
          className="rounded-lg border border-blue-300 bg-blue-50 p-4 text-blue-950"
          data-testid="payment-pending-banner"
          role="status"
        >
          <h2 className="text-base font-semibold tracking-normal">Payment processing</h2>
          <p className="mt-2 text-sm leading-6">{statusCopy.payment_pending}</p>
        </div>
      ) : null}

      {session.status === "failed" ? (
        <div
          className="rounded-lg border border-red-300 bg-red-50 p-4 text-red-950"
          data-testid="payment-failed-banner"
          role="alert"
        >
          <h2 className="text-base font-semibold tracking-normal">Payment failed</h2>
          <p className="mt-2 text-sm leading-6">{statusCopy.failed}</p>
        </div>
      ) : null}

      {session.status === "expired" ? (
        <div
          className="rounded-lg border border-zinc-400 bg-zinc-100 p-4 text-zinc-950"
          data-testid="expired-banner"
          role="alert"
        >
          <h2 className="text-base font-semibold tracking-normal">Session expired</h2>
          <p className="mt-2 text-sm leading-6">{statusCopy.expired}</p>
        </div>
      ) : null}

      {session.status === "completed" ? (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-emerald-950" role="status">
          <h2 className="text-base font-semibold tracking-normal">Order confirmed</h2>
          <p className="mt-2 text-sm leading-6">{statusCopy.completed}</p>
        </div>
      ) : null}

      {session.status === "held" ? (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-emerald-950" role="status">
          <h2 className="text-base font-semibold tracking-normal">Tickets held</h2>
          <p className="mt-2 text-sm leading-6">{statusCopy.held}</p>
          <button
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-800 focus:outline-none focus:ring-2 focus:ring-rose-700 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-zinc-400"
            data-testid="complete-button"
            disabled={!canComplete || busyAction !== null}
            onClick={() => void postVersionedAction("complete", "complete")}
            type="button"
          >
            {busyAction === "complete" ? "Completing..." : "Complete purchase"}
          </button>
        </div>
      ) : null}

      <p
        className="min-h-6 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-800"
        data-testid="complete-result"
        role="status"
      >
        {completeResult}
      </p>

      {notice || pollError ? (
        <p className="rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 text-sm font-medium text-zinc-900" role="status">
          {notice || pollError}
        </p>
      ) : null}

      <section className="rounded-lg border border-dashed border-zinc-300 bg-white p-4" data-testid="demo-controls">
          <h2 className="text-base font-semibold tracking-normal text-zinc-950">Session controls</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <button
            className="min-h-11 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-700 focus:ring-offset-2 disabled:cursor-not-allowed disabled:text-zinc-500"
            data-testid="sim-expire-btn"
            disabled={busyAction !== null}
            onClick={() => void simulate("expire")}
            type="button"
          >
            Expire session
          </button>
          <button
            className="min-h-11 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-700 focus:ring-offset-2 disabled:cursor-not-allowed disabled:text-zinc-500"
            data-testid="sim-price-change-btn"
            disabled={busyAction !== null}
            onClick={() => void simulate("price_change")}
            type="button"
          >
            Change price
          </button>
          <button
            className="min-h-11 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-700 focus:ring-offset-2 disabled:cursor-not-allowed disabled:text-zinc-500"
            data-testid="sim-payment-pending-btn"
            disabled={busyAction !== null}
            onClick={() => void simulate("payment_pending")}
            type="button"
          >
            Payment pending
          </button>
          <button
            className="min-h-11 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-700 focus:ring-offset-2 disabled:cursor-not-allowed disabled:text-zinc-500"
            data-testid="sim-payment-failed-btn"
            disabled={busyAction !== null}
            onClick={() => void simulate("payment_failed")}
            type="button"
          >
            Payment failed
          </button>
        </div>
      </section>
    </div>
  );
}
