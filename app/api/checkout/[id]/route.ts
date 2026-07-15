import { resumeCheckoutSession } from "@/lib/checkout/state-machine";

type RouteParams = {
  params: Promise<{ id: string }>;
};

function isSurface(value: string | null): value is "web" | "mobile" {
  return value === "web" || value === "mobile";
}

export async function GET(request: Request, { params }: RouteParams) {
  const { id } = await params;
  const url = new URL(request.url);
  const surface = url.searchParams.get("surface");

  if (!isSurface(surface)) {
    return Response.json({ error: "invalid_surface" }, { status: 400 });
  }

  const session = resumeCheckoutSession(id, surface);

  if (!session) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  return Response.json(session);
}
