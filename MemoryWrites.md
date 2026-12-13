# Memory Writes - Rack Scanner

Persistent project memory. Update at every milestone.

## 2026-12-12 - Design session (owner co-design, questions one at a time)

- New Warrior Audio Labs developer tool **Rack Scanner**: audits VCV
  Rack plugins for RackAccess accessibility with fix recommendations.
  Documentation at build standard in this folder:
  `RackScanner_Design_Spec.md`, `RackScanner_Implementation_Plan.md`,
  `RackScanner_Acceptance_Checklist.md`, `AGENTS.md`.
- Key owner decisions:
  - **Standalone Tauri app** (owner explicitly ruled out Electron)
    with a **TypeScript web front-end**; optional CLI mode sharing
    the same engine. **TypeScript throughout** (engine + CLI +
    front-end one codebase; engine binary is Tauri sidecar and CLI).
  - **Both input modes**: full source-folder audit and reduced
    `.vcvplugin` package audit (honest unavailable markings).
  - Reports: interactive GUI findings (severity filters, expandable
    evidence + recommendations), CLI text + exit codes 0/1/2 for CI,
    exports HTML (standalone) and JSON (documented schema).
  - **Rule catalogue v1** with Blockers (invalid slug, out-of-panel,
    overlaps), Warnings (tab-order mismatch, label mismatches,
    placeholder-less text fields, dimmed-label trap, Enter-only
    commits, dead controls, mouse-only handlers) and Suggestions
    (missing status field, unitless values, oversized flat panels,
    no effective-value displays, dead space); every finding labelled
    Exact or Heuristic — the tool recommends, a human decides.
  - **Apache-2.0** open-source GitHub release (owner decision,
    deliberately more permissive than the suite's GPL for adoption).
  - Validation corpus: Warrior's 45 plugins as living fixtures
    (real findings like TRG's dead Pulse Mode switch become baseline
    fixes/allowances) plus a seeded-bad fixture plugin.
- NOT built yet. Next: build on owner go-ahead per plan phases 0–7.
  Note: building Tauri needs a Rust toolchain on the build machine —
  check/install at Phase 0.
- Test-build location specified by owner 2026-12-12: `/Users/studiomac/Desktop/test builds/mac/rack scanner/` (folder created). Future Rack Scanner test builds (app bundles and CLI binaries) go there.
- Test-build naming (owner instruction 2026-12-12): Rack Scanner test builds carry a build number (it is an app, not a VCV module) — e.g. RackScanner-build1.dmg / rack-scanner-build1 CLI binary, incremented per build, placed in the test-build location.
- ON ICE 2026-12-12 at owner instruction: Rack Scanner build paused before scaffolding (documentation complete to build standard; test-build location /Users/studiomac/Desktop/test builds/mac/rack scanner/ with build-numbered filenames recorded). Resume on owner go-ahead.
