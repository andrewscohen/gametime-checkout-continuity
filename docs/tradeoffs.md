# Tradeoffs and Assumptions

With more time, the production version would replace each prototype shortcut below with the corresponding durable service, integration, or control.

- In-memory store: `lib/checkout/store.ts` keeps sessions in a process-global `Map`, while production would need a persisted database or distributed store with TTL cleanup and multi-instance consistency.
- Polling instead of push: web polls every 4000 ms and mobile every 3500 ms plus focus refresh, while production would likely use push, websocket, or SSE updates for lower-latency cross-surface changes.
- Simulated mobile route: `/m/checkout/[id]` proves the continuity contract in mobile web, while production would need native deep links, app session handling, and platform-specific recovery UX.
- Opaque resume link: `/m/checkout/<id>` keeps checkout details out of the URL, while production would need access controls, expiration rules, and abuse protections around bearer-style links.
- No encoded URL checkout state: the prototype avoids visible price, quantity, seat, or cart query parameters, while production would still need observability and debugging tools that do not leak those details through URLs.
- Stub fan identity: logged-in resume (`GET /api/checkout/current`) works off one hardcoded `fanId` behind a client-side, `localStorage`-persisted demo toggle, not real authentication. It proves the resume mechanism but not per-fan authorization; production needs real accounts, session/auth tokens, and server-verified identity rather than a shared browser flag standing in for "logged in."
- No real payment processor: `paymentService.authorize()` always returns success, while production would require processor integration, idempotency keys, retries, declines, reversals, and fraud handling.
- No real inventory reservation system: `inventoryService` returns a default price plus test overrides, while production would need live holds, seat availability, price feeds, and reservation release.
- Demo simulation endpoint: `/api/checkout/[id]/simulate`, including the `reset` event, can force state changes for testing; every event is rejected once a session is `completed` so the demo backdoor can't undo a real terminal order, but production would remove or far more strictly gate this behavior regardless.
- Share via clipboard/Web Share only: `copy-link`/`share` hand off the resume URL through the browser's own share surface, with no delivery confirmation or backend record; production reminder/notification flows (actual SMS/email) would need a real messaging integration and delivery tracking.
- Simple optimistic concurrency: the `version` guard prevents stale completes in this process, while production would enforce the same check transactionally with payment and inventory mutation.
- Minimal history shape: history entries contain only `at` and `event`, while production analytics would need structured event names, actor/surface metadata, and correlation ids.
- Ten-minute hold TTL: the state machine uses a fixed `SESSION_TTL_MS`, while production would derive hold windows from inventory partner rules and communicate exact deadlines consistently.
