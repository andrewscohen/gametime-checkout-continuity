"use client";

import { useStartCheckout } from "./StartCheckoutProvider";

type StartCheckoutButtonProps = {
  listingId: string;
};

export default function StartCheckoutButton({ listingId }: StartCheckoutButtonProps) {
  const { busyListingId, startCheckout } = useStartCheckout();
  const isBusy = busyListingId === listingId;

  return (
    <button
      className="inline-flex min-h-11 items-center justify-center rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-800 focus:outline-none focus:ring-2 focus:ring-rose-700 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-zinc-400"
      disabled={busyListingId !== null}
      onClick={() => void startCheckout(listingId)}
      type="button"
    >
      {isBusy ? "Starting checkout" : "Start checkout"}
    </button>
  );
}
