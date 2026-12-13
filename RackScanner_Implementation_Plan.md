# Rack Scanner — Implementation Plan

Build plan for `RackScanner_Design_Spec.md` (owner co-designed
2026-12-12). One TypeScript codebase: audit engine, CLI binary,
Tauri GUI shell with TypeScript front-end. Apache-2.0, GitHub
release. Build only on owner go-ahead; compile/test per phase;
owner ear tests (spec Acceptance) at the end.

## Foundations (Phase 0)

- Repo folder `Rack Scanner/` (git init), `LICENSE` (Apache-2.0),
  README skeleton, package.json (TypeScript strict), ESLint/Prettier
  configs matching existing suite tooling where present.
- Module layout:
  - `src/engine/` — manifest parser, C++ surface parser, SVG parser,
    coordinate evaluator, rule modules (one file per rule group),
    report builder (JSON/text/HTML renderers).
  - `src/cli.ts` — CLI entry (args parsing, exit codes).
  - `src-tauri/` — Tauri shell (Rust config only, sidecar wiring).
  - `src/web/` — front-end (semantic HTML/CSS/TS, no heavy framework
    required; builder choice documented in code).
  - `tests/fixtures/bad-plugin/` — seeded-violation mini plugin.
  - `tests/corpus-baseline.json` — expected findings for the Warrior
    suite run (populated in Phase 5).
- Engine binary build: Bun compile (preferred) or Node SEA —
  decision recorded in Phase 0 notes; the same binary serves as
  Tauri sidecar and standalone CLI.

## Phase 1 — Parsers

- **Manifest:** `plugin.json` slug/brand/version/modules validation
  (RS-B01 exact).
- **C++ surface parser:** tolerant scanner over `.cpp/.hpp`:
  - `configParam/configSwitch/configButton/configInput/configOutput`
    calls → param/port records (id token, name string or expression,
    range/unit/labels where literal).
  - Widget creation calls (`addParam`, `addInput`, `addOutput`,
    `createLight*`, `addChild(createWidget<...TextField...>)`) with
    file/line and raw coordinate expressions.
  - Menu construction scan: `createMenuLabel`, text-field creations,
    `placeholder =` assignments in following lines, `onChange` /
    `onSelectKey` overrides per text-field struct.
  - Identifier usage counts per param enum token (RS-W07).
  - Custom widget struct scan for drag/hover handlers (RS-W08).
- **Coordinate evaluator:** Rack `mm2px` (SDK constants: verify
  against `~/Rack-SDK/include/common.hpp` at build time), numeric
  literals, float variable assignments in the widget constructor
  (`left`, `mid`, `right`, `x1..x8`, `y`, `dy`...), simple arithmetic
  (`+ - * /`, parentheses), and bounded for-loops over constant
  ranges with the loop variable substituted. Unresolvable
  expressions mark dependent findings heuristic with the expression
  quoted as evidence.
- **SVG parser:** viewBox/panel size, `<text>` elements with
  x/y/anchor/content; label-to-widget proximity matching
  (RS-W02/W03) using the same radius table as overlap checks.

## Phase 2 — Geometry and order rules (exact core)

- RS-B02/B03 from evaluated coordinates + widget radii table
  (knob/switch/button/port/light radii from Rack SDK widget sizes,
  builder-verified constants).
- RS-W01: replicate RackAccess `sortByPanel` (centre-Y bands of
  15 px, then centre-X) over evaluated centres; diff against
  creation order; report first divergence plus full mismatch list.
- RS-S05 dead bands from sorted unique widget Y coordinates.
- Package mode: same geometry rules over SVG-only evidence
  (manifest slug RS-B01; panel bounds from viewBox; label rules
  W02/W03/S05 with geometry marked unavailable where widgets are
  unknowable — honest degradation per spec).

## Phase 3 — Naming, menu and interaction rules

- RS-B04-equivalent naming checks (missing/empty/generated names
  per config call form), RS-W02/W03 label matching.
- Menu rules W04/W05/W06 from the text-field scanner (struct-scoped
  analysis: placeholder assignment search window, preceding
  MenuLabel adjacency, onChange presence).
- RS-W07 dead controls via identifier counts with macro-usage
  guard (heuristic downgrade when `ENUMS()`/computed indexing is
  present near the token).
- RS-W08 mouse-only heuristics; RS-S01..S04 suggestions
  (status-field presence scan, unitless-range heuristics by
  name+range, param-count/focused-editor evidence, CV-without-
  quantity scan).

## Phase 4 — Reports and CLI

- Report builder → JSON schema per spec; text renderer (grouped,
  worst first, file:line, one-line recommendations); standalone
  HTML renderer (inline CSS, semantic headings/lists/tables).
- CLI: `rack-scanner audit <path> [--format text|json|html]
  [--out file] [--min-severity blocker|warning|suggestion]
  [--package]` with auto-detection of source vs package mode,
  exit codes 0/1/2, `--help` fully spoken-friendly plain text.

## Phase 5 — Tauri GUI

- Tauri shell: sidecar engine binary; commands `auditPath`,
  `exportReport`; window with target picker (folder/package),
  mode display, Run Audit button, severity summary, filter bar
  (severity checkboxes, rule search), findings list (semantic
  `<ul>` of expandable `<button>` + region details), Export
  HTML/JSON buttons.
- Accessibility bar: native elements only, labelled controls,
  visible focus, logical heading order, no keyboard traps,
  VoiceOver audit pass against the spec Acceptance list before
  packaging. Live-region politeness for audit completion summary.
- Packaging: macOS .app/.dmg first; Windows/Linux Tauri builds via
  CI or documented manual builds (builder detail in README).

## Phase 6 — Corpus validation

- Run source mode over all Warrior Audio Labs project folders;
  record baseline findings; triage each as fix-in-module,
  documented allowance (false positive with reason in baseline
  file), or recorded known issue (e.g. TRG Pulse Mode switch).
- Seeded fixture: verify every rule fires exactly where planted
  and nowhere else unexpected; add a clean mini-fixture with zero
  findings as the negative control.
- Package mode run over several suite `.vcvplugin` files from the
  test-build folders; verify reduced rule set and honest
  unavailable markings.

## Phase 7 — Release

- Version 1.0.0 across engine/CLI/app; GitHub repo public Apache-2.0;
  README with screenshots description (alt text), usage for source
  and package modes, rule catalogue table, CI exit-code guide.
- GitHub Release assets: macOS app, Windows/Linux builds as
  available, CLI binaries per OS, checksums file.
- Owner ear test per spec Acceptance (GUI VoiceOver walk, CLI exit
  codes on fixture and suite modules, exports judged standalone).
