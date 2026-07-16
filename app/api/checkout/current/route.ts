import { resumeCheckoutSession } from "@/lib/checkout/state-machine";
import { findActiveSessionByFanId } from "@/lib/checkout/store";

function isSurface(value: string | null): value is "web" | "mobile" {
  return value === "web" || value === "mobile";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const fanId = url.searchParams.get("fanId");
  const surface = url.searchParams.get("surface");

  // Logged-in-fan resume complements bearer-style links; both fan identity and surface are needed to pick and stamp the right active hold.
  if (!fanId) {
    return Response.json({ error: "missing_fan_id" }, { status: 400 });
  }

  if (!isSurface(surface)) {
    return Response.json({ error: "invalid_surface" }, { status: 400 });
  }

  const activeSession = findActiveSessionByFanId(fanId);

  if (!activeSession) {
    return Response.json({ error: "no_active_session" }, { status: 404 });
  }

  const session = resumeCheckoutSession(activeSession.id, surface);

  if (!session) {
    return Response.json({ error: "no_active_session" }, { status: 404 });
  }

  return Response.json(session);
}
