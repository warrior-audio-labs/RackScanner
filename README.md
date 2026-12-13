# Rack Scanner

<!-- OWNER DESCRIPTION TEXT GOES HERE: the module owner will type/paste the
     description of what this project is. The agent replaces this comment block
     with that verbatim text. Everything below is written by the agent. -->

_Placeholder — project description to be supplied by the owner._

Rack Scanner audits VCV Rack plugins for RackAccess accessibility: it checks
plugin source code and packaged `.vcvplugin` files against a rule catalogue
(tab order, control naming, panel bounds and overlaps, artwork labels,
spoken-value units, and more), reporting findings as blockers, warnings, or
suggestions with exact or heuristic certainty. It runs as a desktop app
(Tauri + TypeScript front-end) and as a command-line tool
(`rack-scanner audit <path>`), exiting 0 (clean), 1 (warnings), or 2
(blockers) for use in build pipelines.

## Using Rack Scanner

Desktop app: launch Rack Scanner, choose a plugin project folder (source
mode) or a `.vcvplugin` package (package mode), and run the audit. Findings
name the rule, the file and line, and the fix. The rule catalogue covers
manifest validity (slug rules), widget creation vs panel order, artwork
label coverage (RS-W02) and orphan labels, dead controls, unit-less wide
range parameters, status fields, and panel bounds/overlaps — every finding
is labelled Exact (statically certain) or Heuristic.

Command line:

```
rack-scanner audit <path> [--format text|json|html] [--out <file>]
                         [--min-severity blocker|warning|suggestion]
```

Exit codes: 0 = no findings at or above the threshold, 1 = warnings,
2 = blockers.

The engine is pure TypeScript (NodeNext, no Electron): the same code powers
the CLI, the desktop GUI, and the test corpus (`tests/corpus-baseline.json`,
seeded-bad fixture plus the full Warrior Audio Labs plugin corpus).

## Building from source

Requirements: Node.js (for the TypeScript engine/CLI and web front-end) and,
for the desktop app, the Rust/Tauri toolchain for your platform.

```
npm install
npm run build        # TypeScript engine + CLI (dist/cli.js)
npm run build:web    # web front-end bundle (dist-web/)
node dist/cli.js audit <path>
```

Desktop app builds use Tauri (`src-tauri/`); see `package.json` and
`src-tauri/tauri.conf.json` for bundle configuration. Design and acceptance
documents live in `RackScanner_Design_Spec.md`,
`RackScanner_Implementation_Plan.md`, and `RackScanner_Acceptance_Checklist.md`.

## Licence

Rack Scanner is free software under the **Apache License, Version 2.0** (see
the `LICENSE` file).
