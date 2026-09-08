# Gametime Checkout Continuity

## What this is

This prototype shows a Gametime checkout session that can be started on web, resumed either from an opaque mobile link or automatically on a second device while "logged in," and kept consistent when inventory price, hold expiry, payment state, or duplicate completion attempts change the session. The implementation is intentionally small: a Next app creates an in-memory checkout session, renders `/checkout/[id]` for web and `/m/checkout/[id]` for mobile (with `/` and `/m` as each surface's landing page), and uses the API routes under `/api/checkout` as the only source of truth for session state. A demo control panel on both checkout pages lets a reviewer trigger every state, including a reset back to `held`, on demand; every control locks once an order actually completes.

## Demo

A checkout created on web, resumed on an iPhone via the mobile link. A price
change made mid-checkout surfaces on both surfaces and is accepted, then the
purchase completes from the phone — with every state change syncing across
devices through polling alone.



https://github.com/user-attachments/assets/9cb730ae-39e4-4ed5-a38e-d98bf564f026


## What changed since this demo

The demo above exposed a real gap: completion was guarded by status and version only, with no idempotency key. The second tap of a double click, or the retry after a dropped response, came back as an `already_completed` error or a version conflict instead of the same successful order, so a buyer could see a failure for a purchase that went through.

The successor build, StagePass (a fictional ticketing checkout in a separate repository), fixes that and extends the idea: one idempotency key per checkout session so a retry or a double tap returns the same order as success; atomic seat holds with a race that yields exactly one winner; signed, tamper-proof resume links plus signed-in auto-restore through one restore path; conflict resolution with Load latest and Keep mine; terminal session states enforced by a transition table; and a scenario panel that puts the server into each failure state on demand. That repository carries the full decision log and a walkthrough of every failure mode.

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

To try the cross-device flow on a real phone, open the app from the `Network:` URL that `npm run dev` prints (your machine's LAN IP) instead of `localhost`. The resume link is built from the page's own origin, so a link copied or shared from there opens directly on any device on the same Wi-Fi — the dev server already allows LAN origins automatically.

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
- `expired`: entered when a non-terminal session is read after `expiresAt`, or by the demo `expire` event. Completion is blocked with an `expired` error, and every demo event except `reset` is rejected — an expired hold is inert until explicitly reset, which also grants a fresh hold window.
- `completed`: entered only by `completeCheckoutSession` from `held` with a matching version. A second completion attempt is blocked with `already_completed` — and once completed, every demo `/simulate` event (including a dev-only `reset` back to `held`) is rejected the same way, with no mutation, so a finished order is genuinely terminal.

## How web and mobile resume the same session

The shared identifier is the session `id`, generated with `randomUUID()` and used as an opaque URL segment. The web page at `/checkout/[id]` server-fetches `/api/checkout/[id]?surface=web`; the mobile page at `/m/checkout/[id]` server-fetches `/api/checkout/[id]?surface=mobile`. The web client renders a resume link to `/m/checkout/<id>` instead of embedding checkout fields in the URL, with a copy button and, where the browser supports it, a native Web Share button. Both `CheckoutLive.tsx` and `MobileCheckoutLive.tsx` then keep reading the same API route: web polls every 4000 ms and on window focus, while mobile polls every 3500 ms and on window focus. Each read passes the current surface so the server can update `lastSurface` and append a `surface:web` or `surface:mobile` history event when it changes.

There is a second, parallel resume path for a fan who's logged in on both devices and never shares anything: a "Simulate: logged in as Demo Fan" toggle on the web landing page (`/`), persisted in `localStorage` and shared with the mobile landing page (`/m`). When it's on, either landing page calls `GET /api/checkout/current?fanId=...&surface=...`, which looks up that fan's most recent in-progress session and offers to resume it directly, no link required. Real authentication is out of scope for this prototype, so `fanId` is one hardcoded demo value behind a client-side toggle, not a real account — see `docs/resume-mechanism.md` for the full mechanism and `docs/tradeoffs.md` for what a real implementation would need instead.

## Handling stale inventory, price changes, and duplicate completion

The API uses a recompute-on-read pattern. `GET /api/checkout/[id]?surface=...` calls `resumeCheckoutSession`, which checks expiry, asks `inventoryService.getCurrentPrice(listingId)` for the latest price, records `price_changed` if the price moved, and updates `lastSurface` when needed. Completion is guarded by optimistic concurrency: `POST /api/checkout/[id]/complete` requires the client to send the session `version`, and `completeCheckoutSession` rejects stale held-session submissions with `version_conflict`. It also rejects non-held statuses before charging: `completed` becomes `already_completed`, `expired` stays expired, `price_changed` requires price acceptance first, and payment states block another completion.

## Tradeoffs

- In-memory storage instead of a real database: fast for a prototype, but sessions disappear when the server process restarts and are not shared across instances.
- Polling instead of push or websocket validity checks: simple and testable, but cross-surface updates arrive only on the next interval or focus event.
- Simulated mobile web route instead of a native app: enough to prove the continuity contract, but it does not exercise native deep links, push notifications, or app authentication.
- Opaque session-id link instead of encoding checkout state directly in the URL the way some ticketing sites do: keeps price, quantity, and listing details out of the URL, but requires a server lookup.
- Simulated inventory and payment services: useful for deterministic demos, but not a real reservation, pricing, payment, fraud, or fulfillment system.
- Stub fan identity for logged-in resume: one hardcoded `fanId` behind a client-side demo toggle proves the resume mechanism, but isn't real authentication or per-fan authorization.
- Share via clipboard/Web Share only: real, native sends with no backend delivery tracking, but no actual SMS/email integration behind it.

## Project docs

- [docs/state-model.md](docs/state-model.md) — the full state model, transition by transition, including the version guard and the demo reset.
- [docs/resume-mechanism.md](docs/resume-mechanism.md) — both resume paths (opaque link and logged-in lookup) and why checkout state stays out of the URL.
- [docs/tradeoffs.md](docs/tradeoffs.md) — every prototype shortcut and what a production version would replace it with.
- [docs/analytics-ab-strategy.md](docs/analytics-ab-strategy.md) — the event taxonomy and A/B design for measuring whether continuity actually improves conversion.
- [docs/ai-usage-log.md](docs/ai-usage-log.md) — a chronological record of how AI was used to build this, including the orchestration workflow and what was reviewed by hand at each step.

## What I would do with more time

- Add real push notifications or websocket/SSE updates for instant cross-surface changes.
- Persist sessions in a database with transactions, TTL cleanup, and multi-instance consistency.
- Replace the stub demo-fan toggle with real accounts, auth tokens, and server-verified per-fan authorization.
- Integrate real inventory holds and payment authorization, with idempotency keys around payment capture.
- Add analytics events for resume, price acceptance, completion, duplicate-blocking, and expiry so the continuity flow can be evaluated in an experiment.

## A note on timeline

The core build was a single evening (July 15, ~4 hours of commits). The following day's commits are submission polish — repo cleanup, docs indexing, dev-server demo ergonomics — plus two behavior changes found while rehearsing the demo on real devices: expired sessions now reject every demo event except `reset` (which grants a fresh hold window), and cross-surface reads no longer bump the concurrency version, which had let one device's background polling fail the other device's honest completion attempt with a false `version_conflict`. Both changes carry unit and e2e coverage, and `git log --stat` shows the split at a glance. The full build narrative, including how AI tooling was used at each step, is in [docs/ai-usage-log.md](docs/ai-usage-log.md).
