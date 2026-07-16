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
extended the backend — added `fanId` to the session model, a `reset` dev
event, hardened `/simulate` so every dev event (including reset) is
rejected with `409 already_completed` once a session is `completed` (with
tests asserting zero mutation in that case, parametrized across all five
events), and added a fan-lookup endpoint (`GET /api/checkout/current`) so
a logged-in fan's other device can find an in-progress session without the
link. Passed first try, 14 tests (up from 6). AI read the actual diff
before integrating — confirmed the completion guard checks status before
attempting any mutation, the reset event correctly re-reads the live
inventory price rather than reusing a stale value, and the fan-lookup
store function correctly excludes completed/expired/failed sessions and
picks the most recently active match. Re-ran the full Playwright suite by
hand after integrating to confirm no regression from the backend changes.

**[docs]** Committed `docs/ai-usage-log.md` itself (this file) after the
user reviewed the drafted format and content.

**[frontend-web, frontend-mobile]** Round 4b (Ringer → Codex, two parallel
worktree tasks, disjoint file ownership): added the four requested UI
capabilities to both surfaces. Web gained a "Simulate: logged in as Demo
Fan" toggle (a small Client Component, `localStorage`-backed, reactive
across tabs via the native `storage` event plus a same-tab custom event
since `storage` alone doesn't fire in the tab that made the change) and an
in-progress-checkout banner on `/`; both `CheckoutLive.tsx` and
`MobileCheckoutLive.tsx` gained a reset button, a completion lock across
all five demo controls, a "Start another checkout" link, and copy-to-
clipboard plus a feature-detected native Web Share button (with
`AbortError` on user-cancel caught and silently ignored, not surfaced as an
error). A new `/m` landing page mirrors the same logged-in-resume flow for
mobile, reading the same shared `localStorage` flag, with a distinct empty
state when there's nothing to resume. Both tasks passed first try. AI read
the actual diffs before integrating — confirmed the SSR-safe pattern for
the toggle (`useSyncExternalStore` with a false server snapshot, avoiding a
hydration mismatch), the consistent `demoControlsDisabled` guard across all
five buttons on both surfaces, and that the mobile task correctly
duplicated the demo-fan constants as local values (expected, since strict
file ownership meant it couldn't import from the web task's files —
flagged as exactly the kind of duplication the planned DRY pass will
address).

**[docs]** Updated the README and three docs files to describe what was
actually built: the `reset` event and its completion lock in
`state-model.md`, the second (fan-lookup) resume path alongside the
existing link-based one in `resume-mechanism.md`, and the stub-identity and
share-mechanism tradeoffs in `tradeoffs.md`. Removed the now-stale "add
logged-in resume" item from the README's "with more time" list since it is
now built, replacing it with the honest remaining gap (real auth instead of
one hardcoded demo `fanId`).

