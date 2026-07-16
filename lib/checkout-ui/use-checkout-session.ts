"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CheckoutSession } from "@/lib/checkout/types";

type ApiError = {
  error?: string;
};

type CheckoutSurface = "web" | "mobile";

async function readJson<T>(response: Response): Promise<T | null> {
  return (await response.json().catch(() => null)) as T | null;
}

export function useCheckoutSessionPolling(
  initialSession: CheckoutSession,
  surface: CheckoutSurface,
  pollIntervalMs: number,
) {
  const [session, setSession] = useState(initialSession);
  const [pollError, setPollError] = useState("");
  const mountedRef = useRef(true);
  const sessionId = initialSession.id;

  const refresh = useCallback(async () => {
    const response = await fetch(`/api/checkout/${encodeURIComponent(sessionId)}?surface=${surface}`, {
      cache: "no-store",
    });

    if (!response.ok) {
      const body = await readJson<ApiError>(response);

      if (mountedRef.current) {
        setPollError(body?.error ?? `poll_failed_${response.status}`);
      }

      return undefined;
    }

    const nextSession = (await response.json()) as CheckoutSession;

    if (mountedRef.current) {
      setSession(nextSession);
      setPollError("");
    }

    return nextSession;
  }, [sessionId, surface]);

  useEffect(() => {
    mountedRef.current = true;

    // With no websocket/SSE in this prototype (see docs/tradeoffs.md), refresh on mount,
    // on an interval, and when the tab regains focus; mountedRef avoids state writes after unmount.
    const mountPollId = window.setTimeout(() => {
      void refresh();
    }, 0);

    const intervalId = window.setInterval(() => {
      void refresh();
    }, pollIntervalMs);

    function handleFocus() {
      void refresh();
    }

    window.addEventListener("focus", handleFocus);

    return () => {
      mountedRef.current = false;
      window.clearTimeout(mountPollId);
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
    };
  }, [pollIntervalMs, refresh]);

  return { session, setSession, refresh, pollError };
}
