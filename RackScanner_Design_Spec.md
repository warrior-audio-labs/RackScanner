# Rack Scanner — Design Spec

Version 1 design, co-designed with the owner on 2026-12-12 (questions
one at a time). Build contract. Builder details are marked and
tunable after testing.

## Identity

- Name: **Rack Scanner**
- Brand: Warrior Audio Labs
- Licence: **Apache-2.0**, open-source release on GitHub (owner decision)
- Form: **standalone desktop app** (Tauri shell, no Electron) with a
  **TypeScript web front-end**, plus an **optional CLI mode** running
  the same audit engine headless.

## Purpose in one paragraph

Rack Scanner audits VCV Rack plugin modules for RackAccess
accessibility and reports violations with concrete fix
recommendations. It encodes the hard-won rules from the Warrior
panel audits and `Designing for Rec Access.md` (workspace root) as
automated checks a developer can run before release: spoken naming,
tab order versus panel order, panel geometry, artwork agreement,
menu text-field traps, dead controls, mouse-only interactions, and
spoken-value quality. The tool itself must be exemplary to use by
ear — it is built for blind and sighted developers alike.

## Users and modes

- **Primary user:** VCV plugin developers (including the owner)
  checking a module before release.
- **Source mode (full audit):** target is a plugin project folder.
  The engine parses `plugin.json`, C++ sources (`config*` calls,
  widget creation, menus, quantities) and panel SVG, and runs the
  full rule catalogue.
- **Package mode (reduced audit):** target is a `.vcvplugin` file.
  The engine unzips it and checks manifest validity and panel
  artwork geometry/labels only; source-level rules are reported as
  “not available in package mode”, never silently skipped.

## Architecture (owner decisions)

One TypeScript codebase throughout:

- **Engine** — pure TypeScript audit logic: manifest checks, a
  tolerant C++ surface parser (config calls, widget creation with
  coordinate evaluation, simple local variable/loop arithmetic,
  menu/text-field patterns, identifier usage counts), SVG parsing,
  rule evaluation, and report building. Coordinate evaluation must
  handle the constructs real Rack code uses: numeric literals,
  named float variables (`left`, `mid`, `right`, `x1..x8`), simple
  arithmetic, `mm2px()` conversion (Rack SDK constants), and
  bounded for-loops (pitch/step patterns). Anything the evaluator
  cannot resolve degrades that finding to *heuristic* with the
  reason stated — never a silently wrong exact claim.
- **CLI mode** — the engine compiled to a standalone binary
  (builder detail: Bun compile or Node SEA). Prints a concise
  terminal summary; exit codes **0 = clean, 1 = warnings present,
  2 = blockers present**, for CI gating.
- **GUI mode** — Tauri shell (system web view; no Electron)
  hosting the TypeScript front-end; the engine binary runs as the
  bundled backend/sidecar and returns the JSON report the
  front-end renders. Windows/Linux/macOS builds from the same
  codebase.

## Rule catalogue v1 (owner-approved scope)

Every finding carries: rule ID, severity (Blocker / Warning /
Suggestion), certainty (**Exact** = parsed fact, **Heuristic** =
pattern that usually indicates the problem), file + line or panel
coordinates as evidence, and a concrete recommendation. Heuristic
findings say so plainly — the tool recommends, a human decides.

### Blockers

- **RS-B01 Invalid slug** — `plugin.json` slug contains spaces or
  characters outside `[A-Za-z0-9_-]` (Rack rejects the whole plugin).
- **RS-B02 Widget outside panel** — widget centre outside the panel
  or overflowing the edge beyond a small tolerance.
- **RS-B03 Overlapping widgets** — widget centres closer than the
  pair’s radii allow (exact duplicates included).

### Warnings

- **RS-W01 Tab-order mismatch** — widget creation order disagrees
  with RackAccess panel order (centre-Y bands, then centre-X);
  the first divergence is pinpointed.
- **RS-W02 Missing panel label** — a control with no artwork label
  nearby (above or beside, within tolerance).
- **RS-W03 Orphan panel label** — artwork text that reads as a
  control label with no corresponding widget (the wrong-artwork
  incident class; heuristic).
- **RS-W04 Text field without placeholder** — menu `ui::TextField`
  with no placeholder text (RackAccess derives the Edit-prompt
  label from the placeholder).
- **RS-W05 Dimmed-label trap** — a `MenuLabel` immediately preceding
  a text field (renders disabled under RackAccess and is mistaken
  for the rename action).
