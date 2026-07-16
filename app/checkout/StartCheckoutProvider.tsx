"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { DEMO_FAN_ID, readDemoFanLoggedIn } from "@/lib/checkout-ui/demo-fan";
import type { CheckoutSession } from "@/lib/checkout/types";

type StartCheckoutContextValue = {
  busyListingId: string | null;
  startCheckout: (listingId: string) => Promise<void>;
};

const StartCheckoutContext = createContext<StartCheckoutContextValue | null>(null);

export function useStartCheckout() {
  const context = useContext(StartCheckoutContext);

  if (!context) {
    throw new Error("useStartCheckout must be used within StartCheckoutProvider.");
  }

  return context;
}

export default function StartCheckoutProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [busyListingId, setBusyListingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const startCheckout = useCallback(async (listingId: string) => {
    setBusyListingId(listingId);
    setError("");

    try {
      const payload: { listingId: string; quantity: number; surface: "web"; fanId?: string } = {
        listingId,
        quantity: 1,
        surface: "web",
      };

      if (readDemoFanLoggedIn()) {
        payload.fanId = DEMO_FAN_ID;
      }

      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "Unable to start checkout.");
      }

      const session = (await response.json()) as CheckoutSession;
      router.push(`/checkout/${session.id}`);
    } catch (checkoutError) {
      setError(checkoutError instanceof Error ? checkoutError.message : "Unable to start checkout.");
      setBusyListingId(null);
    }
  }, [router]);

  const contextValue = useMemo(
    () => ({
      busyListingId,
      startCheckout,
    }),
    [busyListingId, startCheckout],
  );

  return (
    <StartCheckoutContext.Provider value={contextValue}>
      {error ? (
        <p className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900" role="alert">
          {error}
        </p>
      ) : null}
      {children}
    </StartCheckoutContext.Provider>
  );
}
