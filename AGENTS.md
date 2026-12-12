# AGENTS.md — agent context for `api-time-machine`

API Time Machine records real API responses into a local cassette (browser fetch, CORS permitting) and replays them under simulation: added delay/jitter, forced HTTP errors, dropped connections, offline, and contract drift (drop/rename/retype a field by dot path). Cassettes export and import as versioned JSON.

## Run / build / test

```bash
npm ci                            # install from the committed lockfile (Node >= 20)
npm run dev                       # Vite dev server
npm test                          # node tests/api-time-machine.test.mjs
npm run check                     # svelte-check over src/**/*.svelte
npm run build                     # production build into dist/
npm run preview                   # serve the production build locally
python ../golden-repo/scripts/housecheck.py --strict .   # house standard check
```

On this machine the sibling `golden-repo` directory is empty and the standard lives in `../_ref/golden-repo`, so the local command is `python ../_ref/golden-repo/scripts/housecheck.py --strict .`. In CI the pinned `house-style` workflow runs the same checker from `aa-blinov/golden-repo`.

## Where things live

| Path | What it is |
| --- | --- |
| `src/lib/timeMachine.js` | Pure model and simulation: entries, path templates, delay planning, `simulate`, contract drift, cassette serialize/parse, seed tape. No DOM. |
| `src/App.svelte` | The browser shell on `@monos/ui`: record form with real fetch, tape list, simulation controls, result well, snippet copy, cassette import/export. |
| `src/app.css` | Kit styles import plus Tailwind directives and the theme-switch guard. |
| `src/main.js` | Mounts `App.svelte`. Nothing else. |
| `tests/api-time-machine.test.mjs` | Plain-Node unit tests for matching, simulation outcomes, drift and cassette validation. |

## Commands

- `npm run dev` starts the Vite dev server.
- `npm test` runs the unit tests directly with Node, no bundling.
- `npm run check` runs `svelte-check`.
- `npm run build` produces the production bundle in `dist/` for GitHub Pages.

## Traps

- **CORS is the product boundary, not a bug.** Recording runs through browser fetch, so APIs without permissive CORS fail. Those failures are recorded as status-0 entries with the error attached, and replaying one throws a `recorded` SimulatedFailure. Do not "fix" this with a prayer to a public CORS proxy; the page must never send user traffic through a third party.
- **Drift never touches the stored entry.** `applyContract` parses a copy of the body; `simulate` returns drifted text without mutating `entry.body`. A mutation here corrupts the tape and makes experiments non-repeatable.
- **HTTP simulation resolves, outage simulation throws.** A forced 503 is a legitimate response; a drop/offline is not. Collapsing the two into one channel breaks client code paths that distinguish them, which is the entire point of the tool.
- **Concrete paths are their own templates.** A recording of `/v1/users/42` matches only `/v1/users/42` until someone edits the stored path to `/v1/users/:id`. `findEntry` is a utility for that edited shape; replay selection is by entry, not by matching live traffic.
- **Cassette format is a contract.** `{ app: 'api-time-machine', version: 1, entries }`; bump the version on shape changes and keep rejecting other versions loudly in `parseCassette`.
- **`@monos/ui` comes from GitHub**, as in `pixel-font-lab`: `"@monos/ui": "github:aa-blinov/monos-ui"`. `npm ci` fetches it in CI without credentials (the sibling projects prove the workflow), but a local npm configured with `allow-git: none` refuses git dependencies; install with `npm install --allow-git all` there.
- **Reach for a kit component before hand-rolling.** Tape rows are the one deliberate custom list; a second lookalike slider or select next to a kit one is a defect.

## Style / safety rails

- **Comments explain *why*, never *what*.**
- **No emojis**, in any file. The house style bans them and the checker fails the build.
- **Recordings stay local unless exported.** No uploads, no telemetry, no fetching anything except the URL the user typed into the record form.
- **Keep `src/lib/timeMachine.js` DOM-free** so `npm test` runs under plain Node; the fetch and clipboard code belongs in `App.svelte`.
