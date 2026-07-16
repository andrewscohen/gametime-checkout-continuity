"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import DemoControls from "@/lib/checkout-ui/DemoControls";
import { acknowledgePrice as acknowledgeCheckoutPrice, completeCheckout, simulateCheckoutEvent } from "@/lib/checkout-ui/checkout-actions";
import { formatMoney } from "@/lib/checkout-ui/money";
import { CHECKOUT_TEST_IDS } from "@/lib/checkout-ui/testids";
import { useCheckoutSessionPolling } from "@/lib/checkout-ui/use-checkout-session";
import { useCopyAndShare } from "@/lib/checkout-ui/use-copy-and-share";
import type { CheckoutSession, CheckoutStatus } from "@/lib/checkout/types";

type SimulateEvent = "expire" | "price_change" | "payment_pending" | "payment_failed" | "reset";

type LiveProps = {
  initialSession: CheckoutSession;
};

const statusCopy: Record<CheckoutStatus, { label: string; tone: string }> = {
  held: { label: "Held", tone: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  price_changed: { label: "Price changed", tone: "bg-amber-50 text-amber-900 ring-amber-200" },
  payment_pending: { label: "Payment pending", tone: "bg-sky-50 text-sky-800 ring-sky-200" },
  failed: { label: "Payment failed", tone: "bg-rose-50 text-rose-800 ring-rose-200" },
  expired: { label: "Expired", tone: "bg-zinc-100 text-zinc-700 ring-zinc-300" },
  completed: { label: "Completed", tone: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
};

const completeMessages: Record<string, string> = {
  already_completed: "already_completed: This order was already completed on another device.",
  expired: "expired: This session expired before the purchase could be completed.",
  price_changed: "price_changed: The ticket price changed. Accept the new price before completing.",
  payment_pending: "payment_pending: Payment is still processing. Do not submit another charge.",
  failed: "failed: The previous payment attempt failed and this checkout cannot be completed.",
  version_conflict: "version_conflict: This checkout changed on another device. Refreshing the latest state.",
  invalid_version: "invalid_version: This checkout version is no longer valid.",
  not_found: "not_found: This checkout session could not be found.",
};

function formatTime(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

const demoControlItems = [
  {
    testid: CHECKOUT_TEST_IDS.simulateExpireButton,
    label: "Expire hold",
    event: "expire",
    accentClassName:
      "min-h-12 rounded-2xl border border-zinc-300 px-4 py-3 text-sm font-bold text-zinc-900 outline-none transition hover:bg-zinc-100 focus-visible:ring-4 focus-visible:ring-zinc-300 disabled:cursor-not-allowed disabled:opacity-60",
  },
  {
    testid: CHECKOUT_TEST_IDS.simulatePriceChangeButton,
    label: "Change price",
    event: "price_change",
    accentClassName:
      "min-h-12 rounded-2xl border border-amber-300 px-4 py-3 text-sm font-bold text-amber-950 outline-none transition hover:bg-amber-50 focus-visible:ring-4 focus-visible:ring-amber-300 disabled:cursor-not-allowed disabled:opacity-60",
  },
  {
    testid: CHECKOUT_TEST_IDS.simulatePaymentPendingButton,
    label: "Payment pending",
    event: "payment_pending",
    accentClassName:
      "min-h-12 rounded-2xl border border-sky-300 px-4 py-3 text-sm font-bold text-sky-950 outline-none transition hover:bg-sky-50 focus-visible:ring-4 focus-visible:ring-sky-300 disabled:cursor-not-allowed disabled:opacity-60",
  },
  {
    testid: CHECKOUT_TEST_IDS.simulatePaymentFailedButton,
    label: "Payment failed",
    event: "payment_failed",
    accentClassName:
      "min-h-12 rounded-2xl border border-rose-300 px-4 py-3 text-sm font-bold text-rose-950 outline-none transition hover:bg-rose-50 focus-visible:ring-4 focus-visible:ring-rose-300 disabled:cursor-not-allowed disabled:opacity-60",
  },
  {
    testid: CHECKOUT_TEST_IDS.resetButton,
    label: "Reset checkout",
    event: "reset",
    accentClassName:
      "min-h-12 rounded-2xl border border-[#156064] px-4 py-3 text-sm font-bold text-[#156064] outline-none transition hover:bg-[#e7f6f4] focus-visible:ring-4 focus-visible:ring-[#8fd7d2] disabled:cursor-not-allowed disabled:opacity-60",
  },
] satisfies Array<{ testid: string; label: string; event: SimulateEvent; accentClassName: string }>;

export default function MobileCheckoutLive({ initialSession }: LiveProps) {
  const { session, setSession, refresh } = useCheckoutSessionPolling(initialSession, "mobile", 3500);
  const [isBusy, setIsBusy] = useState(false);
  const [completeResult, setCompleteResult] = useState("");
  const [actionResult, setActionResult] = useState("");

  const status = statusCopy[session.status];
  const price = useMemo(() => formatMoney(session.currentPriceCents), [session.currentPriceCents]);
  const originalPrice = useMemo(() => formatMoney(session.priceAtCreationCents), [session.priceAtCreationCents]);
  const expiresAt = useMemo(() => formatTime(session.expiresAt), [session.expiresAt]);
  const getWebCheckoutUrl = useCallback(() => {
    if (typeof window === "undefined") {
      return `/checkout/${session.id}`;
    }

    return `${window.location.origin}/checkout/${session.id}`;
  }, [session.id]);
  const shareData = useMemo(
    () => ({
      title: "Gametime checkout",
      text: "Resume this Gametime checkout on the web.",
    }),
    [],
  );
  const { shareSupported, copyStatus, copyError, copy, shareError, share } = useCopyAndShare(
    getWebCheckoutUrl,
    shareData,
    { copyResetMs: 2400 },
  );
  const shareResult =
    copyStatus === "copied"
      ? "Desktop checkout link copied."
      : copyStatus === "error" && copyError
        ? "Unable to copy the checkout link."
        : shareError
          ? "Unable to share the checkout link."
          : "";
  // The backend rejects this too, but the UI should not offer a dev backdoor into a terminal order.
  const demoControlsDisabled = isBusy || session.status === "completed";
  // An expired hold is inert until explicitly reset, so only the reset control stays live.
  const demoItems = demoControlItems.map((item) => ({
    ...item,
    disabled: session.status === "expired" && item.event !== "reset",
  }));

  async function acknowledgePrice() {
    setIsBusy(true);
    setActionResult("");

    try {
      const result = await acknowledgeCheckoutPrice(session.id, session.version);

      if (result.ok) {
        setSession(result.session);
        setActionResult("New price accepted. Your hold is ready to complete.");
      } else {
        setActionResult(`${result.error}: The price acknowledgement could not be applied.`);
        await refresh();
      }
    } finally {
      setIsBusy(false);
    }
  }

  async function completePurchase() {
    setIsBusy(true);
    setCompleteResult("");

    try {
      const result = await completeCheckout(session.id, session.version);

      if (result.ok) {
        setSession(result.session);
        setCompleteResult("completed: Your order is confirmed.");
        return;
      }

      setCompleteResult(completeMessages[result.error] ?? `${result.error}: Checkout could not be completed.`);
      await refresh();
    } finally {
      setIsBusy(false);
    }
  }

  async function simulate(event: SimulateEvent) {
    setIsBusy(true);
    setActionResult("");
    setCompleteResult("");

    try {
      const result = await simulateCheckoutEvent(session.id, event);

      if (result.ok) {
        setSession(result.session);
      }

      await refresh();
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <>
      <section aria-labelledby="mobile-checkout-title" className="rounded-[28px] border border-zinc-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="mobile-checkout-title" className="text-xl font-bold text-zinc-950">
              Ticket hold
            </h2>
            <p className="mt-1 text-sm text-zinc-500">Session {session.id.slice(0, 8)}</p>
          </div>
          <p
            data-testid={CHECKOUT_TEST_IDS.sessionStatus}
            className={`rounded-full px-3 py-1 text-sm font-semibold ring-1 ${status.tone}`}
          >
            {status.label}
          </p>
        </div>

        <div className="mt-6 rounded-3xl bg-zinc-950 p-5 text-white">
          <p className="text-sm font-medium text-zinc-300">Due today</p>
          <p data-testid={CHECKOUT_TEST_IDS.sessionPrice} className="mt-2 text-4xl font-bold tracking-normal">
            {price}
          </p>
          <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-zinc-400">Tickets</dt>
              <dd className="mt-1 font-semibold">{session.quantity}</dd>
            </div>
            <div>
              <dt className="text-zinc-400">Hold expires</dt>
              <dd className="mt-1 font-semibold">{expiresAt}</dd>
            </div>
          </dl>
        </div>

        <div className="mt-5 space-y-4">
          {session.status === "held" ? (
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="font-semibold text-emerald-950">Your tickets are still held.</p>
              <p className="mt-1 text-sm leading-6 text-emerald-900">
                Complete the purchase on this phone to keep the same inventory hold.
              </p>
            </div>
          ) : null}

          {session.status === "price_changed" ? (
            <div
              data-testid={CHECKOUT_TEST_IDS.priceChangeBanner}
              className="rounded-3xl border border-amber-300 bg-amber-50 p-4 text-amber-950"
              role="status"
            >
              <p className="font-semibold">The ticket price changed.</p>
              <p className="mt-1 text-sm leading-6">
                Original price {originalPrice}. New price {price}. Accept the new price to continue.
              </p>
              <button
                data-testid={CHECKOUT_TEST_IDS.acceptPriceButton}
                type="button"
                onClick={acknowledgePrice}
                disabled={isBusy}
                className="mt-4 min-h-12 w-full rounded-2xl bg-amber-950 px-4 py-3 text-base font-bold text-white shadow-sm outline-none transition hover:bg-amber-900 focus-visible:ring-4 focus-visible:ring-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isBusy ? "Accepting..." : "Accept new price"}
              </button>
            </div>
          ) : null}

          {session.status === "payment_pending" ? (
            <div
              data-testid={CHECKOUT_TEST_IDS.paymentPendingBanner}
              className="rounded-3xl border border-sky-300 bg-sky-50 p-4 text-sky-950"
              role="status"
            >
              <p className="font-semibold">Payment is processing.</p>
              <p className="mt-1 text-sm leading-6">
                We are waiting for confirmation from the payment network. Keep this page open.
              </p>
            </div>
          ) : null}

          {session.status === "failed" ? (
            <div
              data-testid={CHECKOUT_TEST_IDS.paymentFailedBanner}
              className="rounded-3xl border border-rose-300 bg-rose-50 p-4 text-rose-950"
              role="alert"
            >
              <p className="font-semibold">Payment failed.</p>
              <p className="mt-1 text-sm leading-6">
                This checkout cannot be completed from the recovery link. Start a fresh checkout to try again.
              </p>
            </div>
          ) : null}

          {session.status === "expired" ? (
            <div
              data-testid={CHECKOUT_TEST_IDS.expiredBanner}
              className="rounded-3xl border border-zinc-300 bg-zinc-100 p-4 text-zinc-900"
              role="alert"
            >
              <p className="font-semibold">This session&apos;s inventory hold expired.</p>
              <p className="mt-1 text-sm leading-6">
                The tickets are no longer reserved. Return to Gametime to choose available seats.
              </p>
            </div>
          ) : null}

          {session.status === "completed" ? (
            <div className="rounded-3xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-950" role="status">
              <p className="font-semibold">Purchase complete.</p>
              <p className="mt-1 text-sm leading-6">
                Your order is confirmed. Check your Gametime account for ticket delivery details.
              </p>
              <Link
                data-testid={CHECKOUT_TEST_IDS.startAnotherButton}
                href="/m"
                className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-emerald-950 px-4 py-3 text-base font-bold text-white shadow-sm outline-none transition hover:bg-emerald-900 focus-visible:ring-4 focus-visible:ring-emerald-300"
              >
                Start another checkout
              </Link>
            </div>
          ) : null}
        </div>

        {session.status === "held" ? (
          <button
            data-testid={CHECKOUT_TEST_IDS.completeButton}
            type="button"
            onClick={completePurchase}
            disabled={isBusy}
            className="mt-5 min-h-14 w-full rounded-2xl bg-[#156064] px-5 py-4 text-lg font-bold text-white shadow-sm outline-none transition hover:bg-[#0f4b4e] focus-visible:ring-4 focus-visible:ring-[#8fd7d2] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isBusy ? "Completing..." : "Complete purchase"}
          </button>
        ) : null}

        <div className="mt-4 min-h-6" aria-live="polite">
          {actionResult ? <p className="text-sm font-medium text-zinc-700">{actionResult}</p> : null}
          <p data-testid={CHECKOUT_TEST_IDS.completeResult} className="text-sm font-medium text-zinc-700">
            {completeResult}
          </p>
        </div>
      </section>

      <section aria-labelledby="share-checkout-title" className="rounded-[28px] border border-zinc-200 bg-white p-5 shadow-sm">
        <div>
          <h2 id="share-checkout-title" className="text-lg font-bold text-zinc-950">
            Share checkout
          </h2>
          <p className="mt-1 text-sm leading-6 text-zinc-600">
            Send this session back to the web checkout without changing the mobile hold.
          </p>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3">
          <button
            data-testid={CHECKOUT_TEST_IDS.copyLinkButton}
            type="button"
            onClick={() => void copy()}
            className="min-h-12 rounded-2xl border border-zinc-300 px-4 py-3 text-sm font-bold text-zinc-900 outline-none transition hover:bg-zinc-100 focus-visible:ring-4 focus-visible:ring-zinc-300"
          >
            Copy web checkout link
          </button>
          {shareSupported ? (
            <button
              data-testid={CHECKOUT_TEST_IDS.shareButton}
              type="button"
              onClick={() => void share()}
              className="min-h-12 rounded-2xl bg-zinc-950 px-4 py-3 text-sm font-bold text-white outline-none transition hover:bg-zinc-800 focus-visible:ring-4 focus-visible:ring-zinc-300"
            >
              Share web checkout link
            </button>
          ) : null}
        </div>
        <div className="mt-3 min-h-5" aria-live="polite">
          {shareResult ? <p className="text-sm font-medium text-zinc-700">{shareResult}</p> : null}
        </div>
      </section>

      <DemoControls
        items={demoItems}
        disabled={demoControlsDisabled}
        onSimulate={(event) => simulate(event as SimulateEvent)}
        sectionClassName="rounded-[28px] border border-dashed border-zinc-300 bg-white p-5 shadow-sm"
        gridClassName="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
        heading="Demo controls"
        headingClassName="text-lg font-bold text-zinc-950"
        description="Force the backend transition, then refresh the mobile recovery state."
        descriptionClassName="mt-1 text-sm leading-6 text-zinc-600"
        ariaLabelledBy="demo-controls-title"
        buttonBaseClassName="min-h-12 rounded-2xl border border-zinc-300 px-4 py-3 text-sm font-bold text-zinc-900 outline-none transition hover:bg-zinc-100 focus-visible:ring-4 focus-visible:ring-zinc-300 disabled:cursor-not-allowed disabled:opacity-60"
      />
    </>
  );
}
