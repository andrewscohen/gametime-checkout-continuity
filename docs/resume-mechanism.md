# Resume Mechanism

The resume mechanism is intentionally centered on one opaque server-side session id. `createCheckoutSession` generates the id with `randomUUID()`, stores the full `CheckoutSession` in the in-memory store, and returns that session to the web flow.

The web checkout page is `/checkout/[id]`. On the server, `app/checkout/[id]/page.tsx` fetches `/api/checkout/[id]?surface=web` with `cache: "no-store"` and passes the returned session into `CheckoutLive.tsx`. The client renders a resume link containing only `/m/checkout/<id>`.

Opening that link on another device loads `app/m/checkout/[id]/page.tsx`. That page fetches `/api/checkout/[id]?surface=mobile`, again with `cache: "no-store"`, and passes the full server-resolved session into `MobileCheckoutLive.tsx`. The mobile URL does not contain price, quantity, listing name, selected seats, or cart fields. It contains only the lookup id.

That is a deliberate tradeoff against encoding checkout state directly in URL query parameters the way some ticketing sites do, where values such as price, quantity, seat, and cart id can be visible in the URL. This prototype does not do that because an opaque id keeps price and personal-adjacent checkout details out of browser history, logs, screenshots, share previews, and copied links. The cost is one extra server round-trip to resolve the id into the current checkout state.

Both surfaces learn whether the session is still valid by reading the API, not by trusting local state. `GET /api/checkout/[id]?surface=web|mobile` calls `resumeCheckoutSession`. That function recomputes important validity on read: it marks a non-terminal session `expired` when `expiresAt` has passed, refreshes `currentPriceCents` from `inventoryService.getCurrentPrice(listingId)`, moves the session to `price_changed` when the latest price differs, and records `lastSurface` when the read came from a different surface.

The clients also keep polling after the initial server render. `CheckoutLive.tsx` does an immediate mount poll, then polls every 4000 ms, and polls again when the browser window receives focus. `MobileCheckoutLive.tsx` performs an immediate poll, then polls every 3500 ms, and also refreshes on window focus. Those reads are what let a price change, expiry, completion, or surface switch on one page become visible on the other without re-encoding any checkout state into the link.
