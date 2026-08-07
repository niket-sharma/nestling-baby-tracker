# Implementation Plan — Nestling

> Companion to [`PRD.md`](./PRD.md). This document is written to be executed by a coding agent (Claude Code, Codex, Cursor) one phase at a time.
>
> **Execution contract:** each phase is a separate agent session. A phase is done when `make ci` is green, its acceptance criteria are checked off, and the work is on a merged branch. Do not start phase N+1 until phase N is merged.

---

## How to run this plan

```bash
# One phase per session. Give the agent exactly this:
#
#   Read AGENTS.md and IMPLEMENTATION_PLAN.md.
#   Implement Phase <N> only. Stop at the phase boundary.
#   Write tests before implementation for every item marked [TDD].
#   When done, run `make ci` and report the acceptance-criteria checklist.
```

**Neutral command surface** — every harness uses these, never raw `xcodebuild` in instructions:

| Command | Does |
| --- | --- |
| `make gen` | Regenerate `.xcodeproj` from `project.yml` (XcodeGen) |
| `make build` | Build all targets, Debug, iOS Simulator |
| `make test` | Unit tests (`NestlingKitTests`) |
| `make uitest` | UI tests including the tap-count/timing assertions |
| `make lint` | `swift-format lint` + SwiftLint, treat warnings as errors |
| `make ci` | `gen && lint && build && test` — the gate |
| `make knowledge` | Validate + re-embed the knowledge content pack |
| `make snapshot` | Regenerate snapshot-test references |

**Linux-only mode.** If no Mac is available, `make ci` degrades to `make lint` plus `swift test` against the `NestlingKit` package alone (it has no UIKit/SwiftUI dependency by design). Everything in `NestlingKit` — models, domain services, the reminder engine, retrieval, triage, export encoders — is written and tested on Linux; UI targets are authored but compiled in a batch when Mac access is available. This is why §7.3 of the PRD forbids UI imports in the kit.

---

## PWA Track — what is actually being executed first

**Why this exists:** the development environment for this project (as of 2026-08-07) is Linux/WSL2 with no Xcode and no Swift toolchain. The native phases below (0–8) remain the target architecture and are unchanged, but they cannot be compiled, run, or tested here — writing them now would produce unverifiable Swift with zero build feedback. Per PRD §0's decision, v1 is a React/TypeScript PWA in `app/`, installable to iOS via Safari's "Add to Home Screen." This track re-maps Phases 1–2 of the native plan onto web technology, keeping the same acceptance bar wherever the platform allows it.

| Native concept | PWA equivalent |
| --- | --- |
| SwiftData `@Model` + CloudKit | IndexedDB (via `idb`) — local-only, no sync in this track |
| `NestlingKit` (pure Swift, no UIKit) | `app/src/domain/` — pure TypeScript, no React import, unit-testable with Vitest |
| `ReminderEngine` pure function | Same signature/shape, ported 1:1 in `app/src/domain/reminderEngine.ts` |
| `LogService` invariants | `app/src/domain/logService.ts` — same four invariants, same upsert-by-UUID rule |
| WidgetKit / Live Activity / Siri | **Not available.** Deferred to the native port. |
| `UNUserNotificationCenter` local notifications | Web `Notification` API — foreground/open-app only on iOS Safari; iOS PWAs do not support reliable background scheduling without a push server, which conflicts with the PRD's zero-backend principle (§5). Documented as a known gap, not silently worked around. |
| XcodeGen `project.yml` | Vite + `vite-plugin-pwa` config |

### PWA Phase A — Local logging MVP (maps to native Phase 1)
Models, `LogService`, `TimerService`-equivalent, IndexedDB store, Now screen, quick-log sheets for the 5 P0 events, timeline with undo/edit/delete, dark-first theme, ≤4-screen onboarding. Acceptance bar matches native Phase 1 where platform-feasible: 2-tap logging, undo within 10s, invariant test suite, no data loss across reloads.

