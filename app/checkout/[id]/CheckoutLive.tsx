"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import DemoControls from "@/lib/checkout-ui/DemoControls";
import { acknowledgePrice, completeCheckout, simulateCheckoutEvent } from "@/lib/checkout-ui/checkout-actions";
import { formatMoney } from "@/lib/checkout-ui/money";
import { CHECKOUT_TEST_IDS } from "@/lib/checkout-ui/testids";
import { useCheckoutSessionPolling } from "@/lib/checkout-ui/use-checkout-session";
import { useCopyAndShare } from "@/lib/checkout-ui/use-copy-and-share";
import type { CheckoutSession } from "@/lib/checkout/types";

type CheckoutLiveProps = {
  initialSession: CheckoutSession;
  listingName: string;
};

type BusyAction = "accept" | "complete" | "expire" | "price_change" | "payment_pending" | "payment_failed" | "reset" | null;
type SimulateEvent = Exclude<BusyAction, "accept" | "complete" | null>;

const statusCopy: Record<CheckoutSession["status"], string> = {
  held: "Tickets are held while you finish checkout.",
  price_changed: "The ticket price changed before purchase.",
  payment_pending: "Payment is processing. We will refresh this checkout as the session updates.",
  failed: "Payment failed. This checkout can no longer be completed.",
  expired: "This checkout session expired. Start a new checkout to continue.",
  completed: "Purchase complete. Your tickets are confirmed.",
};

const demoControlItems = [
  { testid: CHECKOUT_TEST_IDS.simulateExpireButton, label: "Expire session", event: "expire" },
  { testid: CHECKOUT_TEST_IDS.simulatePriceChangeButton, label: "Change price", event: "price_change" },
  { testid: CHECKOUT_TEST_IDS.simulatePaymentPendingButton, label: "Payment pending", event: "payment_pending" },
  { testid: CHECKOUT_TEST_IDS.simulatePaymentFailedButton, label: "Payment failed", event: "payment_failed" },
  { testid: CHECKOUT_TEST_IDS.resetButton, label: "Reset session", event: "reset" },
] satisfies Array<{ testid: string; label: string; event: SimulateEvent }>;

