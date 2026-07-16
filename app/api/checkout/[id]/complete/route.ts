import { completeCheckoutSession } from "@/lib/checkout/state-machine";
import { getSession } from "@/lib/checkout/store";

type RouteParams = {
  params: Promise<{ id: string }>;
};

type VersionedBody = {
  version?: unknown;
};

export async function POST(request: Request, { params }: RouteParams) {
  const { id } = await params;
  const body = (await request.json()) as VersionedBody;
  const { version } = body;

  if (typeof version !== "number" || !Number.isInteger(version)) {
    return Response.json({ error: "invalid_version" }, { status: 400 });
  }

  if (!getSession(id)) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const result = completeCheckoutSession(id, version);

  if (!result.ok) {
    // The UI branches on these machine-readable reasons; HTTP 409 alone would lose the recovery path.
    return Response.json({ error: result.error }, { status: 409 });
  }

  return Response.json(result.session);
}
