---
name: API Time Machine
description: Visual system for API Time Machine, built on the @monos/ui kit with the gruvbox theme in light and dark modes.
colors:
  canvas: "#282828"
  surface: "#3c3836"
  ink: "#ebdbb2"
  ink-soft: "#b1a491"
  line: "#504945"
  accent: "#83a598"
  danger: "#fb4934"
typography:
  body:
    fontFamily: "\"Medeo Mono\", ui-monospace, SFMono-Regular, monospace"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.6
  title:
    fontFamily: "\"Medeo Mono\", ui-monospace, SFMono-Regular, monospace"
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
rounded:
  md: "8px"
spacing:
  sm: "8px"
  md: "16px"
---

# Design system: API Time Machine

## Overview

**Creative North Star: "The tape deck, labeled"**

API Time Machine is a workbench built entirely from the owner's `@monos/ui` kit, in the gruvbox theme, dark by default with a persisted light mode, exactly like its sibling projects. The metaphor is a tape deck for HTTP: a recorder on the left, the tape in the middle, and a playback desk on the right where you bend the recording with delay, failure and drift before pressing Replay. Chrome stays quiet monospace on warm surfaces; the only saturated signals are status badges, because a 503 should look different from a 200 at a glance.

Key characteristics:

- Built from kit components: Button, SegmentedControl, SelectField, TextField, Slider, Badge and Toaster.
- Bordered `bg-surface` panels on the `bg-canvas` ground; response bodies sit in `bg-canvas` wells.
- Status is always text plus tone (badge words like 200, 503, ERR), never color alone.
- Flat: no shadows. Depth is panel contrast plus the ink border on the selected tape entry.

## Colors

The kit's gruvbox tokens carry the values (frontmatter shows the dark set; light mode swaps to the warm paper ramp).

### Semantic tokens

- **Canvas** (`#282828` dark): the page ground and the wells behind response bodies.
- **Surface** (`#3c3836` dark): panels.
- **Ink scale** (`#ebdbb2`, `#b1a491` dark): text, soft text, faint meta text (durations, byte counts, URLs).
- **Line** (`#504945` dark): every 1px border. The selected tape entry swaps it for ink.
- **Status tones** (kit tokens): success for 2xx, accent for 3xx, warning for 4xx, danger for 5xx and recorded failures. Badges carry the numeral, so tone is decoration on top of information.

### Named rules

**The kit rule.** If a control exists in `@monos/ui`, API Time Machine uses it instead of hand-rolling a lookalike. Custom markup stays for tape rows, which are product-shaped lists, not generic controls.

**The ground rule.** Response bodies and recorded errors sit on `bg-canvas` wells inside their panels; a failed simulation swaps the well for a danger border, because the result is an error state, not a response.

## Typography

**Display Font:** Medeo Mono (the kit's monospace), bold for the wordmark and the selected path
**Body Font:** Medeo Mono, ui-monospace fallback stack from the kit preset

Hierarchy, real values:

- **Wordmark:** 16-18px semibold — `api-time-machine` plus a faint descriptor.
- **Panel heading:** 12px semibold uppercase, tracked — Record a request, Tape, Simulate, Contract drift.
- **Selected path:** 14px bold — the entry being replayed reads as a title.
- **Body and controls:** kit sizes via components (sm 12px), tabular numbers for durations, statuses and byte counts everywhere.
- **Response/error text:** 12px, relaxed leading, horizontally scrollable JSON, never wrapped mid-token.

## Layout

Two columns on wide screens: a 420px working column (record panel over the tape list) and the flexible replay desk beside it (selected entry header, simulation controls, result). Below the large breakpoint everything stacks: record, tape, replay. The tape list scrolls internally at 320px max height so long cassettes do not push the recorder off screen. Simulation controls split into failure/delay on the left and their dependent fields (error status, drift inputs) appearing only when the mode needs them.

## Elevation & Depth

Flat, per the kit. No shadows anywhere. Separation is border plus surface contrast; selection is the ink border on the tape row; failure is the danger border around the result well.

## Shapes

One radius strategy, the kit's: `rounded-ui` (8px) on panels, buttons and fields, 6px nowhere else needed. Tape rows are full-width buttons with the same radius. No pills except inside kit components themselves.

## Components

### Buttons

Kit `Button`: primary for Send and record and Replay (the two verbs of the product), secondary for Export cassette, Import and Copy fetch snippet, danger icon-only for Delete recording. The tape actions form one row: two equal halves plus the icon button, full attention on export/import symmetry.

### Tape rows

Each recording is a button row: method badge, truncated path, duration, status badge. The row navigates the whole app, so it takes the selected-ink border and remains legible truncated. Status numerals ride in badges at row right.

### Simulation controls

Failure mode is a kit `SegmentedControl` (None, HTTP error, Drop, Offline); the error-status select appears only in HTTP error mode. Delay and jitter are kit `Slider`s with millisecond formats. Drift is a kit `SelectField` plus conditional text fields for the dot-path and the replacement name, so contract surgery reads as form fields, not code.

### Result well

A `bg-canvas` well carrying a meta row (status badge, measured duration, header count, replayed/simulated badge) over the body text. Simulated failures replace it with a bordered danger box naming the failure kind in words before the message.

## Do's and Don'ts

### Do:

- **Do** reach for a kit component first; hand-rolled controls need a reason the kit cannot cover.
- **Do** keep durations, statuses and byte counts tabular; a tape list is compared by scanning columns.
- **Do** label simulated outcomes as simulated ("simulated error" badge, replayed marker header) so nobody mistakes a drill for an incident.

### Don't:

- **Don't** color-code status without the numeral beside it; badges always carry the number or ERR word.
- **Don't** hide the failure controls behind a disclosure; the modes are the product, visible beats clever.
- **Don't** add shadows, gradients or celebration animation on replay; a replay is a measurement.
- **Don't** put chrome colors inside the result well; the body shown is the (possibly drifted) recording, byte for byte.
