# Rack Scanner — project notes

- Design spec: `RackScanner_Design_Spec.md` (owner co-designed 2026-12-12).
- Implementation plan: `RackScanner_Implementation_Plan.md`.
- Acceptance checklist: `RackScanner_Acceptance_Checklist.md`.
- Read all three before build work.
- Form: **Tauri standalone app** (TypeScript web front-end, **no Electron**)
  + optional CLI, **one TypeScript codebase** (engine/CLI/front-end),
  Apache-2.0 open-source release on GitHub.
- The tool itself must be VoiceOver-exemplary: semantic web
  front-end, native controls, honest Exact/Heuristic labelling.
- Rule source of truth: workspace `Designing for Rec Access.md` plus
  the suite panel-audit findings recorded in workspace MemoryWrites.
- Validation corpus: the Warrior Audio Labs suite (45 plugins) plus
  a seeded-bad fixture plugin in `tests/fixtures/`.
- Build only on owner go-ahead. Update `MemoryWrites.md` each phase.