export default function CheckoutLive({ initialSession, listingName }: CheckoutLiveProps) {
  const { session, setSession, refresh: pollSession, pollError } = useCheckoutSessionPolling(initialSession, "web", 4000);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [completeResult, setCompleteResult] = useState("Ready to complete.");
  const [notice, setNotice] = useState("");
  const mobileResumePath = `/m/checkout/${session.id}`;
  const canComplete = session.status === "held";
  // The backend rejects this too, but the UI should not offer a dev backdoor into a terminal order.
  const demoControlsDisabled = session.status === "completed" || busyAction !== null;
  // An expired hold is inert until explicitly reset, so only the reset control stays live.
  const demoItems = demoControlItems.map((item) => ({
    ...item,
    disabled: session.status === "expired" && item.event !== "reset",
  }));
  const currentPrice = useMemo(() => formatMoney(session.currentPriceCents), [session.currentPriceCents]);
  const oldPrice = useMemo(() => formatMoney(session.priceAtCreationCents), [session.priceAtCreationCents]);
  const shareData = useMemo(
    () => ({
      title: "Resume Gametime checkout",
      text: `Resume checkout for ${listingName}.`,
    }),
    [listingName],
  );
  const getAbsoluteMobileResumeUrl = useCallback(() => {
    return `${window.location.origin}${mobileResumePath}`;
  }, [mobileResumePath]);
  const { shareSupported, copyStatus, copyError, copy, shareError, share } = useCopyAndShare(
    getAbsoluteMobileResumeUrl,
    shareData,
  );
  const copyLinkText = copyStatus === "copied" ? "Copied!" : "Copy link";
  const linkActionError = copyError || shareError;

  async function postVersionedAction(path: "acknowledge-price" | "complete", action: BusyAction) {
    setBusyAction(action);
    setNotice("");

    if (path === "complete") {
      setCompleteResult("Completing purchase...");
    }

    try {
      const result =
        path === "complete"
          ? await completeCheckout(session.id, session.version)
          : await acknowledgePrice(session.id, session.version);

      if (!result.ok) {
        const reason = result.error === "unknown_error" ? `request_failed_${result.status}` : result.error;
        if (path === "complete") {
          setCompleteResult(reason);
        } else {
          setNotice(reason);
        }

        await pollSession();
        return;
      }

      setSession(result.session);

      if (path === "complete") {
        setCompleteResult("completed");
      } else {
        setNotice("New price accepted. You can complete the purchase now.");
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function simulate(event: SimulateEvent) {
    setBusyAction(event);
    setNotice("");

    try {
      const result = await simulateCheckoutEvent(session.id, event);

      if (result.ok) {
        setSession(result.session);
      } else if (result.error !== "unknown_error") {
        setNotice(result.error);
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
          <p className="mt-1 text-lg font-semibold text-zinc-950" data-testid={CHECKOUT_TEST_IDS.sessionStatus}>
            {session.status}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-600">Current price</p>
          <p className="mt-1 text-lg font-semibold text-zinc-950" data-testid={CHECKOUT_TEST_IDS.sessionPrice}>
            {currentPrice}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-600">Quantity</p>
          <p className="mt-1 text-lg font-semibold text-zinc-950">{session.quantity}</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <a
          className="inline-flex rounded-lg text-sm font-semibold text-rose-800 underline-offset-4 hover:underline focus:outline-none focus:ring-2 focus:ring-rose-700 focus:ring-offset-2"
          data-testid={CHECKOUT_TEST_IDS.resumeLink}
          href={mobileResumePath}
        >
          Resume on mobile: {mobileResumePath}
        </a>
        <div className="flex flex-wrap gap-2">
          <button
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-700 focus:ring-offset-2"
            data-testid={CHECKOUT_TEST_IDS.copyLinkButton}
            onClick={() => void copy()}
            type="button"
          >
            {copyLinkText}
          </button>
          {shareSupported ? (
            <button
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-700 focus:ring-offset-2"
              data-testid={CHECKOUT_TEST_IDS.shareButton}
              onClick={() => void share()}
              type="button"
            >
              Share
            </button>
          ) : null}
        </div>
      </div>

      {linkActionError ? (
        <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-medium text-red-900" role="status">
          {linkActionError}
        </p>
      ) : null}

      {session.status === "price_changed" ? (
        <div
          className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950"
          data-testid={CHECKOUT_TEST_IDS.priceChangeBanner}
          role="alert"
        >
          <h2 className="text-base font-semibold tracking-normal">Price changed</h2>
          <p className="mt-2 text-sm leading-6">
            {listingName} moved from {oldPrice} to {currentPrice}. Accept the new price before completing checkout.
          </p>
          <button
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-amber-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-amber-950 focus:outline-none focus:ring-2 focus:ring-amber-900 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-zinc-400"
            data-testid={CHECKOUT_TEST_IDS.acceptPriceButton}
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
          data-testid={CHECKOUT_TEST_IDS.paymentPendingBanner}
          role="status"
        >
          <h2 className="text-base font-semibold tracking-normal">Payment processing</h2>
          <p className="mt-2 text-sm leading-6">{statusCopy.payment_pending}</p>
        </div>
      ) : null}

      {session.status === "failed" ? (
        <div
          className="rounded-lg border border-red-300 bg-red-50 p-4 text-red-950"
          data-testid={CHECKOUT_TEST_IDS.paymentFailedBanner}
          role="alert"
        >
          <h2 className="text-base font-semibold tracking-normal">Payment failed</h2>
          <p className="mt-2 text-sm leading-6">{statusCopy.failed}</p>
        </div>
      ) : null}

      {session.status === "expired" ? (
        <div
          className="rounded-lg border border-zinc-400 bg-zinc-100 p-4 text-zinc-950"
          data-testid={CHECKOUT_TEST_IDS.expiredBanner}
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
          <Link
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-800 focus:outline-none focus:ring-2 focus:ring-rose-700 focus:ring-offset-2"
            data-testid={CHECKOUT_TEST_IDS.startAnotherButton}
            href="/"
          >
            Start another checkout
          </Link>
        </div>
      ) : null}

      {session.status === "held" ? (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-emerald-950" role="status">
          <h2 className="text-base font-semibold tracking-normal">Tickets held</h2>
          <p className="mt-2 text-sm leading-6">{statusCopy.held}</p>
          <button
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-800 focus:outline-none focus:ring-2 focus:ring-rose-700 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-zinc-400"
            data-testid={CHECKOUT_TEST_IDS.completeButton}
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
        data-testid={CHECKOUT_TEST_IDS.completeResult}
        role="status"
      >
        {completeResult}
      </p>

      {notice || pollError ? (
        <p className="rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 text-sm font-medium text-zinc-900" role="status">
          {notice || pollError}
        </p>
      ) : null}

      <DemoControls
        items={demoItems}
        disabled={demoControlsDisabled}
        onSimulate={(event) => simulate(event as SimulateEvent)}
        sectionClassName="rounded-lg border border-dashed border-zinc-300 bg-white p-4"
        gridClassName="mt-4 grid gap-3 sm:grid-cols-2"
        heading="Session controls"
        headingClassName="text-base font-semibold tracking-normal text-zinc-950"
        buttonBaseClassName="min-h-11 rounded-lg border border-zinc-300 px-3 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-700 focus:ring-offset-2 disabled:cursor-not-allowed disabled:text-zinc-500"
      />
    </div>
  );
}
