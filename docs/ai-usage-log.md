# AI Usage Log

Chronological record of how AI was used on this project, tagged by topic so
it can be regrouped into a topic-organized summary later if useful. Format
modeled on a prior project's AI usage log (kept for structure only, not
content — that was a different build).

**Mechanism note, since it's different from straight pairing:** most of the
implementation in this repo was written by Codex, dispatched in parallel
task batches ("rounds") through Ringer, a swarm-orchestration tool. Claude's
role was orchestrator, not typist: writing the spec each worker received,
choosing engine/reasoning effort, reading the actual diff before trusting a
green check, and integrating the result as a reviewed, hand-written commit.
Direct Claude-user conversation still drove every architectural decision;
Codex wrote code against those decisions once they were locked.

## 2026-07-15

**[workflow]** User had already run `docs/interview-prompt.md` in a separate
session and brought the resulting brief here, asking for it to become a
Ringer manifest. Before drafting anything, AI fetched the Gametime job
posting directly (rather than assume) to confirm the actual stack — Next.js,
TypeScript, React, Zustand/Redux Toolkit/React Query, Jest/RTL/Playwright,
WCAG 2.1 AA — and confirmed the posting explicitly lists Cursor/Claude/ChatGPT
as a plus, so AI-assisted development here is disclosed practice, not
something to downplay.

**[architecture]** Once the full `requirements.md` text was in hand, AI
surfaced three real open forks rather than deciding them silently, per the
user's own instruction to stay a participant in judgment calls: (1) mobile
surface — a simulated responsive web route vs. a minimal Expo/React Native
shell; user chose simulated, matching the spec's own allowance and the
2–3 hour budget; (2) session-validity check — polling on mount/focus vs.
SSE/websocket push; user chose polling, simpler and sufficient to make
transitions visible; (3) test depth — unit/scripted only vs. also a real
Playwright cross-surface e2e test; user chose to add Playwright despite the
added time risk, for the strongest frontend-role signal.

**[tooling]** AI did the purely mechanical project scaffolding itself
(`create-next-app`, Tailwind, Jest, Playwright, `npm install`) rather than
handing it to a worker. Reason: Codex's sandbox on this machine blocks
network entirely (confirmed against a prior lesson in Ringer's own
`MODEL-NOTES.md`), so dependency installation had to happen once, outside
any sandbox, specifically to prime the local npm package cache — every
worker afterward materialized dependencies with `npm ci --offline` in ~5
seconds, zero network calls.

**[backend]** Round 1 (Ringer → Codex, one task, high reasoning effort):
built the session state model, in-memory store, stub inventory/payment
services, all five `/api/checkout` routes, and six Jest unit tests,
including the duplicate-order race test (complete the same session twice
with the same version; first succeeds, second is rejected with
`already_completed`). Passed on the first attempt. AI read the actual diff
before integrating, not just the green check — confirmed the completion
guard's priority ordering was correct (`already_completed` takes precedence
over a stale-version conflict) and the HTTP status/error-shape contract was
clean.

**[tooling]** Reviewing round 1 surfaced a real, environment-specific bug:
`app/layout.tsx`'s `next/font/google` import needs network at build time,
which the sandbox blocks — the worker's own repeated build attempts failed
on this every time, though the actual gating check passed anyway, since
that check runs unsandboxed on the host machine with real network. Fixed at
the scaffold level (swapped to a system font stack) both to remove the
false blocker for every later round and because it's arguably the more
defensible performance choice anyway — no render-blocking webfont fetch.

**[frontend-web, frontend-mobile]** Round 2 (Ringer → Codex, two parallel
worktree tasks, disjoint file ownership): the web checkout surface
(`/checkout/[id]`, a Server Component fetching state before hydration plus
one small polling Client Component island) and the simulated mobile
deep-link surface (`/m/checkout/[id]`, visually distinct dark/teal styling).
Both specs shared one `data-testid` vocabulary up front so a later e2e test
could target either surface identically without guessing at markup. Both
passed first try; AI read the actual components before integrating (Server/
Client split, semantic HTML, `aria`/`role` usage, disabled states) rather
than trusting the build/lint check alone.

**[testing, docs]** Round 3 (Ringer → Codex, two parallel worktree tasks):
a three-scenario Playwright suite (cross-surface resume plus a price change
made on one device becoming visible on the other; duplicate-completion
blocking, tested via the API directly to avoid UI-timing flakiness;
expiration and payment-failure rendered as distinct, visible states) and the
submission docs (README plus four `docs/` files). The e2e spec was told
explicitly up front that it likely could not execute itself successfully
inside its own sandbox (the same port-binding limitation that caused the
font issue also blocks a locally-served test target) and that the real,
unsandboxed check was the actual verification — it wrote a correct spec
blind and the real run passed all three scenarios first try. The docs task
took one retry: a wording miss against AI's own content-validator script,
not an actual content gap — confirmed by reading the pre-retry draft, which
was already substantively accurate.

**[verification]** Beyond the executed checks, AI ran the full Playwright
suite again by hand after integrating, walked the API end to end with curl
(create → resume on mobile → simulate a price change → confirm a duplicate
completion attempt is blocked with the specific reason, not a generic
error), and did a full visual pass: no `chromium-cli` was available in this
environment, so AI wrote a small Playwright driver script instead, capturing
all nine session states across both surfaces and confirming zero console
errors and correct visual/accessibility treatment (banners paired with
text, visible focus states, disabled states) before calling the build done.

**[tooling]** Symlinked `ringer.py` onto `PATH` (`/opt/homebrew/bin`, since
`/usr/local/bin` on this machine is root-owned) so the swarm tool can be
invoked as `ringer` from any repo going forward, not only from inside its
own directory.

**[scope]** After watching the live demo, the user requested four
additions: a demo-only way to reset a session back to `held`; locking every
action once an order completes, plus a link back to the landing page; a
real share mechanism for the resume link; and true logged-in cross-device
resume (not link-only). On the share question, AI recommended copy-to-
clipboard plus the native Web Share API over a stubbed backend email/SMS
send — the assessment says to stub payment/auth/inventory, not add new
integrations that only look real, and the Web Share API triggers an
actually-real send (the device's own Messages/Mail apps) for near-zero
build cost. On logged-in resume, AI tied it back to the original brief's
own deferred fork ("share link vs. persisted resume for logged-in fans,"
already named as a "with more time" item in `docs/tradeoffs.md`) and
proposed a stub fan-identity mechanism, since real auth stays out of scope.
User confirmed: Reset locks along with every other action once an order
completes rather than staying available as an exception (matches real-
world semantics — a completed order isn't reversible, only a new one gets
created); share via copy-to-clipboard + Web Share API; and logged-in resume
via an explicit "simulate logged in" demo toggle rather than treating every
browser as already logged in, so both resume paths can be demoed side by
side.

**[backend]** Round 4a (Ringer → Codex, one task, high reasoning effort):
extends the backend — adds `fanId` to the session model, a `reset` dev
event, hardens `/simulate` so every dev event (including reset) is rejected
once a session is `completed`, and adds a fan-lookup endpoint
(`GET /api/checkout/current`) so a logged-in fan's other device can find an
in-progress session without the link. *Status as of this entry: running;
this section will be updated once the diff is reviewed and integrated.*
