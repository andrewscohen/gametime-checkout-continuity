"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DEMO_FAN_ID, readDemoFanLoggedIn } from "@/lib/checkout-ui/demo-fan";
import { CHECKOUT_TEST_IDS } from "@/lib/checkout-ui/testids";
import type { CheckoutSession } from "@/lib/checkout/types";

const EMPTY_MESSAGE =
  "No checkout in progress on this device. Open a resume link from the web checkout, or turn on demo login there first.";

export default function MobileLandingPage() {
  const [session, setSession] = useState<CheckoutSession | null>(null);
  const [message, setMessage] = useState("Checking for an in-progress checkout...");

  useEffect(() => {
    const controller = new AbortController();

    async function findActiveSession() {
      // Shared demo-fan storage stands in for real authenticated identity in this prototype.
      let isDemoFanLoggedIn = false;

      try {
        isDemoFanLoggedIn = readDemoFanLoggedIn();
      } catch {
        setMessage(EMPTY_MESSAGE);
        return;
      }

      if (!isDemoFanLoggedIn) {
        setMessage(EMPTY_MESSAGE);
        return;
      }

      try {
        const response = await fetch(
          `/api/checkout/current?fanId=${encodeURIComponent(DEMO_FAN_ID)}&surface=mobile`,
          {
            cache: "no-store",
            signal: controller.signal,
          },
        );

        if (response.ok) {
          setSession((await response.json()) as CheckoutSession);
          setMessage("");
          return;
        }

        setMessage(EMPTY_MESSAGE);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        setMessage("No checkout in progress on this device. The resume check could not be completed.");
      }
    }

    void findActiveSession();

    return () => {
      controller.abort();
    };
  }, []);

  return (
    <main className="min-h-screen bg-[#f6f8fb] px-4 py-6 text-zinc-950 sm:px-6 sm:py-10">
      <div className="mx-auto flex w-full max-w-[430px] flex-col gap-4">
        <header className="rounded-[28px] border border-zinc-200 bg-white px-5 py-5 shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[#156064]">Gametime mobile</p>
              <h1 className="mt-2 text-3xl font-bold leading-tight text-zinc-950">Resume checkout</h1>
            </div>
            <div aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#156064] text-lg font-bold text-white">
              GT
            </div>
          </div>
          <p className="mt-4 text-base leading-7 text-zinc-600">
            Pick up an in-progress checkout from the shared demo fan account.
          </p>
        </header>

        {session ? (
          <section
            data-testid={CHECKOUT_TEST_IDS.resumeInProgressBanner}
            className="rounded-[28px] border border-zinc-200 bg-white p-5 shadow-sm"
          >
            <div className="rounded-3xl bg-zinc-950 p-5 text-white">
              <p className="text-sm font-medium text-zinc-300">In-progress checkout found</p>
              <p className="mt-2 text-3xl font-bold tracking-normal">Session {session.id.slice(0, 8)}</p>
              <p className="mt-3 text-sm leading-6 text-zinc-300">
                Continue on this phone with the latest ticket hold state.
              </p>
            </div>
            <Link
              data-testid={CHECKOUT_TEST_IDS.resumeInProgressLink}
              href={`/m/checkout/${session.id}`}
              className="mt-4 inline-flex min-h-14 w-full items-center justify-center rounded-2xl bg-[#156064] px-5 py-4 text-lg font-bold text-white shadow-sm outline-none transition hover:bg-[#0f4b4e] focus-visible:ring-4 focus-visible:ring-[#8fd7d2]"
            >
              Resume checkout
            </Link>
          </section>
        ) : (
          <section className="rounded-[28px] border border-zinc-200 bg-white p-5 shadow-sm">
            <div className="rounded-3xl bg-zinc-950 p-5 text-white">
              <p className="text-sm font-medium text-zinc-300">Mobile resume</p>
              <p className="mt-2 text-lg font-semibold leading-7">{message}</p>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
