const DEFAULT_PRICE_CENTS = 12500;
const PRICE_CHANGE_INCREMENT_CENTS = 1500;

const priceOverrides = new Map<string, number>();

// Intentional integration stubs; docs/tradeoffs.md lists the production inventory and payment concerns they replace.
export const inventoryService = {
  getCurrentPrice(listingId: string): number {
    return priceOverrides.get(listingId) ?? DEFAULT_PRICE_CENTS;
  },

  setCurrentPriceForTest(listingId: string, priceCents: number): void {
    priceOverrides.set(listingId, priceCents);
  },

  bumpCurrentPrice(listingId: string, incrementCents = PRICE_CHANGE_INCREMENT_CENTS): number {
    const nextPrice = this.getCurrentPrice(listingId) + incrementCents;
    priceOverrides.set(listingId, nextPrice);
    return nextPrice;
  },

  clearPriceOverridesForTest(): void {
    priceOverrides.clear();
  },
};

export const paymentService = {
  authorize(): { ok: true } {
    return { ok: true };
  },
};
