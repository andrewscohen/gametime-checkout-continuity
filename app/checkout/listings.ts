import { formatMoney } from "@/lib/checkout-ui/money";

export type MockListing = {
  id: string;
  name: string;
  venue: string;
  category: string;
  displayPriceCents: number;
};

export const MOCK_LISTINGS: MockListing[] = [
  {
    id: "gt-sabrina-msg",
    name: "Sabrina Carpenter",
    venue: "Madison Square Garden - New York, NY",
    category: "Concert",
    displayPriceCents: 12500,
  },
  {
    id: "gt-knicks-celtics",
    name: "Knicks vs. Celtics",
    venue: "Madison Square Garden - New York, NY",
    category: "Basketball",
    displayPriceCents: 12500,
  },
  {
    id: "gt-yankees-mets",
    name: "Yankees vs. Mets",
    venue: "Yankee Stadium - Bronx, NY",
    category: "Baseball",
    displayPriceCents: 12500,
  },
];

// Compatibility alias for older checkout code; new shared UI uses formatMoney directly.
export const formatDollars = formatMoney;

export function getListingMeta(listingId: string) {
  return (
    MOCK_LISTINGS.find((listing) => listing.id === listingId) ?? {
      id: listingId,
      name: "Live event tickets",
      venue: "Gametime listing",
      category: "Tickets",
      displayPriceCents: 12500,
    }
  );
}