**[verification]** Ran a scripted curl walkthrough of the new backend
behavior directly (fan lookup finds a session created with `fanId` from a
different surface; `reset` re-baselines both price fields to the live
price; every simulate event including `reset` correctly 409s with
`already_completed` and performs no mutation once a session is completed;
the fan lookup correctly stops returning a session once it's terminal),
then a full visual pass with a Playwright driver script covering the
logged-in toggle, the reset button, the copy-link clipboard contents, the
resume-in-progress banner on both landing pages within one shared browser
context (matching how the real "same fan, two devices" scenario would
share login state), the fully-locked completed state, and the mobile
landing's empty state when logged out. Zero real console errors — two
logged network-level 404s were Chromium's own logging of expected
"no active session yet" lookups, not application errors, confirmed by the
absence of any `pageerror` event and by the correct graceful-empty-state
screenshots either request produced.

**[scope]** User raised two follow-up requests for after this round lands:
(1) a DRY pass, specifically naming the near-duplicate demo-control button
markup and the parallel polling logic between `CheckoutLive.tsx` and
`MobileCheckoutLive.tsx` — AI agreed this is real and traced it to its
cause (disjoint-ownership parallel workers building against a shared
*contract*, not a shared *implementation*), and proposed extracting a
shared session-polling hook, a data-driven `DemoControls` component, a
shared `ShareLinkButtons` component, and shared status/testid constants,
while deliberately leaving the two surfaces' visual chrome unmerged since
that divergence is intentional. Sequencing: after round 4b lands, not
before, so the reset/lock/share duplication isn't extracted twice. (2)
Code comments and JSDoc across all files. AI pushed back on "all files,
unconditionally" rather than agreeing by default: blanket documentation on
self-explanatory code reads as generated noise to an experienced reviewer
and can undercut the "clean" signal the assessment explicitly grades for,
rather than reinforcing it. Recommended calibrating to the same
non-obvious-why principle used throughout this build — thorough JSDoc on
the state machine's transition rules and the shared abstractions coming
out of the DRY pass, little to none on self-explanatory glue code. User
agreed, adding explicitly: keep this whole project from getting more
complicated than it needs to be, and don't let a reviewer feel
overwhelmed. Both items are sequenced after this round: DRY first, then
documentation of the settled structure, not the other way around.

**[frontend-web, frontend-mobile]** DRY refactor (Ringer → Codex, one
consolidated task, high reasoning effort; this genuinely couldn't be
parallelized like earlier rounds, since it needed to change both surfaces
to consume the same new shared modules at once). AI wrote the spec against
its own analysis of both files rather than leaving the extraction boundary
to the worker's judgment: named the exact shared modules to create
(session-polling hook, thin action-fetch wrappers, a copy-and-share hook, a
data-driven `DemoControls` component, shared testid constants, the
duplicated money formatter and demo-fan helpers) and explicitly listed what
NOT to unify (each surface's layout/visual language, the deliberately
different banner copy, the different busy-state models), reasoning through
the actual files first so the spec carried judgment calls rather than
leaving them for the worker to guess at.

Passed first try. Reviewing the diff surfaced one genuinely subtle point
handled correctly without being asked twice: the web surface's original
error-fallback text (`request_failed_${status}`) differed from the mobile
surface's (`unknown_error`), so a single shared fetch wrapper needed one
canonical fallback — the worker chose `unknown_error` as the shared
default and then translated it back to the exact original
`request_failed_${status}` string specifically at the web call site,
preserving both surfaces' original copy exactly rather than quietly
homogenizing it.

AI's own verification went beyond the executed check: reran the full
existing Playwright suite by hand (unchanged, all three scenarios still
passing), and took a fresh set of screenshots across the same golden path
used for the round 4 visual pass, comparing them directly against the
pre-refactor images — pixel-identical output on every screenshot compared,
which is the actual proof this was a pure refactor and not a behavior
change wearing a refactor's clothing.

**[docs]** Comments and JSDoc pass (Ringer → Codex, one task, high
reasoning effort), the last planned phase. AI wrote the spec against its
own file-by-file read of the finished codebase rather than a generic
"use good judgment" instruction: it named exactly which functions carried
a genuinely non-obvious why (the state machine's five exported functions,
the fan-lookup's terminal-status exclusion, the SSR-safe Web Share
detection, the storage-event-only-fires-in-other-tabs reason behind the
demo-fan module's dual listeners, the deliberate absence of a webfont
import) and which files were self-explanatory glue not worth commenting
(the money formatter, the testid map beyond one file-level line, the
trivial route handlers that just validate and delegate). Passed first
try, 21 files touched, none outside the declared scope, test files
correctly left untouched. Reviewing the diff, the calibration held
consistently: state-machine.ts's five functions each got a real
paragraph on the actual design reasoning (why lazy recompute-on-read,
why status-specific failures are checked before the version guard, why
reset re-reads live price), while testids.ts got exactly the one line
specified and nothing per-constant, and use-copy-and-share.ts's two
comments (the hydration-safe pattern, the AbortError-is-not-an-error
note) were precisely the two things worth saying and nothing more.
Verified with the same full build/lint/unit/Playwright check as the DRY
pass, confirming this was genuinely comments-only.

This closes every item the user raised after the initial build: reset,
completion lock, share, logged-in resume, the DRY pass, and calibrated
documentation, each reviewed and verified before being called done
rather than taken on the worker's word.

## 2026-07-16

**[review]** A fresh Claude session (no context from the build itself)
reviewed the finished repo against the original requirements: read the
state machine, store, tests, e2e suite, and all docs, and independently
re-ran the full verification suite (tsc, eslint, 14 Jest tests,
production build, all 3 Playwright scenarios — all green). Verdict:
requirements fully covered, with four submission-polish findings — two
committed agent-orchestration scaffolding files (`AGENTS.md`/`CLAUDE.md`)
that would read as confusing leftovers to a human reviewer, no README
pointer to the `docs/` directory (leaving this log undiscoverable), a
hardcoded machine-specific LAN IP in `next.config.ts`, and no GitHub
remote yet.

**[tooling]** The first three fixes were applied directly rather than
dispatched through Ringer, deliberately: Ringer's own playbook exempts
git operations, one-shot few-line single-file edits, and prose authored
from the orchestrator's existing context, and all three fixes fall in
those categories. Removed the scaffolding files, added a "Project docs"
index section to the README, and made the dev-server LAN origin
env-driven (`DEV_LAN_ORIGIN=$(ipconfig getifaddr en0) npm run dev`)
instead of a hardcoded IP. Verified with the same full
build/lint/unit/Playwright pass used for every prior round.

**[tooling]** The env-var approach was superseded the same day: since the
share link is built client-side from `window.location.origin`, a reviewer
who opens the app from the `Network:` URL `npm run dev` prints gets
phone-openable links with zero configuration — the only friction was the
dev-server origin allowlist. `next.config.ts` now reads
`os.networkInterfaces()` and allows every non-internal IPv4 address
automatically (all of them, deliberately, to avoid guessing the right
interface on an unknown reviewer machine), and the README documents the
open-from-the-Network-URL step. AI proposed but recommended against a
more magical alternative — server-detecting one LAN IP and rewriting the
displayed link's origin when viewed from localhost — because auto-picking
a single interface (VPNs, container bridges, multiple NICs) can pick
wrong on a machine we don't control, and magic that misfires during a
reviewer's evaluation is worse than one documented step. User agreed.

**[backend, frontend-web, frontend-mobile]** While rehearsing the demo,
the user noticed expired sessions still accepted every demo event —
e.g. a price change could silently resurrect a dead hold, which models
nothing real. Agreed change: an expired hold is inert until explicitly
reset. Server-side, `simulateCheckoutEvent` now rejects every non-reset
event on an expired session with `409 { error: "expired" }` (mirroring
the completed lock); UI-side, both surfaces disable every demo control
except Reset while expired. Implementing it surfaced a second, latent
bug worth having on the record: `reset` never renewed `expiresAt`, so a
session that expired by genuinely passing its TTL (rather than via the
demo expire button) would flip straight back to expired on the next
poll after a reset. Reset now grants a fresh hold window, on the
reasoning that a reset is a brand-new hold. Five new unit tests
(parametrized non-reset rejection with zero mutation, plus a
TTL-expiry/reset/read-back sequence using explicit clock values) and
extended e2e assertions (controls disabled while expired, reset
re-enables completion). This was written directly rather than through
Ringer — it started as an investigation of observed behavior and the
diff spans state machine, both surfaces, and both test suites, so the
conversation itself was the spec. Verified live in the browser (button
disabled states and the reset round-trip) and with curl against the
API, plus the full build/lint/unit/Playwright pass. Because this is a
behavior change after the build evening, the README's timeline note
was amended to say so explicitly rather than leaving "submission
polish only" inaccurate.

**[backend]** The two-device demo rehearsal (iOS Simulator + desktop
Safari) caught a real concurrency bug: completing from the phone
failed with `version_conflict` even though nothing fan-meaningful had
changed. Root cause, reproduced with curl before touching any code:
`resumeCheckoutSession` versioned surface switches, and with both
surfaces polling (web 4s, mobile 3.5s) the `lastSurface` flip
ping-ponged the version on nearly every read — so one device's
invisible background poll invalidated the other device's honest
completion attempt. Fix: surface switches still append a history event
and update `lastSurface`, but no longer bump `version`; the token now
guards only fan-meaningful state (price, expiry, status). Analysis
confirmed every real protection survives — duplicate completion is
still blocked by the status check plus the version bump `complete`
itself performs, and complete-vs-price-change races still conflict
correctly. New unit regression test mirroring the curl repro, and the
cross-surface e2e test now ends by completing from the mobile page
while the web tab is live-polling (the exact flow that failed), then
asserts the completion propagates back to web by polling alone. The
prior JSDoc had documented surface-versioning as intentional
("callers can detect that another device refreshed the same hold") —
the demo showed that intention was wrong in practice, which is
exactly the kind of finding a live rehearsal exists to produce.
