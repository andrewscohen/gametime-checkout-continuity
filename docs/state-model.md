# Checkout State Model

The checkout model is defined by `CheckoutSession.status` in `lib/checkout/types.ts` and the transitions in `lib/checkout/state-machine.ts`. Sessions start with `version: 1`; every mutation made through `appendMutation` increments `version` and appends a history event.

## held

`held` means the tickets are reserved while the customer finishes checkout. `createCheckoutSession` always enters this state with the current inventory price copied to both `priceAtCreationCents` and `currentPriceCents`.

Valid actions from `held` are completion, read/resume, and the demo simulation controls. `completeCheckoutSession` can move it to `completed` only when the submitted version matches the stored session. `resumeCheckoutSession` can move it to `expired` if `expiresAt` has passed, or to `price_changed` if the inventory service now reports a different price.

## price_changed

`price_changed` means the server observed a different current price than the session's previous `currentPriceCents`. This can happen on `GET /api/checkout/[id]?surface=...` through `resumeCheckoutSession`, or through the demo `price_change` simulation event.

The intended valid action is `POST /api/checkout/[id]/acknowledge-price` with the current version. On success, the server records `price_acknowledged`, copies `currentPriceCents` to `priceAtCreationCents`, and returns the session to `held`. `completeCheckoutSession` rejects this status with `price_changed`.

## payment_pending

`payment_pending` represents a payment that is already processing. In this prototype it is entered only through the demo `payment_pending` simulation event.

The checkout cannot be completed from this state. `completeCheckoutSession` returns `payment_pending`, which the mobile UI explains as a signal not to submit another charge. Reads still refresh expiry, price, and surface history according to the resume logic.

## failed

`failed` represents a failed payment attempt. In this prototype it is entered only through the demo `payment_failed` simulation event.

The customer-facing completion action is not valid from this state. `completeCheckoutSession` returns `failed`, and the UI tells the user the checkout cannot be completed from that recovery link.

## expired

`expired` means the inventory hold is no longer valid. `resumeCheckoutSession` enters this state when the current time is later than `expiresAt` and the session is not already in the state machine's terminal set. The demo `expire` event can also force it.

Completion is invalid and returns `expired`. Resume reads still return the session and can update `lastSurface`, but the price refresh branch is skipped when the status is `expired`.

An expired hold is inert until it is explicitly reset: `simulateCheckoutEvent` rejects every demo event except `reset` with `{ ok: false, error: "expired" }`, and both surfaces disable the corresponding controls. A dead hold has no live price to change and no payment in flight, so the only meaningful move is starting it over.

## completed

`completed` means the order was confirmed by `completeCheckoutSession`. Entry requires the stored status to still be `held` and the submitted version to match. The prototype payment service always authorizes successfully, so the state machine records `completed` immediately after the guard checks pass.

A second completion attempt is invalid. `completeCheckoutSession` maps an existing `completed` status to `already_completed`, which is the duplicate-completion guard visible to the clients.

Once a session reaches `completed`, `simulateCheckoutEvent` rejects every demo event, including `reset`, with `{ ok: false, error: "already_completed" }` and performs no mutation at all. A completed order is genuinely terminal, even against the dev-only simulation backdoor.

## Demo reset

`reset` is a dev-only simulation event alongside `expire`, `price_change`, `payment_pending`, and `payment_failed`. It returns a session to `held`, re-reads the live price from `inventoryService` into both `currentPriceCents` and `priceAtCreationCents` (clearing any pending price change), and grants a fresh hold TTL window — a reset is a brand-new hold, and without the new `expiresAt` a session that had genuinely passed its TTL would flip straight back to `expired` on the next read. It lets a reviewer re-demo a different condition without creating a fresh session. Like every other demo event, it is blocked once the session is `completed`, and it is the only demo event still allowed once a session is `expired`.

## Version Guard

The `version` field is an optimistic-concurrency token. It starts at `1` and increments for fan-meaningful state changes: expiry, price change, price acknowledgement, completion, and simulated demo events. Both `/acknowledge-price` and `/complete` require a numeric integer `version` in the request body.

Surface switches are deliberately not versioned: they append a `surface:web`/`surface:mobile` history event and update `lastSurface`, but leave `version` untouched. Two surfaces polling the same session would otherwise ping-pong the version on every read, so another device merely looking at the session would be enough to fail an honest completion attempt with a false `version_conflict`. The guard protects against acting on stale fan-visible state, not against being observed.

The `/complete` route checks the version before mutating a held session so two devices cannot both complete against the same stale view. If another read or action changed the session first, the stale request returns `version_conflict`. If the status already changed to a blocking state such as `completed`, `expired`, `price_changed`, `payment_pending`, or `failed`, the route returns that status-specific error instead of completing.
