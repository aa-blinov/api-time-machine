# API Time Machine

Record real API responses into a cassette, then replay them locally with simulated delays, errors, outages and contract drift — no live API required.

[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Live site](https://img.shields.io/badge/live_site-GitHub_Pages-blue)](https://aa-blinov.github.io/api-time-machine/)

---

## Quick start

Hosted version: <https://aa-blinov.github.io/api-time-machine/> — it opens on a seeded tape of three recordings, so Replay works before you record anything.

From a clean machine, with Node 20 or newer:

```bash
npm install
npm run dev
```

Then open the local URL Vite prints (usually http://localhost:5173). The production build is `npm run build` into `dist/`, and `npm run preview` serves that build locally.

## What it does

- **Record real responses.** Pick a method, paste a URL (and a JSON body for POST/PUT/PATCH), press Send and record. Status, headers, body and duration land on the tape. The prefilled example hits a CORS-enabled public API; failures, including CORS blocks, are recorded as failure entries instead of vanishing.
- **Replay with a bent reality.** For the selected recording you can add fixed delay plus random jitter, force an HTTP error status with a synthesized error body, drop the connection, or go fully offline. Replays return the recorded body with an `x-time-machine: replayed` marker header, or throw a named simulated failure.
- **Drift the contract.** Drop a field, rename one (dot paths work, e.g. `user.name`), or change a field's type, and watch downstream code meet the new shape before the real API ships it.
- **Share cassettes.** Export the whole tape as JSON (tagged with the app name and a format version, so imports validate instead of corrupting), import it on another machine, and copy a replay snippet with the simulation baked in.
- **Seed tape included.** Three example recordings (a user fetch, an order creation, a status check) are loaded on first open so every control is explorable immediately.
- **Light and dark themes.** Built from the house `@monos/ui` kit (gruvbox theme), remembered across visits.

## Screenshots

| Recorder, tape and replay desk |
| :---: |
| ![API Time Machine with a seeded tape and the replay simulator](docs/screenshots/main.png) |

## Configuration

There is no config file; recordings and simulation options are the configuration.

| Option | Default | What it does |
| --- | --- | --- |
| Failure mode | None | HTTP error (status 500/502/503/429/404), network drop, or offline. |
| Delay / jitter | 250ms / +100ms | Added latency before the simulated response; jitter is uniform random on top. |
| Contract drift | Off | Drop a field, rename it, or change its type, by dot path. |
| Cassette format | JSON, version 1 | Export/import shape, validated on import (`app` tag plus version). |

## How it works

All decisions live in `src/lib/timeMachine.js`, with no DOM in sight: the entry model (method, path, status, headers, body, duration, recorded error), template matching for paths with `:param` segments, the delay planner, the drift applicators over parsed JSON, and cassette serialize/parse with validation. `simulate()` sleeps the planned delay, then resolves with the (possibly drifted) recording, resolves with a synthesized error body for HTTP simulation, or throws a typed `SimulatedFailure` for drop/offline/recorded failures. `src/App.svelte` is the browser shell on `@monos/ui` components: it fetches for real when recording (CORS permitting, failures recorded rather than lost), renders the tape, and runs replays through the same pure module the Node tests pin down.

## Development

```bash
npm ci              # bootstrap, from the committed lockfile
npm test            # unit tests for entries, matching, simulation, drift, cassettes
npm run check       # svelte-check over the Svelte sources
npm run build       # production build into dist/
npm run dev         # local development server
```

Before opening a pull request, also run the house-standard check from the `golden-repo` checkout (see `AGENTS.md`). CI runs the tests, the check and the build on every push and pull request; GitHub Pages deploys `dist/` from `main`.

## License

[MIT](LICENSE), © Alexander Blinov.
