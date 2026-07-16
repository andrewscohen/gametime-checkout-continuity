import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { CheckoutSession } from "@/lib/checkout/types";
import { getListingMeta } from "../listings";
import CheckoutLive from "./CheckoutLive";

// Checkout state must never be served stale, and the server render should include real session data before client JS runs.
export const dynamic = "force-dynamic";

type CheckoutPageProps = {
  params: Promise<{ id: string }>;
};

async function getSession(id: string): Promise<CheckoutSession> {
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const protocol = headerList.get("x-forwarded-proto") ?? "http";

  if (!host) {
    throw new Error("Missing request host while loading checkout session.");
  }

  const response = await fetch(`${protocol}://${host}/api/checkout/${id}?surface=web`, {
    // The route recomputes expiration and price drift on read, so a cached response would be incorrect checkout state.
    cache: "no-store",
  });

  if (response.status === 404) {
    notFound();
  }

  if (!response.ok) {
    throw new Error(`Unable to load checkout session: ${response.status}`);
  }

  return (await response.json()) as CheckoutSession;
}

export default async function CheckoutPage({ params }: CheckoutPageProps) {
  const { id } = await params;
  const session = await getSession(id);
  const listing = getListingMeta(session.listingId);

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-6 text-zinc-950 sm:px-6 lg:px-8">
      <div className="mx-auto grid w-full max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="checkout-title">
          <p className="text-sm font-semibold uppercase tracking-wide text-rose-700">Secure checkout</p>
          <h1 id="checkout-title" className="mt-2 text-3xl font-semibold tracking-normal text-zinc-950 sm:text-4xl">
            {listing.name}
          </h1>
          <p className="mt-2 text-sm leading-6 text-zinc-700">{listing.venue}</p>

          <CheckoutLive initialSession={session} listingName={listing.name} />
        </section>

        <aside className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm" aria-labelledby="summary-title">
          <h2 id="summary-title" className="text-lg font-semibold tracking-normal text-zinc-950">
            Order shell
          </h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-zinc-600">Listing</dt>
              <dd className="text-right font-medium text-zinc-950">{listing.name}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-zinc-600">Quantity</dt>
              <dd className="font-medium text-zinc-950">{session.quantity}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-zinc-600">Initial status</dt>
              <dd className="font-medium text-zinc-950">{session.status}</dd>
            </div>
          </dl>
          <p className="mt-5 text-sm leading-6 text-zinc-700">
            Keep this checkout open while your tickets are held. The mobile resume link is available in the main checkout
            panel.
          </p>
        </aside>
      </div>
    </main>
  );
}
