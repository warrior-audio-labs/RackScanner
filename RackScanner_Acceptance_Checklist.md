# Rack Scanner — Acceptance Checklist (owner ear tests)

Run after the build. Report mismatches with the exact phrase heard
and the control used.

## GUI (Tauri app, VoiceOver keyboard only)

- [ ] Launch: heading, Open Folder / Open Package buttons, and Run
      Audit are reachable in logical order with clear names.
- [ ] Audit the seeded fixture plugin: summary speaks correct
      counts (blockers present), filters work by keyboard only.
- [ ] Expand a finding: rule ID, severity, certainty, file/line or
      coordinates, evidence, and recommendation all readable.
- [ ] Filter to Blockers only: list narrows; clear filters restores.
- [ ] Export HTML: opens standalone in a browser, headings/lists
      navigate cleanly, no missing content.
- [ ] Export JSON: validates against the documented schema fields.
- [ ] No keyboard traps, no focus loss after audit completes;
      completion is announced politely.

## CLI

- [ ] `rack-scanner audit <seeded-fixture>` exits 2 and lists every
      seeded violation with correct rule IDs.
- [ ] Clean mini-fixture exits 0 with an empty findings summary.
- [ ] Warrior module with known warnings (e.g. Atomic Redux)
      exits 1 and flags the TRG dead Pulse Mode switch (RS-W07).
- [ ] `--format json` parses and matches the GUI’s counts.
- [ ] `--min-severity blocker` on a warnings-only target exits 0.
- [ ] `--help` reads clearly top to bottom.

## Package mode

- [ ] Audit a suite `.vcvplugin`: manifest and artwork findings
      present; source-only rules explicitly marked unavailable.
- [ ] Bad-slug package fixture (spaces in slug) flags RS-B01.

## Corpus honesty

- [ ] Suite run baseline matches the recorded expectations:
      every Warrior finding is either a real issue to fix, a
      documented allowance with a reason, or a known issue (TRG
      Pulse Mode) — no unexplained surprises.
- [ ] No finding claims Exact certainty for unparsed coordinate
      expressions; heuristic labels and quoted expressions appear
      where the evaluator gave up.

## Distribution

- [ ] macOS app launches from the release download (no dev tools
      needed); CLI binary runs standalone per OS notes in README.
- [ ] README’s rule table and usage match the shipped 1.0.0 tool.
