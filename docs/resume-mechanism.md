# Resume Mechanism

The resume mechanism is intentionally centered on one opaque server-side session id. `createCheckoutSession` generates the id with `randomUUID()`, stores the full `CheckoutSession` in the in-memory store, and returns that session to the web flow.

The web checkout page is `/checkout/[id]`. On the server, `app/checkout/[id]/page.tsx` fetches `/api/checkout/[id]?surface=web` with `cache: "no-store"` and passes the returned session into `CheckoutLive.tsx`. The client renders a resume link containing only `/m/checkout/<id>`.

Opening that link on another device loads `app/m/checkout/[id]/page.tsx`. That page fetches `/api/checkout/[id]?surface=mobile`, again with `cache: "no-store"`, and passes the full server-resolved session into `MobileCheckoutLive.tsx`. The mobile URL does not contain price, quantity, listing name, selected seats, or cart fields. It contains only the lookup id.

That is a deliberate tradeoff against encoding checkout state directly in URL query parameters the way some ticketing sites do, where values such as price, quantity, seat, and cart id can be visible in the URL. This prototype does not do that because an opaque id keeps price and personal-adjacent checkout details out of browser history, logs, screenshots, share previews, and copied links. The cost is one extra server round-trip to resolve the id into the current checkout state.

Both surfaces learn whether the session is still valid by reading the API, not by trusting local state. `GET /api/checkout/[id]?surface=web|mobile` calls `resumeCheckoutSession`. That function recomputes important validity on read: it marks a non-terminal session `expired` when `expiresAt` has passed, refreshes `currentPriceCents` from `inventoryService.getCurrentPrice(listingId)`, moves the session to `price_changed` when the latest price differs, and records `lastSurface` when the read came from a different surface.

The clients also keep polling after the initial server render. `CheckoutLive.tsx` does an immediate mount poll, then polls every 4000 ms, and polls again when the browser window receives focus. `MobileCheckoutLive.tsx` performs an immediate poll, then polls every 3500 ms, and also refreshes on window focus. Those reads are what let a price change, expiry, completion, or surface switch on one page become visible on the other without re-encoding any checkout state into the link.

## A second resume path: logged-in, no link required

The link-based mechanism above answers "how does a fan who was handed a link resume the same session." It does not answer the other resume scenario the original brief raised: a fan already logged in on both devices, who never sends themselves anything. For that case, `GET /api/checkout/current?fanId=<id>&surface=web|mobile` looks up `fanId`'s most recent non-terminal session via `findActiveSessionByFanId` and resolves it through the same `resumeCheckoutSession` logic as the link path, so expiry and price drift are applied identically either way.

Real authentication is out of scope for this prototype, so `fanId` is a single hardcoded stub (`demo-fan-1`) gated behind a client-side "Simulate: logged in as Demo Fan" toggle, persisted in `localStorage` and shared across tabs. Both the web landing page and the new mobile landing page (`/m`) read that same flag: when it's on, each surface checks for an in-progress session on load and offers to resume it directly, with no link ever involved. This is deliberately a second, parallel path rather than a replacement for the link, since the link-based flow still covers the "hand it to a different, not-logged-in surface" case the fan-lookup path cannot.