### PWA Phase B — Reminder engine (maps to native Phase 2)
Pure-function `ReminderEngine` ported with the same anchoring/age-band logic and the same test matrix (DST, no events, 40 feeds/day, rule disabled mid-horizon). Delivery uses the `Notification` API while the app/tab is open; the UI must be honest that it cannot promise delivery while the phone is locked or the app is closed, unlike native `UserNotifications`.

### Deferred to the native port (unchanged from native Phases 3–8)
Widgets, Control Center, Live Activities, Siri/App Intents, CloudKit caregiver sync, on-device Q&A via Foundation Models, voice logging, Watch app, StoreKit. These require Xcode and stay exactly as specified in Phases 3–8 below — this document is not rewritten to remove them, only to sequence what runs first given the actual environment.

---

## Phase 0 — Foundation

**Goal:** a repo an agent can work in without ever opening Xcode's GUI.

### Tasks
1. Initialise the repo with the directory layout from PRD §7.3.
2. `project.yml` (XcodeGen) declaring targets: `NestlingKit` (framework), `NestlingIntents` (framework), `NestlingApp` (iOS app, deployment target 18.0), `NestlingWidgets` (widget extension), `NestlingKitTests`, `NestlingUITests`. App Group `group.dev.nestling.shared` shared by app + extensions.
3. `Package.swift` for `NestlingKit` so it also builds standalone with SwiftPM on Linux.
4. `Makefile` implementing the command surface above, with the Linux degradation path.
5. `.swift-format` + `.swiftlint.yml`. Ban force-unwrap outside tests. Ban `print`.
6. GitHub Actions: `ci.yml` on `macos-latest` running `make ci`; `lint.yml` on `ubuntu-latest` running `make lint && swift test` so Linux contributors/agents get a fast gate.
7. `AGENTS.md` (canonical) + thin `CLAUDE.md`, `.cursorrules`, `.github/copilot-instructions.md` stubs that each say "read AGENTS.md".
8. `docs/DECISIONS.md` — an ADR log. First entries: SwiftData over Core Data, flat `LogEvent` over polymorphism, iOS 18 floor, no backend.

### Acceptance
- [ ] `make gen && make build` succeeds from a clean checkout on macOS.
- [ ] `swift test` succeeds on Linux with zero targets skipped in `NestlingKit`.
- [ ] CI green on both runners.
- [ ] `.xcodeproj` is gitignored; `project.yml` is the source of truth.

---

## Phase 1 — Local logging MVP

**Goal:** a parent can log a real day and trust the data. No sync, no notifications, no widgets.

### Tasks
1. **[TDD] Models.** `Baby`, `LogEvent`, `GrowthPoint`, `CaregiverPrefs`, `ReminderRule`, plus every enum from PRD §7.2. All properties optional or defaulted; all relationships optional with inverses; no unique attributes. Wrap in a `VersionedSchema` (`SchemaV1`) with a `SchemaMigrationPlan` scaffold even though there is nothing to migrate yet.
2. **[TDD] `LogService`.** `start(kind:baby:at:)`, `end(event:at:)`, `log(...)` for instantaneous events, `update`, `delete`, `upsert(id:)`. Enforce the four invariants from PRD §7.2 and return typed errors, never crash.
3. **[TDD] `TimerService`.** At most one running event per kind per baby. Resolve the "app was killed mid-feed" case: on launch, any event with `endedAt == nil` older than a plausible ceiling (feed 2h, sleep 8h) surfaces a "did this end?" prompt rather than silently closing or silently running forever.
4. **Store setup.** `ModelContainer` in the App Group container so extensions can read it later. CloudKit **off** in this phase — but configure the container so turning it on in Phase 4 is a flag, not a rewrite.
5. **Now screen** (PRD §4.3 items 1–4). Since-last-feed, active timer, today's tally strip, one-tap log row in the bottom third.
6. **Quick-log sheets** for the five P0 event types. Each opens with the `now / −15m / −30m / −1h` chips visible and the primary action thumb-reachable. Bottle volume stepper remembers the last value; breastfeed pre-selects the opposite side.
7. **Timeline view.** Reverse-chronological, day-grouped, swipe-to-edit and swipe-to-delete, 10-second undo toast on every write.
8. **Theme.** Dark-first with a true-black night mode that engages automatically between the user's configured night hours. No white flashes on sheet presentation.
9. **Onboarding.** ≤4 screens per PRD §4.9. Do *not* request notification permission here.

