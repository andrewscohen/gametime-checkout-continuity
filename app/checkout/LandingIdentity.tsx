"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { DEMO_FAN_ID, readDemoFanLoggedIn, subscribeDemoFanLoggedIn, writeDemoFanLoggedIn } from "@/lib/checkout-ui/demo-fan";
import { CHECKOUT_TEST_IDS } from "@/lib/checkout-ui/testids";
import type { CheckoutSession } from "@/lib/checkout/types";

function subscribeMounted() {
  return () => {};
}

function getMountedSnapshot() {
  return true;
}

function getServerMountedSnapshot() {
  return false;
}

function getServerLoggedInSnapshot() {
  return false;
}

export default function LandingIdentity() {
  // The demo-fan module owns the hydration-safe localStorage subscription details.
  const mounted = useSyncExternalStore(subscribeMounted, getMountedSnapshot, getServerMountedSnapshot);
  const loggedIn = useSyncExternalStore(subscribeDemoFanLoggedIn, readDemoFanLoggedIn, getServerLoggedInSnapshot);
  const [resumeSession, setResumeSession] = useState<CheckoutSession | null>(null);
  const [resumeError, setResumeError] = useState("");

  const loadCurrentSession = useCallback(async () => {
    setResumeError("");

    try {
      const params = new URLSearchParams({ fanId: DEMO_FAN_ID, surface: "web" });
      const response = await fetch(`/api/checkout/current?${params.toString()}`, {
        cache: "no-store",
      });

      if (response.status === 404) {
        setResumeSession(null);
        return;
      }

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "Unable to check for an in-progress checkout.");
      }

      const session = (await response.json()) as CheckoutSession;

      if (readDemoFanLoggedIn()) {
        setResumeSession(session);
      }
    } catch (error) {
      setResumeSession(null);
      setResumeError(error instanceof Error ? error.message : "Unable to check for an in-progress checkout.");
    }
  }, []);

  useEffect(() => {
    if (mounted && loggedIn) {
      const resumeLookupId = window.setTimeout(() => {
        void loadCurrentSession();
      }, 0);

      return () => {
        window.clearTimeout(resumeLookupId);
      };
    }

    return undefined;
  }, [loadCurrentSession, loggedIn, mounted]);

  function updateLoggedIn(nextLoggedIn: boolean) {
    setResumeSession(null);
    setResumeError("");
    writeDemoFanLoggedIn(nextLoggedIn);
  }

  if (!mounted) {
    return null;
  }

  return (
    <div className="space-y-4">
      <label className="inline-flex items-center gap-3 rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm font-semibold text-zinc-950 shadow-sm">
        <input
          checked={loggedIn}
          className="h-4 w-4 accent-rose-700"
          data-testid={CHECKOUT_TEST_IDS.loggedInToggle}
          onChange={(event) => updateLoggedIn(event.currentTarget.checked)}
          type="checkbox"
        />
        Simulate: Logged in as Demo Fan
      </label>

      {resumeSession ? (
        <div
          className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-rose-950 shadow-sm"
          data-testid={CHECKOUT_TEST_IDS.resumeInProgressBanner}
        >
          <p className="text-sm font-semibold">In-progress checkout found</p>
          <p className="mt-1 text-sm leading-6">Continue the latest checkout for the demo fan.</p>
          <Link
            className="mt-3 inline-flex min-h-11 items-center justify-center rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-800 focus:outline-none focus:ring-2 focus:ring-rose-700 focus:ring-offset-2"
            data-testid={CHECKOUT_TEST_IDS.resumeInProgressLink}
            href={`/checkout/${resumeSession.id}`}
          >
            Resume checkout
          </Link>
        </div>
      ) : null}

      {resumeError ? (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950" role="status">
          {resumeError}
        </p>
      ) : null}
    </div>
  );
}
