import { createCheckoutSession } from "@/lib/checkout/state-machine";

type CreateCheckoutBody = {
  fanId?: unknown;
  listingId?: unknown;
  quantity?: unknown;
  surface?: unknown;
};

function isSurface(value: unknown): value is "web" | "mobile" {
  return value === "web" || value === "mobile";
}

export async function POST(request: Request) {
  const body = (await request.json()) as CreateCheckoutBody;
  const { fanId, listingId, quantity, surface } = body;

  if (typeof listingId !== "string" || listingId.length === 0) {
    return Response.json({ error: "invalid_listing_id" }, { status: 400 });
  }

  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity <= 0) {
    return Response.json({ error: "invalid_quantity" }, { status: 400 });
  }

  if (!isSurface(surface)) {
    return Response.json({ error: "invalid_surface" }, { status: 400 });
  }

  if (fanId !== undefined && fanId !== null && typeof fanId !== "string") {
    return Response.json({ error: "invalid_fan_id" }, { status: 400 });
  }

  const session = createCheckoutSession({
    fanId: fanId ?? null,
    listingId,
    quantity,
    surface,
  });

  return Response.json(session);
}
