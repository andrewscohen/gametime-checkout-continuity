"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CheckoutSession } from "@/lib/checkout/types";
import { MOCK_LISTINGS, formatDollars } from "./checkout/listings";

export default function Home() {
  const router = useRouter();
  const [busyListingId, setBusyListingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function startCheckout(listingId: string) {
    setBusyListingId(listingId);
    setError("");

    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId, quantity: 1, surface: "web" }),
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
  }

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-8 text-zinc-950 sm:px-6 lg:px-8">
      <section className="mx-auto flex w-full max-w-5xl flex-col gap-8">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-wide text-rose-700">Gametime web checkout</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-normal text-zinc-950 sm:text-5xl">
            Pick an event and keep checkout moving.
          </h1>
          <p className="mt-4 text-base leading-7 text-zinc-700">
            Start a web checkout session for a live event and continue through price, payment, and resume states.
          </p>
        </div>

        {error ? (
          <p className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900" role="alert">
            {error}
          </p>
        ) : null}

        <div className="grid gap-4 md:grid-cols-3">
          {MOCK_LISTINGS.map((listing) => {
            const isBusy = busyListingId === listing.id;

            return (
              <article
                className="flex min-h-64 flex-col justify-between rounded-lg border border-zinc-200 bg-white p-5 shadow-sm"
                key={listing.id}
              >
                <div>
                  <p className="text-sm font-medium text-zinc-600">{listing.category}</p>
                  <h2 className="mt-3 text-2xl font-semibold tracking-normal text-zinc-950">{listing.name}</h2>
                  <p className="mt-2 text-sm leading-6 text-zinc-700">{listing.venue}</p>
                </div>

                <div className="mt-6 flex flex-col gap-4">
                  <p className="text-lg font-semibold text-zinc-950">{formatDollars(listing.displayPriceCents)}</p>
                  <button
                    className="inline-flex min-h-11 items-center justify-center rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-800 focus:outline-none focus:ring-2 focus:ring-rose-700 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-zinc-400"
                    disabled={busyListingId !== null}
                    onClick={() => void startCheckout(listing.id)}
                    type="button"
                  >
                    {isBusy ? "Starting checkout" : "Start checkout"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
