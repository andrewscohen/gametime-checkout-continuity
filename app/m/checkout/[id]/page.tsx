import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { CheckoutSession } from "@/lib/checkout/types";
import MobileCheckoutLive from "./MobileCheckoutLive";

// Checkout state must never be served stale, and the server render should include real session data before client JS runs.
export const dynamic = "force-dynamic";

type MobileCheckoutPageProps = {
  params: Promise<{ id: string }>;
};

function getRequestOrigin(headerList: Headers): string {
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const proto =
    headerList.get("x-forwarded-proto") ?? (host?.startsWith("localhost") || host?.startsWith("127.0.0.1") ? "http" : "https");

  if (!host) {
    return "http://localhost:3000";
  }

  return `${proto}://${host}`;
}

async function fetchSession(id: string): Promise<CheckoutSession> {
  const headerList = await headers();
  const origin = getRequestOrigin(headerList);
  const response = await fetch(`${origin}/api/checkout/${encodeURIComponent(id)}?surface=mobile`, {
    // The route recomputes expiration and price drift on read, so a cached response would be incorrect checkout state.
    cache: "no-store",
  });

  if (response.status === 404) {
    notFound();
  }

  if (!response.ok) {
    throw new Error("Unable to load checkout session");
  }

  return (await response.json()) as CheckoutSession;
}

export default async function MobileCheckoutPage({ params }: MobileCheckoutPageProps) {
  const { id } = await params;
  const session = await fetchSession(id);

  return (
    <main className="min-h-screen bg-[#f6f8fb] px-4 py-6 text-zinc-950 sm:px-6 sm:py-10">
      <div className="mx-auto flex w-full max-w-[430px] flex-col gap-4">
        <header className="rounded-[28px] border border-zinc-200 bg-white px-5 py-5 shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[#156064]">Gametime mobile</p>
              <h1 className="mt-2 text-3xl font-bold leading-tight text-zinc-950">Resuming your checkout</h1>
            </div>
            <div aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#156064] text-lg font-bold text-white">
              GT
            </div>
          </div>
          <p className="mt-4 text-base leading-7 text-zinc-600">
            We found this ticket hold from another device. Review the latest state before continuing.
          </p>
        </header>

        <MobileCheckoutLive initialSession={session} />
      </div>
    </main>
  );
}
