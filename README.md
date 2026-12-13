# Rack Scanner

Recently the organization RaisedBar.net released Rack Access, a plugin module which makes VCV Rack accessible to blind users. This developer tool, Rack Scanner, allows VCV module plugin developers to scan and audit their plugins for accessibility. It recommends courses of action which will make their plugins more accessible and compatible with the Rack access accessibility solution. It was developed by Warrior Audio Labs after many hours of vibe coding different plugins with OpenCode. This tool itself has been created and vibe coded with AI. Open code specifically. I am not a software developer and I do not claim to be. I would encourage any VCV Rack plugin developers reading this to use this rack scanner tool to make their modules accessible to VCV Rack via the rack access solution. If you are a developer and feel that you can improve this tool in any way, please feel free to submit your contributions for review.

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

> Note: the desktop app runs its TypeScript audit engine via your
> system Node.js (version 18 or newer) — please install Node.js first.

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
