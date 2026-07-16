import { simulateCheckoutEvent, type SimulateEvent } from "@/lib/checkout/state-machine";
import { getSession } from "@/lib/checkout/store";

type RouteParams = {
  params: Promise<{ id: string }>;
};

type SimulateBody = {
  event?: unknown;
};

function isSimulateEvent(value: unknown): value is SimulateEvent {
  return (
    value === "expire" ||
    value === "price_change" ||
    value === "payment_pending" ||
    value === "payment_failed" ||
    value === "reset"
  );
}

export async function POST(request: Request, { params }: RouteParams) {
  const { id } = await params;
  const body = (await request.json()) as SimulateBody;

  if (!isSimulateEvent(body.event)) {
    return Response.json({ error: "invalid_event" }, { status: 400 });
  }

  if (!getSession(id)) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const result = simulateCheckoutEvent(id, body.event);

  if (!result.ok) {
    // Preserve the state-machine reason so the UI can distinguish a blocked completed order from a generic failure.
    return Response.json({ error: result.error }, { status: 409 });
  }

  return Response.json(result.session);
}
