# Analytics and A/B Strategy

The goal is to measure whether checkout continuity improves conversion without increasing slow, stale, or duplicate purchase attempts. Events should be emitted by the server where possible so they reflect accepted state changes rather than only client intent.

## Event Taxonomy

- `session_created`: emitted after `POST /api/checkout` creates a session. Key properties: `sessionId`, `listingId`, `quantity`, `surface`, `priceAtCreationCents`, `createdAt`, `expiresAt`, `version`, `experimentVariant`.
- `session_resumed`: emitted when `GET /api/checkout/[id]?surface=...` reads an existing session. Key properties: `sessionId`, `surface`, `previousLastSurface`, `lastSurface`, `status`, `version`, `resumedAt`, `isSurfaceSwitch`, `experimentVariant`.
- `price_change_shown`: emitted when a read or UI state exposes `price_changed`. Key properties: `sessionId`, `surface`, `oldPriceCents`, `currentPriceCents`, `version`, `shownAt`.
- `price_change_accepted`: emitted after `/acknowledge-price` succeeds. Key properties: `sessionId`, `surface`, `acceptedPriceCents`, `previousVersion`, `newVersion`, `acceptedAt`.
- `session_expired`: emitted when `resumeCheckoutSession` changes status to `expired` or when the demo expire path is used in non-production tests. Key properties: `sessionId`, `surface`, `expiresAt`, `expiredAt`, `version`.
- `payment_failed`: emitted when the session enters `failed`. Key properties: `sessionId`, `surface`, `version`, `failedAt`, `reason`.
- `order_completed`: emitted after `/complete` succeeds. Key properties: `sessionId`, `surface`, `listingId`, `quantity`, `finalPriceCents`, `createdAt`, `completedAt`, `version`, `lastSurface`.
- `order_duplicate_blocked`: emitted when `/complete` returns `already_completed`. Key properties: `sessionId`, `surface`, `attemptedVersion`, `currentVersion`, `attemptedAt`, `lastSurface`.

## Metrics

Primary metric: completion rate among sessions resumed on a second surface versus sessions that were not resumed on a second surface. A second-surface resume is a `session_resumed` event where `surface` differs from the session's earlier `lastSurface` history.

Guardrail metrics should include time from creation to completion, expiry rate, price-change acceptance rate, payment-failure rate, duplicate-completion-block rate, and completion attempts that return `version_conflict`.

## A/B Test

Split at the fan or session level before checkout starts. The control variant creates the same checkout session but does not surface the mobile resume link in the web UI. The treatment variant shows the full continuity flow, including the `/m/checkout/<id>` link and the same server-side resume behavior.

Device switching is captured with `session_resumed.surface` plus the session's `lastSurface` progression. For each session, compare the sequence of resume events and the stored `lastSurface` changes: a web-created session later read with `surface=mobile` is a switch, and a later `surface=web` read is a switch back. Analysis should segment conversion by whether any switch happened, which surface completed the order, and whether the final completion followed a price change, expiry warning, or version conflict.

The experiment should evaluate the treatment both overall and within the switching subgroup. The overall view shows whether surfacing continuity helps or distracts all users; the switching subgroup shows whether the feature solves the intended recovery case.