- **RS-W06 Enter-only commit** — text-field commit hooked only to
  Enter key handling with no `onChange` pending-state pattern
  (silently dropped under RackAccess’s native prompt).
- **RS-W07 Dead control** — a configured param ID never referenced
  anywhere else in the source (word-boundary count; heuristic where
  macro arithmetic could hide a use).
- **RS-W08 Mouse-only interaction** — custom widget handlers
  (`onDrag`/`onHover`/custom gestures) that change state with no
  param, menu, or CV equivalent (heuristic).

### Suggestions

- **RS-S01 No status field** — sequencer-like module (by name/shape
  heuristics: Seq/Step/Tracker/Arp naming, clock+EOC outputs) with
  no tabbable status param or read-only text field.
- **RS-S02 Unitless spoken values** — wide-range params with no
  unit, display quantity, or switch labels where real-world units
  (BPM, %, ms, semitones) belong (heuristic by param name/range).
- **RS-S03 Oversized flat panel** — very high param counts with no
  focused-editor evidence (selector + sync pattern).
- **RS-S04 No effective-value display** — params with matching CV
  inputs but no custom display quantity in the file (heuristic).
- **RS-S05 Dead space bands** — large empty horizontal bands in the
  widget layout with no artwork purpose.

Package mode runs only B01, B02, B03, W02, W03 and S05, from
manifest + SVG + known module geometry where available, with
everything else explicitly unavailable.

## Reports (owner decisions)

- **GUI:** interactive report — severity summary, filters (severity,
  rule, text search), findings as expandable semantic list items
  (rule, evidence, recommendation). Built with native web semantics:
  real buttons, headings, lists; visible focus; no custom widget
  hacks; VoiceOver-first navigation audited in acceptance.
- **CLI:** terminal summary (counts, worst findings first) and exit
  codes 0/1/2 as above; `--format text|json|html`, `--out <file>`,
  `--min-severity` options (builder detail).
- **Exports from the GUI:** standalone **HTML** report (opens in any
  browser, no tool needed) and **JSON** (schema below) for pipelines.
- **Report JSON schema:** `{ tool, version, target, mode, generatedAt,
  summary: {blocker, warning, suggestion, exact, heuristic},
  findings: [{ id, rule, severity, certainty, file, line, evidence,
  recommendation }] }`.

## Distribution (owner decisions)

- Open-source GitHub repository, Apache-2.0.
- GitHub Releases: macOS app (Tauri), Windows and Linux app builds
  (Tauri), and standalone CLI binaries per OS from the same engine.
- No telemetry, no network requirements; audits run fully locally.

## Validation corpus (owner decision)

- **Warrior suite** (45 installed plugins at design time) run
  through source mode as living fixtures; known real findings
  (e.g. Atomic Redux TRG’s dead Pulse Mode switch) become expected
  baseline entries — either fixed in the modules or recorded as
  documented allowances, never silently ignored.
- **Seeded-bad fixture plugin** in the repo (`tests/fixtures/`) with
  one deliberate violation per rule (bad slug, overlap, order
  mismatch, placeholder-less field, dead control, and so on) so
  every rule has a known-positive and known-negative case.
- Package mode validated against packaged `.vcvplugin` files from
  the suite test-build folders.

## Acceptance (by ear and by terminal)

1. GUI: open a plugin folder, run audit, navigate the whole report
   by VoiceOver keyboard only — filters, expanders, export buttons
   all reachable and named; no focus traps or dead ends.
2. CLI: run on the seeded fixture — exit code 2, every seeded
   violation reported with the right rule ID and location.
3. CLI on a clean suite module (e.g. a recently audited one) —
   no Blockers; any Warnings match the documented baseline.
4. Package mode on a `.vcvplugin`: manifest/geometry findings
   present, source-only rules marked unavailable, exit codes sane.
5. Exports: HTML opens standalone and reads correctly; JSON
   validates against the documented schema.
6. Own-suite sweep: findings for the Warrior modules match the
   recorded baseline doc (added at build time), including the
   known TRG dead-control catch.

## Non-goals for v1

Running Rack itself, runtime/UI automation, audio analysis,
auto-fixing code, or rules requiring a compiler front-end
accurate to full C++ semantics (the tolerant parser plus honesty
labels cover v1; a clang-based parser can be a v2 upgrade).
