# Changelog

All notable changes to API Time Machine. Versions are ordered newest first.

## [Unreleased]

## 0.1.0 (2026-12-12)

### Added

- Recorder: send any method/URL/body through browser fetch and store status, headers, body and duration on a tape; failures (including CORS blocks) are recorded as failure entries with the error attached.
- Replay simulator per recording: fixed delay plus jitter, forced HTTP error statuses with synthesized bodies, simulated network drops and offline, and replay of recorded failures, each labeled as simulated.
- Contract drift by dot path: drop a field, rename it, or change its type on replay, without ever modifying the stored recording.
- Cassette export and validated import (JSON, app-tagged, version 1), a seeded demo tape, and a copyable fetch snippet with the simulation baked in.
- Unit tests for entry matching, delay planning, simulation outcomes, drift and cassette validation. Built on the house `@monos/ui` kit with light/dark themes, GitHub Pages deployment, and the house-standard repository layout from day one.
