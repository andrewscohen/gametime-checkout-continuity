import LandingIdentity from "./checkout/LandingIdentity";
import StartCheckoutButton from "./checkout/StartCheckoutButton";
import StartCheckoutProvider from "./checkout/StartCheckoutProvider";
import { MOCK_LISTINGS, formatDollars } from "./checkout/listings";

export default function Home() {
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

        <LandingIdentity />

        <StartCheckoutProvider>
          <div className="grid gap-4 md:grid-cols-3">
            {MOCK_LISTINGS.map((listing) => {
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
                    <StartCheckoutButton listingId={listing.id} />
                  </div>
                </article>
              );
            })}
          </div>
        </StartCheckoutProvider>
      </section>
    </main>
  );
}
