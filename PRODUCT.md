# Product

<!-- impeccable:product-schema 1 -->

## Platform

Web. A single-page dev tool that runs entirely in the browser and is published on GitHub Pages. Recording uses the browser's own fetch, so it inherits the CORS rules of whatever API is targeted; replay is local computation with no server involved.

## Users

Developers who integrate external APIs and need to rehearse the bad days before users meet them: slow partners, 503s, dropped connections, and contract changes announced (or not) by a vendor. They work in a browser tab next to the code that consumes the API.

## Product Purpose

API Time Machine records real responses into a portable cassette, then replays them locally under simulated conditions: added latency and jitter, forced HTTP errors, dropped connections, full offline, and deliberate contract drift. Success is a teammate opening the exported cassette, pressing Replay, and watching their client meet the outage in a dev environment instead of in production.

## Positioning

Record-and-replay proxies exist as heavyweight interception tools with installs and certificates. API Time Machine is the browser-sized version: no installation, no MITM, just a tape you record from the page, bend with simulation controls, and share as JSON. What neighbors cannot copy by accident is the drift controls: renaming or retyping a field in the recording is a rehearsal for the API change you suspect is coming.

## Operating Context

The developer records a few real calls against a staging or sandbox API (or a CORS-enabled public one), exports the cassette into the repo or a ticket, and later replays it while their client code runs: first the happy path with a little delay, then the 503, then the dropped field, fixing each breakage before the vendor's real change lands.

## Capabilities and Constraints

Confirmed capabilities:

- Record any method/URL/body through browser fetch, storing status, headers, body (capped at 200KB), duration and timestamp; failures, including CORS blocks, are stored as failure entries.
- A tape of recordings with method, path, status and duration at a glance; select, delete, export and import whole cassettes as versioned JSON.
- Replay simulation per recording: delay plus jitter, HTTP error synthesis with selectable status, network drop, offline, and recorded-failure replay.
- Contract drift by dot path: drop a field, rename it, or change its type, applied to JSON bodies on replay and in the copied snippet.
- One-click fetch snippet export with the simulation baked in as comments and code.
- A seeded demo tape (user fetch, order creation, status check) so every control works before the first real recording.

Constraints that future work must preserve:

- Recording happens in the browser, so CORS is a hard boundary: blocked calls become recorded failures with the reason attached, never silent drops.
- Replay must be honest about provenance: simulated errors and replays carry markers (`x-time-machine` headers, labeled badges), and drift never modifies the stored recording.
- Cassette import validates instead of trusting: app tag, version and entry shape are checked, and malformed files fail with a readable message.
- Everything stays local by default; exporting a cassette is the only way data leaves the page, and it is an explicit button.

Explicitly not built, and not to be assumed: a system-wide HTTP proxy or MITM interception, request matching on bodies or auth headers for replay routing, a local server endpoint other apps can call, scheduled or looping replays, and any upload or sharing service for cassettes.

## Brand Commitments

The name API Time Machine in the top bar (`api-time-machine`) with the descriptor "Record. Replay. Recreate outages." The voice is plain and operational: buttons say "Send and record" and "Replay", failures say which kind they are. The cassette JSON format (`app: api-time-machine`, version 1) is a public contract; changing its shape is a version bump, not a refactor.

## Evidence on Hand

Real and verifiable in this repository: the running tool (`src/App.svelte` on `@monos/ui`), the pure cassette/simulation module and its unit tests (`tests/api-time-machine.test.mjs`, 11 checks), the production build into `dist/`, the screenshot in `docs/screenshots/main.png`, and the deployed site at <https://aa-blinov.github.io/api-time-machine/>.

Not on hand, and not to be invented: claims about intercepting non-browser traffic (impossible from a web page), timings from anyone's production incident, or compatibility with specific vendor APIs beyond the CORS note. There is no telemetry in the product.

## Product Principles

1. **Record reality, replay fiction, label both.** The recording is evidence; the simulation is a rehearsal, and every surface says which is which.
2. **Failures are first-class recordings.** A CORS block or a 503 on tape is more useful than a silent empty state.
3. **Drift is a feature, not corruption.** Changing a field on replay is the point; the stored recording stays pristine so experiments are repeatable.
4. **Built on the house kit.** Chrome comes from `@monos/ui`; the cassette model stays framework-free underneath so Node tests pin the semantics.
5. **Cassettes travel as files.** JSON in, JSON out, validated on the way in; no accounts, no sync, no server in the loop.

## Accessibility & Inclusion

Tape entries are real buttons with status in text, simulation controls are labeled native/select/slider inputs reachable by keyboard, results announce through visible status text, and themes come from the kit with a persisted choice. Known limits, stated honestly: replay timing is visual (a spinner state and measured durations are shown, but there is no textual playback progress), the response body preview is plain text without syntax assistance, and recording requires an API that permits the browser origin, which the UI states rather than hides.