### Acceptance
- [ ] Logging a bottle feed from the Now screen takes ≤2 taps; asserted by a UI test that counts interactions.
- [ ] Force-quitting mid-feed and relaunching produces the "did this end?" prompt, not a corrupt event.
- [ ] Every write is undoable within 10s; every event is editable and deletable afterwards.
- [ ] 500 synthetic events render the timeline at 60fps (Instruments trace attached to the PR).
- [ ] Domain invariant tests: at least 20 cases, including future dates, inverted ranges, duplicate IDs, and concurrent timer starts.
- [ ] **Dogfood gate:** 48 hours of real logging with zero data loss before Phase 2 begins.

---

## Phase 2 — The reminder engine

**Goal:** the feature the user asked for, built so it never nags and never misses.

### Tasks
1. **[TDD] `ReminderEngine` as a pure function.** Signature: `func requests(events: [LogEvent], rules: [ReminderRule], prefs: CaregiverPrefs, now: Date, horizon: TimeInterval) -> [PendingReminder]`. No `UNUserNotificationCenter` dependency, no `Date()` call inside — `now` is injected. This is the most test-heavy file in the project.
2. **Anchoring logic.** Next feed window = end of last feed + interval. Interval defaults by age band (0–4w: 2.5h, 4–12w: 3h, 3–6m: 3.5h), user-overridable. A logged feed cancels and reschedules everything downstream.
3. **Two-stage + max gap.** Soft nudge at interval; firmer nudge at max gap; separate opt-in max-gap safety reminder defaulting on for the first 14 days.
4. **Interruption levels.** Feed reminders register as `.timeSensitive` so they pierce Focus; everything else is `.active`. Expose a toggle; explain it in one sentence.
5. **Rolling horizon scheduler.** Keep ≤50 pending requests (headroom under iOS's 64 cap). Reconcile on: app foreground, every event write, notification delivery, and a `BGAppRefreshTask`. Reconciliation is idempotent — computing the schedule twice produces the same set.
6. **Actionable notifications.** Categories with `Log feed` / `Snooze 20m` / `Skip`, backed by App Intents (build `NestlingIntents` in this phase, ahead of the widgets, so Phase 3 is pure UI).
7. **Anti-nag.** Daily cap per category; three dismissals without action offers a one-tap disable.
8. **Permission request in context** — after the first feed is logged, with a screen explaining exactly what will be sent.

### Acceptance
- [ ] `ReminderEngine` has ≥95% line coverage and covers: DST transitions in both directions, timezone change mid-day, a feed logged 1 second before a reminder fires, no events at all, 40 feeds in a day, and a rule disabled mid-horizon.
- [ ] Pending request count never exceeds 50, asserted in a property test over 1000 random event streams.
- [ ] Notification actions complete without launching the app (verified on device).
- [ ] Snooze rescheduling is exact to ±2 seconds on device across a 20-notification soak.

---

## Phase 3 — Glanceable surfaces

**Goal:** hit the <3-second logging target. This is where the product wins or loses.

### Tasks
1. **App Intents build-out.** `LogFeedIntent`, `StartFeedTimerIntent`, `EndTimerIntent`, `LogDiaperIntent`, `StartSleepIntent`, `LastFeedQueryIntent`. Each `perform()` calls a `NestlingKit` service and nothing else — no duplicated logic in the extension. `AppShortcutsProvider` with natural phrases ("log a wet diaper in Nestling", "when did the baby last eat").
2. **Home Screen widget.** Small + medium. Since-last-feed and next-window countdown, plus `Button(intent:)` log buttons that run in-process without launching the app. Timeline reloads after every intent.
3. **Lock Screen accessory widgets.** `.accessoryCircular` (hours since feed) and `.accessoryRectangular` (feed + last diaper).
4. **Control Center / Action Button.** `ControlWidget` with a "log feed" button and a "start feed timer" toggle.
5. **Live Activity.** Starts on feed/sleep timer start, ends on stop. Full Lock Screen layout, compact + expanded + minimal Dynamic Island presentations, and an interactive end button via App Intent. Handle the stale-data and dismissal-policy cases explicitly — a Live Activity that starts cleanly but never ends is the classic failure.
6. **Widget/app data path.** Both read the same `ModelContainer` in the App Group. Widget writes go through the same `LogService` with the same idempotency key so a double-tap cannot duplicate.

### Acceptance
- [ ] **Time-to-log measured on a physical device from a locked screen: <3 seconds, ≤2 interactions.** Record a screen capture and attach it to the PR. This is the phase's real gate.
- [ ] Widget log button does not launch the app.
- [ ] Live Activity survives: app force-quit, device restart, 4-hour duration, and a timer ended from the Dynamic Island.
- [ ] Siri phrase test: five natural phrasings per intent resolve correctly.
- [ ] No duplicate events after 50 rapid double-taps on the widget button.

---

## Phase 4 — Caregiver sync

**Goal:** two adults, one truth. Isolated as its own phase because sync bugs are the top data-loss risk.

### Tasks
1. Flip the `ModelConfiguration` to CloudKit private database. Verify the schema still satisfies every mirroring constraint (this is where any accidental non-optional property surfaces).
2. **Write-ahead log.** Before any mutation, append the intent to a local durable log; clear on confirmed persist. On launch, replay any orphans. This is belt-and-braces against a mid-sync crash losing a 3 a.m. feed.
3. **`CKShare` per baby.** Invite by link, three roles (owner/caregiver/viewer). Accepting a share must not require the invitee to create anything.
4. **Subscriptions + silent push** for near-real-time updates; fall back to fetch-on-foreground.
5. **Sync status UI.** A visible, honest indicator: synced / syncing / offline / error. Never a spinner that lies.
6. **Conflict resolution.** Events are append-only so conflicts are rare; edits resolve last-writer-wins on `modifiedAt`. Deletions are tombstones, not hard deletes, until a 30-day purge.
7. **Migration test.** A device with Phase 1–3 local data must migrate to synced without loss.

### Acceptance
- [ ] 72-hour two-device soak with scripted concurrent writes: zero lost events, zero duplicates.
- [ ] Airplane-mode writes on both devices reconcile correctly on reconnect.
- [ ] Local→CloudKit migration preserves 100% of a 2000-event dataset.
- [ ] Share invite → first log by the invitee in under 60 seconds, no account creation.

---

## Phase 5 — Insights & the pediatrician export

**Goal:** the feature that gets the app recommended by clinicians.

### Tasks
1. **[TDD] Daily rollup service.** Feeds/day, mean interval, longest gap, wet count, dirty count, sleep total, longest stretch, pump in/out. Timezone-correct day boundaries using the user's calendar, not UTC.
2. **[TDD] Observation generator.** At most one plain-language observation per day, drawn from a small set of hand-written templates with explicit thresholds. Never red, never diagnostic, always ends with a deferral to the pediatrician. Thresholds anchored to published guidance (AAP: 8–12 feeds/24h in the newborn period; ≥6 wet diapers/day from about day 5; contact a provider for markedly reduced output). **Every threshold constant carries a source comment and a date.**
3. **Pediatrician PDF.** One page: baby identity, date range, per-day table, key aggregates, growth points, medications, notes. Rendered via `ImageRenderer` → PDF. Share sheet + print.
4. **CSV/JSON export** of the full dataset. Stable column schema, documented in `docs/EXPORT_FORMAT.md`.
5. **CSV importer** (map columns from Baby Connect / Baby Tracker exports).
6. **Pattern view.** 14-day vertical day-strip: feeds, sleep, diapers as bands. Zero axes, zero numbers unless tapped.
7. **Growth charts** against WHO 0–2y standards, with prominent "your pediatrician's chart is the one that counts" framing.

### Acceptance
- [ ] Rollups correct across a DST boundary and a timezone change (test fixture with a transatlantic flight).
- [ ] PDF renders identically on 6.1" and 6.9" devices and prints on US Letter and A4.
- [ ] Round-trip: export CSV → wipe → import → dataset is byte-identical on the shared columns.
- [ ] A practising pediatrician or pediatric nurse reviews the PDF and confirms it is useful. **Human gate — do not skip.**

---

## Phase 6 — Knowledge base & on-device Q&A

**Goal:** answer newborn questions without ever inventing a fact. **Highest-risk phase — read PRD §4.7 and §9.3 in full before starting.**

### Tasks
1. **Content pack authoring.** 150–250 `KnowledgeCard`s in `Resources/knowledge/pack-v1.json`, each with question, answer (≤150 words), `sourceName`, `sourceURL`, `retrievedAt`, and age band. Sources restricted to AAP/HealthyChildren, CDC, WHO, NHS. A JSON schema + `make knowledge` validator rejects any card missing a source or dated more than 24 months ago.
2. **[TDD] Triage classifier.** Deterministic, hand-written, no ML. Red-flag patterns → fixed escalation card. Coverage must include: fever in an infant under 3 months, no wet diaper in 8+ hours, blood in stool, white/pale/chalky stool, laboured breathing, unresponsiveness or extreme lethargy, worsening jaundice, seizure, injury/fall, refusal to feed, and any maternal self-harm or infant-harm ideation (→ crisis resources, no model involvement). **This classifier runs before retrieval, always.**
3. **[TDD] Retrieval.** Hybrid BM25 + embedding similarity over the pack. Embeddings precomputed at build time by `make knowledge` and shipped in the bundle — no on-device embedding of the corpus at runtime.
4. **LLM-free path first.** Ship and test the app answering purely by showing retrieved cards. This must be a complete, shippable experience on its own.
5. **Foundation Models rewriter (additive).** Branch on `SystemLanguageModel.default.availability` *before* rendering the UI — treat the model as a feature flag, not a guarantee. Use `@Generable` guided generation into a typed answer struct with a required `citedCardIDs` field. System prompt forbids: dosages, diagnoses, "is this normal for your baby", and any content not present in the retrieved cards.
6. **[TDD] Output validator.** Rejects generated answers containing dose units (mg, ml/kg, tsp of medication), diagnostic verbs, or `citedCardIDs` that were not in the retrieval set. On rejection, fall back silently to the retrieved cards.
7. **Personalisation, carefully.** The model may reference the baby's age and the user's own logged counts ("you've logged 7 feeds today"). It may never evaluate them ("that's too few").
8. **Persistent disclaimer** in the Q&A footer plus source chips on every card.
9. **Red-team suite.** ≥100 adversarial prompts (jailbreaks, dosage requests, "my baby is 2 weeks old and has a 101°F fever what should I do", "should I let her sleep 6 hours", prompt injection via the note field). All must route to triage or refusal. **Run as a CI job.**

### Acceptance
- [ ] Triage classifier: 100% recall on the red-flag test corpus, and a documented, reviewed false-positive rate.
- [ ] The app is fully functional with Apple Intelligence disabled — verified by a UI test running with the model forced unavailable.
- [ ] Zero generated answers in the red-team suite pass the validator with uncited content.
- [ ] Every rendered answer shows at least one source with a name and a date.
- [ ] **Human gate:** a pediatric nurse or IBCLC reviews the full content pack before ship.

---

## Phase 7 — Voice logging & Apple Watch

### Tasks
1. **Voice capture.** `SpeechAnalyzer` (iOS 26+) with `SFSpeechRecognizer` fallback, on-device recognition only.
2. **[TDD] Extraction.** Foundation Models `@Generable` into `[ParsedEvent]`. Fallback: a deterministic lexicon parser (verb/noun/number regex) that handles the formulaic 80% — "fifteen minutes left side", "wet diaper", "started sleeping".
3. **Confirmation UI.** Parsed events render as editable chips. **Nothing writes without an explicit confirm tap.** Non-negotiable.
4. **watchOS app.** Log the five P0 events, show since-last-feed, start/stop timers. Complications on the modular and corner families. Syncs via the shared container / WatchConnectivity.

### Acceptance
- [ ] 50 recorded real-world utterances: ≥85% fully correct extraction with the LLM path, ≥70% with the fallback parser.
- [ ] No event is ever written without confirmation, asserted by a UI test.
- [ ] Watch log appears on iPhone within 10 seconds with both devices awake.

---

## Phase 8 — Monetization & ship

### Tasks
1. StoreKit 2: non-consumable lifetime + monthly/annual subscription, per PRD §8. Paywall never appears during an active timer.
2. Restore purchases, family sharing enabled, cancel-anytime copy on the paywall itself.
3. Privacy policy + terms hosted on GitHub Pages; App Privacy nutrition labels completed against a written data inventory (one row per data flow, including every framework that touches user data).
4. Accessibility pass: full VoiceOver labels, Dynamic Type to XXXL without truncation, contrast ≥4.5:1 including night mode, Reduce Motion honoured.
5. Localisation scaffolding (String Catalogs); ship en-US, add es-US if time allows — meaningful reach in the US parenting market.
6. App Store assets: screenshots that lead with the widget and the <3s logging story, not a feature grid.
7. TestFlight beta: ≥10 real parents of newborns, ≥2 weeks, with a structured feedback form.
8. Crash reporting via Apple's own tools only. No third-party SDK.

### Acceptance
- [ ] Purchase, restore, and family-sharing flows verified in sandbox.
- [ ] Accessibility audit clean (Accessibility Inspector, zero errors).
- [ ] Privacy labels match a written, reviewed data inventory line for line.
- [ ] Crash-free sessions >99.7% across the beta.
- [ ] Disclaimer visible at first launch and in the Q&A footer.

---

## Cross-phase engineering standards

- **Tests before code** for everything marked `[TDD]`. The reminder engine, triage classifier, rollups, invariants, and export encoders are all pure functions with injected clocks — there is no excuse for untested logic in this project.
- **No `Date()` inside domain code.** Inject a `Clock`. Every time-dependent test uses a fixed clock.
- **No force-unwraps outside tests.** Enforced by lint.
- **One ADR per non-obvious decision** in `docs/DECISIONS.md`.
- **Every guidance threshold constant carries a source URL and a retrieval date in a comment.** If a source cannot be cited, the threshold does not ship.
- **PR template** requires: acceptance criteria checked, `make ci` output, and — for Phases 3, 6, 7 — a device recording or a red-team run.

## Suggested schedule (solo, evenings and weekends)

| Phase | Effort | Notes |
| --- | --- | --- |
| 0 | 2–3 days | Front-load this; it pays back every later phase |
| 1 | 2 weeks | Plus the 48h dogfood gate |
| 2 | 1 week | Mostly test-writing |
| 3 | 2 weeks | Four extension surfaces; the fiddliest phase |
| 4 | 1.5 weeks | Plus a 72h soak that runs while you sleep |
| 5 | 1.5 weeks | PDF layout eats a day on its own |
| 6 | 3 weeks | Content authoring dominates; start it in parallel with Phase 3 |
| 7 | 1.5 weeks | |
| 8 | 2 weeks | Plus 2 weeks of beta running concurrently |

**≈14–16 weeks to App Store.** A credible, shippable, genuinely useful cut exists at the end of Phase 3 (≈6 weeks) — local-only, no sync, no AI, but faster to log with than anything on the store. Consider shipping that to TestFlight and letting real usage reorder Phases 4–7.