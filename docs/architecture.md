# Architecture

API Time Machine is a pure cassette model with a browser shell that does the two things a page can do honestly: fetch (CORS permitting) and simulate. Everything that decides what a replay means is in `src/lib/timeMachine.js` and is tested under plain Node.

## The cassette

An entry is plain JSON: method, url, derived path, status, headers, body text, duration, an optional error string, and a timestamp, plus a generated id. Status 0 with an error means the recording attempt itself failed; that distinction is load-bearing, because replaying a recorded failure should fail again in the same way, not fabricate a response.

Paths double as templates: a segment starting with `:` captures one path segment, which is what `findEntry` matches on. A recording made from a concrete URL like `/v1/users/42` matches only that path until someone edits the stored path to `/v1/users/:id`. Replay in the UI is selected by entry rather than by matching live traffic, so the matcher is a utility for future interception work and for imports, not a runtime router.

Cassettes serialize as `{ app: 'api-time-machine', version: 1, exportedAt, name, entries }`. `parseCassette` validates the tag, the version and the entries array before trusting anything, and rebuilds entries through the same `createEntry` normalizer the recorder uses, so imported tapes and recorded tapes are indistinguishable downstream.

## The simulation

`simulate(entry, options)` is the whole replay semantics. It sleeps a planned delay (base plus uniform jitter from an injectable rng), then resolves down one of three paths. Outage simulations (offline, network drop, and replaying a recorded failure) throw a typed `SimulatedFailure`, because a dropped connection is not a response. HTTP-error simulation resolves with a synthesized body and status, because a 503 is a response a client must handle. The clean path returns the recorded status and headers with an `x-time-machine: replayed` marker, and the body passed through `applyContract`.

Contract drift is deliberately small: parse the JSON body, locate a dot path, then drop the field, rename it, or change its type (number to string, numeric string to number, and similar total conversions). Unparseable bodies and missing fields pass through unchanged, so a drift that cannot apply never corrupts the recording it was asked to break. The stored entry is never mutated; drift is computed per replay.

## The shell

`App.svelte` owns the browser realities the model cannot: `fetch` for recording (with failures captured as entries rather than toasts alone), tape selection, the segmentation of failure modes into controls, clipboard copy for the fetch snippet, and cassette import/export through file inputs and downloads. Components come from `@monos/ui` (Button, Badge, SegmentedControl, SelectField, Slider, TextField, Toaster) on the kit's Tailwind preset, the same stack as the sibling projects.

## Stack: Svelte plus the house kit

Svelte owns rendering and the kit owns the look, which keeps the framework out of the model: `src/lib/timeMachine.js` stays plain dependency-free JavaScript that Node tests directly, including the timer-based simulation with short real delays. Vite is only the dev server and bundler for `dist/`, which GitHub Pages deploys; the relative `base` keeps that bundle working under the `/api-time-machine/` sub-path.
