# Gametime Checkout Continuity

## What this is

This prototype shows a Gametime checkout session that can be started on web, resumed from an opaque mobile link, and kept consistent when inventory price, hold expiry, payment state, or duplicate completion attempts change the session. The implementation is intentionally small: a Next app creates an in-memory checkout session, renders `/checkout/[id]` for web and `/m/checkout/[id]` for mobile, and uses the API routes under `/api/checkout` as the only source of truth for session state.

## How to run it

Install dependencies:

```sh
npm ci
```

Start the dev server:

```sh
npm run dev
```

Open `http://localhost:3000`, pick a listing, and the app will create a checkout with `POST /api/checkout` before navigating to `/checkout/<session-id>`. The web checkout exposes a mobile resume link in the form `/m/checkout/<session-id>`.

Run unit tests:

```sh
npm test
```

Run Playwright tests:

```sh
npx playwright test
```

## The checkout session state model

The six statuses are defined in `lib/checkout/types.ts` and mutated in `lib/checkout/state-machine.ts`:

- `held`: the initial state from `createCheckoutSession`. A held session can complete successfully if the submitted `version` still matches the server copy. It can also move to `expired` on read after the hold TTL, to `price_changed` when the current inventory price differs, or to demo states through `/simulate`.
- `price_changed`: entered when `resumeCheckoutSession` sees a latest inventory price different from `currentPriceCents`, or when the demo `price_change` event is posted. The valid customer action is `acknowledge-price` with the current version, which copies `currentPriceCents` into `priceAtCreationCents` and returns to `held`.
- `payment_pending`: entered by the demo `payment_pending` event. Completion is blocked with a `payment_pending` error.
- `failed`: entered by the demo `payment_failed` event. Completion is blocked with a `failed` error.
- `expired`: entered when a non-terminal session is read after `expiresAt`, or by the demo `expire` event. Completion is blocked with an `expired` error.
- `completed`: entered only by `completeCheckoutSession` from `held` with a matching version. A second completion attempt is blocked with `already_completed`.

## How web and mobile resume the same session

The shared identifier is the session `id`, generated with `randomUUID()` and used as an opaque URL segment. The web page at `/checkout/[id]` server-fetches `/api/checkout/[id]?surface=web`; the mobile page at `/m/checkout/[id]` server-fetches `/api/checkout/[id]?surface=mobile`. The web client renders a resume link to `/m/checkout/<id>` instead of embedding checkout fields in the URL. Both `CheckoutLive.tsx` and `MobileCheckoutLive.tsx` then keep reading the same API route: web polls every 4000 ms and on window focus, while mobile polls every 3500 ms and on window focus. Each read passes the current surface so the server can update `lastSurface` and append a `surface:web` or `surface:mobile` history event when it changes.

## Handling stale inventory, price changes, and duplicate completion

The API uses a recompute-on-read pattern. `GET /api/checkout/[id]?surface=...` calls `resumeCheckoutSession`, which checks expiry, asks `inventoryService.getCurrentPrice(listingId)` for the latest price, records `price_changed` if the price moved, and updates `lastSurface` when needed. Completion is guarded by optimistic concurrency: `POST /api/checkout/[id]/complete` requires the client to send the session `version`, and `completeCheckoutSession` rejects stale held-session submissions with `version_conflict`. It also rejects non-held statuses before charging: `completed` becomes `already_completed`, `expired` stays expired, `price_changed` requires price acceptance first, and payment states block another completion.

## Tradeoffs

- In-memory storage instead of a real database: fast for a prototype, but sessions disappear when the server process restarts and are not shared across instances.
- Polling instead of push or websocket validity checks: simple and testable, but cross-surface updates arrive only on the next interval or focus event.
- Simulated mobile web route instead of a native app: enough to prove the continuity contract, but it does not exercise native deep links, push notifications, or app authentication.
- Opaque session-id link instead of encoding checkout state directly in the URL the way some ticketing sites do: keeps price, quantity, and listing details out of the URL, but requires a server lookup.
- Simulated inventory and payment services: useful for deterministic demos, but not a real reservation, pricing, payment, fraud, or fulfillment system.

## What I would do with more time

- Add real push notifications or websocket/SSE updates for instant cross-surface changes.
- Persist sessions in a database with transactions, TTL cleanup, and multi-instance consistency.
- Add authenticated logged-in resume in addition to the link-based flow.
- Integrate real inventory holds and payment authorization, with idempotency keys around payment capture.
- Add analytics events for resume, price acceptance, completion, duplicate-blocking, and expiry so the continuity flow can be evaluated in an experiment.
