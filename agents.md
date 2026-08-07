# AGENTS.md — Nestling

Canonical instructions for any coding agent working in this repo. `CLAUDE.md`, `.cursorrules`, and `.github/copilot-instructions.md` are stubs that point here. Edit this file; never fork the guidance into a harness-specific file.

## What this is

A native iOS newborn care tracker. Read [`PRD.md`](./PRD.md) for what and why, [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md) for the phase you are working on.

**Current track:** this environment has no Mac/Xcode, so v1 is being built as a PWA under `app/` (React + TypeScript + Vite), per PRD §0's decision and `implementation-plan.md`'s "PWA Track" section. The native Swift plan (Phases 0–8 below) is still the long-term target and is unchanged — resume it when Mac access exists. Do not delete or "clean up" the Swift-oriented sections while working in `app/`.

### Working in `app/`

- `app/src/domain/` is the PWA equivalent of `NestlingKit`: plain TypeScript, **no React import**, unit-testable with Vitest alone. If you need a React type in there, the abstraction is wrong — same rule as native Rule 2 below.
- No `Date.now()` / `new Date()` inside `app/src/domain/`. Inject a clock (`now: number` or `Clock` interface), exactly as native Rule 3 requires.
- Every `LogEvent` has a client-generated UUID (`crypto.randomUUID()`). Writes are upserts by id, never blind inserts — same as native Rule 6.
- Commands: `npm run dev` (serve), `npm run build` (production build, the closest thing to `make build` here), `npm test` (Vitest, the closest thing to `make test`), `npm run lint`.
- No third-party analytics/tracking script in `app/index.html` or anywhere in `app/src/` — same constraint as native Rule/Safety rules below, ported to web.

## Ground rules

1. **Work one phase at a time.** Stop at the phase boundary. Do not implement Phase N+1 "while you're in there."
2. **`NestlingKit` and `NestlingIntents` must not import SwiftUI or UIKit.** They are pure Swift, testable on Linux with `swift test`. If you find yourself needing UI types there, the abstraction is wrong.
3. **No `Date()` in domain code.** Inject a clock. All time-dependent behaviour is a pure function of injected `now`.
4. **No force-unwrap, no `try!`, no `print`** outside tests. Lint enforces it.
5. **Every SwiftData property is optional or has a default. No `@Attribute(.unique)`. All relationships optional with inverses.** CloudKit mirroring requires this and violations only surface in Phase 4, expensively.
6. **Client-generated UUIDs on every event.** Writes are upserts. A double-tap from a widget must never create two feeds.
7. **Tests first** for anything marked `[TDD]` in the plan.
8. **Never edit `.xcodeproj`.** Edit `project.yml` and run `make gen`.

## Commands

Use these, never raw `xcodebuild`:

```
make gen        # regenerate project from project.yml
make build      # build all targets
make test       # unit tests
make uitest     # UI tests (tap-count and timing assertions)
make lint       # swift-format + SwiftLint, warnings are errors
make ci         # gen && lint && build && test — the gate
make knowledge  # validate + re-embed the knowledge content pack
```

On Linux (no Xcode): `make lint && swift test` is the available gate. Author UI code, do not attempt to compile it, say so clearly in your report.

## Safety rules — these are not style preferences

This app is used by exhausted parents about infants. The following are hard constraints and a PR violating any of them is rejected:

- **No factual health claim ships without a cited source and a retrieval date.** This applies to knowledge-base content, observation-generator thresholds, and default reminder intervals alike. If you cannot cite it, do not write it.
- **The triage classifier runs before any model, always.** It is deterministic and hand-written. Never route a user query to an LLM before it has passed triage.
- **The LLM never produces facts.** It rewrites retrieved, cited passages. Any generated answer whose `citedCardIDs` are not a subset of the retrieval set is rejected by the validator and discarded.
- **Every AI feature has a complete non-AI fallback.** Branch on `SystemLanguageModel.default.availability` before rendering, not in a catch block.
- **No dosages, no diagnoses, no "is this normal for your baby."** Ever, in any surface.
- **Never write an event from voice input without explicit user confirmation.**
- **No third-party SDKs.** No analytics, no crash reporters, no ad networks, no dependency that phones home.
- **The words `diagnose`, `detect`, `monitor`, `prevent`, `treat`, and `safe`** do not appear in user-facing copy describing what the app does.

## Style

- SwiftUI, `@Observable`, structured concurrency. No Combine in new code.
- Value types by default; reference types only for services with identity.
- Errors are typed enums; no `NSError`, no string-thrown errors.
- One ADR in `docs/DECISIONS.md` per non-obvious decision.
- Guidance constants live in one file per domain with a source comment on each:
  ```swift
  /// AAP: newborns typically feed 8–12 times per 24 hours.
  /// Source: https://www.healthychildren.org/... — retrieved 2026-08-07
  static let newbornFeedsPerDayRange = 8...12
  ```

## Reporting

End every session with:
1. The phase's acceptance checklist, each item checked or explicitly marked blocked with a reason.
2. `make ci` output (or the Linux subset, labelled as such).
3. Anything you could not verify because you lack a Mac or a device — state it plainly rather than assuming it works.