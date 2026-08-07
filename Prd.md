# PRD — Nestling: A Newborn Care Tracker for iPhone

> **Status:** Draft v1.0 · **Owner:** Niket Sharma · **Date:** 2026-08-07
> **Working title:** Nestling (placeholder — see §12 Naming)
> **Companion doc:** [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md)
> **Agent instructions:** [`AGENTS.md`](./AGENTS.md)

---

## 0. Read this first — hard prerequisites

This is a native iOS app. Before any code is written, the following are non-negotiable:

| Requirement | Why | Blocker if missing |
| --- | --- | --- |
| macOS machine + Xcode 26 | Swift/SwiftUI compilation, Simulator, Instruments | **Total.** Claude Code can author Swift on Linux/WSL2 but cannot build, run, or test it. |
| Apple Developer Program ($99/yr) | CloudKit, push notifications, Live Activities, TestFlight, App Store | **Partial.** Phases 1–3 work on a free account; Phase 4 (sync) does not. |
| Physical iPhone | Notification timing, Live Activity, Dynamic Island, Apple Intelligence | High — Simulator lies about notification delivery and Live Activity behaviour. |

**If you do not have a Mac:** the realistic alternatives are (a) rent a cloud Mac (MacStadium / Scaleway M1 / GitHub Actions macOS runners for CI only), (b) build the same product as a PWA + Capacitor wrapper and lose Live Activities, widgets, Siri, and Apple Intelligence — which are ~60% of the differentiation in §4, or (c) treat this repo as a spec-first project: Claude Code writes the full Swift codebase, tests, and CI on Linux, and you compile it in one batch when Mac access is available. Option (c) is recommended if Mac access is intermittent; the implementation plan is structured to support it (compile-gated phases, no manual Xcode GUI steps, `.xcodeproj` generated from a declarative `project.yml` via XcodeGen).

**Decision (2026-08-07):** this environment has no Mac and no Swift toolchain (Linux/WSL2 only), so option (c) would produce an unverifiable codebase — every line would be a guess with zero build feedback. We are taking **option (b) as the actual v1**: a React/TypeScript PWA under `app/`, installable to the iPhone Home Screen via Safari's "Add to Home Screen," local-first (IndexedDB), dark-first, offline. It implements the same product principles (§2), the same data model shape (§7.2, minus SwiftData-specific constraints), and the same reminder-engine logic (§4.2) as a portable, framework-free TypeScript module — so a native Swift port later (when Mac access exists) ports the domain layer mechanically instead of redesigning it. The PWA loses Live Activities, Lock Screen widgets, Siri, and on-device Apple Intelligence (§4.4, §4.7, §4.8) — those remain native-only and stay documented below as the Phase 3/6/7 target once a Mac is available. See `implementation-plan.md` §"PWA Track" for the phase mapping actually being executed.

---

## 1. Problem statement

The first twelve weeks of a newborn's life are a data problem wearing the costume of an emotional one. Feeds happen 8–12 times per 24 hours. Diapers happen 8–12 times per 24 hours. Sleep is fragmented into 40-minute shards. Two or more caregivers rotate through the same baby with no shared state. And the two questions that matter most — *when did the baby last eat?* and *is the baby getting enough?* — are asked at 3 a.m. by someone who has slept four hours in three days.

Existing apps solve the *storage* problem well and the *retrieval-under-duress* problem badly. Market research (§3) converges on one finding: the app parents keep is the one they can operate with one hand, in the dark, in under two taps. Every additional field is a tax paid in the worst possible currency.

There is a second, subtler failure mode. Trackers that surface raw charts to exhausted parents manufacture anxiety. A tracker for a newborn should reduce cognitive load, not convert parenting into a KPI dashboard with a crying human attached to it.

### 1.1 Who this is for

- **P0 — The primary logger.** Usually the birthing parent, 0–12 weeks postpartum, physically recovering, sleep-deprived, often one-handed (baby occupying the other). Logs 30–50 events/day.
- **P1 — The secondary caregiver.** Partner, grandparent, night doula, daycare. Needs to answer "what's happened today?" in 3 seconds and add events without account friction.
- **P2 — The pediatrician.** Never installs the app. Receives a one-page summary at the day-3, day-5, 2-week, 1-month, 2-month visit. This is the export target.

### 1.2 Non-users / out of scope

- Toddler and preschool tracking (potty training, screen time). Design for 0–12 months; degrade gracefully beyond.
- Pregnancy tracking, contraction timers, kick counters.
- Anything that positions the app as a monitor, diagnostic, or medical device (§9).

---

## 2. Product principles

1. **Two taps or it doesn't ship.** Every primary log action (feed start, feed end, wet, dirty, sleep start) must be reachable in ≤2 interactions from the Lock Screen, Home Screen widget, Control Center, or Siri — without unlocking into the app.
2. **The app answers, it does not report.** The home screen answers "when's the next feed?" and "how's today going?" in plain language before it shows a single chart.
3. **Calm by default.** No streaks, no gamification, no red. Deviations are framed as observations, never alarms. Percentile comparisons against other babies are opt-in and buried.
4. **Guidance is cited or absent.** Any normative claim ("babies this age feed 8–12 times a day") carries a visible source and a date. Nothing is generated freehand by a model at runtime without grounding (§7.3).
5. **Data is the family's.** On-device first, iCloud private database second, no third-party analytics SDK, no ads, ever. This is a differentiator *and* a regulatory simplification (§9).
6. **Responsive feeding beats the clock.** Reminders exist because parents asked for them, but the product's voice always defers to hunger cues over intervals. The interval is a safety net, not a schedule.

---

## 3. Competitive landscape (researched 2026-08)

| App | Positioning | What they do well | Gap we exploit |
| --- | --- | --- | --- |
| **Huckleberry** | Sleep prediction ("SweetSpot") | Best-in-class nap-timing ML; strong brand | Sleep-first, so the newborn feed/diaper phase feels secondary; key features paywalled |
| **Baby Connect** | Detailed reports + caregiver sync | Deepest reporting, strong multi-caregiver | Dated UI; heavy data entry; paid up front |
| **Nara Baby** | Calm, free, ad-free, adds postpartum tracking for the parent | Clean design, generous free tier | Thin on proactive guidance and reminders |
| **Sprout Baby** | All-in-one, Apple Watch double-tap hands-free logging | Strong Apple platform integration | Feature-dense; IAP gating |
| **Robin Baby** | Voice-first AI logging, parses multi-event utterances | Genuinely faster input; AI recall over history | Cloud LLM → privacy cost, latency, subscription |
| **Napper / Betteroo** | Sleep plans and coaching | Prescriptive guidance rather than charts | Sleep-only; least useful in weeks 0–8 |

### 3.1 Synthesis — what the market has converged on

Every credible 2026 review ranks the same things in the same order: **speed of logging** (can you log a feed one-handed at 3 a.m.?), **caregiver sync** (does a partner or night nurse see the same state in real time, without a second subscription?), **pricing honesty** (which of the useful features are behind the paywall?), and **what the app does with the data** afterwards. Reviews also flag the emerging shift beyond passive logging toward voice input, AI summaries, and doctor-ready exports.

### 3.2 Where the wedge is

Nobody is currently combining **(a)** fully on-device AI, **(b)** zero-cost infrastructure, and **(c)** deep 2026-era Apple platform integration. Robin Baby has voice but pays cloud LLM costs and inherits the privacy question. Sprout has Watch integration but no AI. Nara has privacy and calm but no proactive layer.

**Nestling's positioning:** *the fastest, quietest newborn tracker on iPhone — voice and one-tap logging that never leaves your device, free forever for the core loop, with a pediatrician-ready summary in one tap.*

This is defensible for a solo developer specifically *because* on-device inference has no marginal cost. A VC-funded competitor running a cloud LLM pays per query; we pay zero and can give it away.

---

## 4. Feature set

Features are tiered. **P0** = required for a usable v1. **P1** = required for a competitive v1. **P2** = fast-follow. **P3** = later / speculative.

### 4.1 Logging (P0)

| Event | Fields | Notes |
| --- | --- | --- |
| **Breastfeed** | side (L/R/both), start, end, duration per side | Live timer w/ pause. Auto-suggests the side opposite the last feed. Live Activity while running. |
| **Bottle** | volume + unit (ml/oz), contents (breast milk / formula / mixed / donor), start, end | Volume stepper remembers last-used value. |
| **Diaper** | wet / dirty / both, stool colour, stool consistency, leak flag | Colour palette follows meconium → transitional → mustard progression. Colour picker is optional, one tap to skip. |
| **Sleep** | start, end, location (crib/bassinet/contact/stroller/car) | Ongoing sleep shows a Live Activity. Auto-end prompt after an implausible duration. |
| **Pump** | side(s), volume per side, duration | Feeds the milk-stash ledger (§4.6). |

**Cross-cutting logging requirements (P0):**
- **Backdating without a date picker.** Every quick-log sheet offers `now / −15m / −30m / −1h` chips before it offers a wheel.
- **Undo.** A 10-second undo toast on every write, plus full edit/delete from the timeline.
- **One-handed reachability.** All primary controls in the bottom third of the screen. Test on a 6.9" device with the thumb-reach overlay.
- **Dark-first.** The 3 a.m. theme is the default theme at night: true-black background, dimmed accent, no white flashes. Optional red-shift mode.
- **Idempotent writes.** Every event carries a client-generated UUID; double-taps from a widget or Watch cannot create duplicates.

### 4.2 Notifications & the "next feed" engine (P0)

This is the feature the user explicitly asked for, and the one most likely to be built wrong.

**Design:** the reminder is a *rolling window anchored to the end of the last feed*, not a fixed clock schedule. Every logged feed cancels all pending feed reminders and reschedules from the new anchor.

- **Configurable interval** per baby, defaulting by age band (0–4 weeks: 2.5h; 4–12 weeks: 3h; 3–6 months: 3.5h) with a manual override. Frame the default in the UI as "most newborns feed 8–12 times a day" rather than as a rule.
- **Two-stage notification.** A soft "feed window opening" nudge at the interval, then a firmer "it's been Xh since the last feed" at the configured max gap.
- **Max-gap safety net (opt-in, on by default for weeks 0–2).** Guidance commonly advises against letting a newborn sleep more than ~4 hours between feeds until weight gain is established. This fires as a distinct, more prominent notification with explicit "check with your pediatrician about the right gap for your baby" copy.
- **Night behaviour.** Newborns feed at night; the app must never suppress feed reminders during Do Not Disturb by default. Register a **Time Sensitive** interruption level so reminders break through Focus, and expose that as a toggle rather than assuming it.
- **Actionable notifications.** `Log feed` / `Snooze 20m` / `Skip` directly from the notification, backed by App Intents so they never launch the app.
- **Other reminder types (P1):** diaper-check nudge, pump reminder, medication/vitamin D dose, tummy-time nudge, side-alternation hint, "you haven't logged in N hours" gentle re-engagement (max one per day, silenceable forever in one tap).
- **Anti-nag rules.** Hard cap of N notifications/day. Any notification dismissed three times without action auto-offers to disable that category.

**Implementation constraint:** iOS caps pending local notifications at 64. The scheduler must maintain a rolling horizon (next ~24h) and reconcile on every app foreground, every event write, and via a `BGAppRefreshTask`.

### 4.3 The "Now" home screen (P0)

Not a dashboard. A single answer, in this order:

1. **Since last feed** — large, human-readable ("2h 10m ago · left side"). Next-window countdown underneath.
2. **Active timer** — if a feed or sleep is running, it dominates the screen.
3. **Today's tally strip** — feeds, wet, dirty, sleep total. Four numbers, no charts.
4. **One-tap log row** — the five P0 event buttons, thumb-height.
5. **Gentle observation (P1)** — at most one plain-language line per day, e.g. "Fewer wet diapers than yesterday — worth mentioning at your next visit if it continues." Never red, never alarmist, always with an out.

### 4.4 System integration — the Apple-platform moat (P1)

| Surface | Capability | Framework |
| --- | --- | --- |
| **Home Screen widget** | Since-last-feed + interactive log buttons that run without launching the app | WidgetKit + `Button(intent:)` (iOS 17+) |
| **Lock Screen widget** | Since-last-feed at a glance | WidgetKit accessory families |
| **Control Center / Action Button** | One-press "log feed" and "start feed timer" | `ControlWidget` (iOS 18+) |
| **Live Activity + Dynamic Island** | Running feed/sleep timer with an end button | ActivityKit + App Intents |
| **Siri / Shortcuts** | "Hey Siri, log a wet diaper" · "When did the baby last eat?" | `AppIntent` + `AppShortcutsProvider` |
| **Apple Watch (P2)** | Wrist logging + complication; the true one-handed answer | watchOS app + `WidgetKit` complications |
| **HealthKit (P2, careful)** | Read/write infant weight & length only | HealthKit — see §9 constraints |

Interactive widget buttons and Control Center controls are both backed by `AppIntent`s whose `perform()` runs in the extension process without launching the app. This means **one intent implementation serves the widget, the Control, the notification action, Siri, and the Watch** — write the domain action once, expose it everywhere.

### 4.5 Caregiver sharing (P1)

- iCloud private database + `CKShare` per baby. Invite by link; no accounts, no passwords, no backend.
- Roles: **owner** (full), **caregiver** (log + view), **viewer** (read-only, for grandparents).
- Real-time-ish sync via CloudKit subscriptions + push. Events are append-only, so conflicts are rare; resolve edits last-writer-wins on `modifiedAt`.
- **Free.** Competitors charge per additional caregiver; this costs us nothing because it rides the user's own iCloud.

### 4.6 Insights & export (P1)

- **Pediatrician summary (the killer export).** One-tap PDF for a chosen window (last 24h / since last visit): feeds per day, average interval, wet + dirty counts per day, sleep totals, weight/length points, medications, and a free-text notes section. Designed to be handed to or emailed to a clinician. This is the feature that gets the app recommended by pediatricians, which is the only distribution channel that matters in this category.
- **CSV / JSON export.** Full data, no lock-in. Also the migration-in path (§4.9).
- **Milk stash ledger.** Pumped in vs. bottled out, with an oldest-first FIFO nudge.
- **Growth charts (P2).** Weight/length/head circumference against WHO 0–2y standards. Must be framed as "your pediatrician's chart is the one that counts."
- **Pattern view (P2).** A 24-hour ring or vertical day-strip showing feeds/sleep/diapers per day for the last 14 days. Pattern recognition, not statistics.

### 4.7 Q&A / knowledge (P1) — the "more information" ask

**This is the feature with the highest harm potential and it must be built defensively.**

Architecture: **a curated, versioned, on-device content pack + retrieval + on-device generation for phrasing only.**

1. **Content pack.** ~150–250 short answers authored ahead of time, each with: question, answer, source name, source URL, retrieved date, and an age-band tag. Sourced from AAP/HealthyChildren, CDC, WHO, NHS. Shipped as a signed JSON bundle in the app and updatable via a CloudKit public-database record so content can be corrected without an App Store release.
2. **Retrieval.** On-device embedding index (`NLEmbedding` or a small bundled sentence-transformer via Core ML) + BM25 hybrid. Retrieval is the *only* source of factual content.
3. **Generation (strictly optional).** Where Apple Intelligence is available, the Foundation Models on-device LLM rewrites the retrieved passages into a direct answer to the user's phrasing, personalised with the baby's age and their own logged data. Where it is not available, the app shows the retrieved cards verbatim. **The app must be fully functional with the LLM path disabled** — availability is per-device and can be off at any time; branch the UI on `SystemLanguageModel.default.availability` rather than catching a runtime error.
4. **Guardrails.** A hard-coded triage classifier runs *before* retrieval. Any query matching red-flag patterns (fever in an infant under 3 months, blood in stool, white/pale stool, breathing difficulty, no wet diaper in 8+ hours, non-responsiveness, jaundice worsening, injury, maternal thoughts of self-harm) short-circuits the pipeline and returns a fixed, human-written escalation card: what to do, and the relevant emergency/crisis numbers. No model output is involved in that path.
5. **Never generated:** dosages, diagnoses, "is this normal for *my* baby", anything that sounds like triage. The model has an explicit refusal instruction and a post-generation checker that rejects outputs containing dose units or diagnostic verbs.

**Why on-device is the right call here beyond privacy:** Apple's on-device model is ~3B parameters and explicitly not built for world knowledge — it is a language *engine*, not a knowledge base. Using it as a rewriter over retrieved, cited passages plays to what it is good at (summarisation, structured output, tone) and avoids the exact failure mode (confident medical hallucination) that would end this product.

**Content categories:** feeding (latch, cluster feeding, supply, bottle refusal, spit-up vs. vomit, wake-to-feed), diapers (colour guide, frequency by day, meconium, constipation), sleep (safe-sleep basics, wake windows, day/night confusion — all deferring to AAP), health (umbilical cord, jaundice, fever thresholds by age, when to call), development (tummy time, milestones by month), and **parent care** (postpartum recovery, PPD/PPA screening prompt with resources, feeding-the-feeder reminders).

### 4.8 Voice logging (P1)

Natural-language capture — *"she nursed fifteen minutes on the left and had a dirty diaper"* — parsed into structured events with `SpeechAnalyzer`/`SFSpeechRecognizer` for transcription and Foundation Models `@Generable` guided generation for extraction into a typed `[LoggedEvent]`.

Non-negotiable: **a confirmation step.** The parsed events appear as editable chips before they are written. Silent writes from a misheard utterance are worse than no feature. Fall back to a keyword-matching parser (regex over a verb/noun lexicon) when the LLM is unavailable — this covers ~80% of real utterances, which are short and formulaic.

### 4.9 Onboarding & migration (P1)

- Onboarding is **≤4 screens**: baby's name + birthday, feeding method, notification permission (asked *in context*, after the first feed is logged — not on launch), done. Everything else is progressive disclosure.
- **Import from competitors (P2).** Baby Connect, Baby Tracker, and Huckleberry all export CSV. A CSV importer with column mapping is the single highest-leverage acquisition feature in the category, because switching cost is the only thing keeping users on incumbents.

### 4.10 Ideas worth considering (P3)

- **Night-shift handoff.** A "you're on" mode that mutes the off-duty parent's notifications and routes them to whoever holds the shift.
- **Cry log with tags** (colic/witching-hour pattern surfacing) — data supports it; frame carefully.
- **Photo of the day**, auto-assembled into a first-year montage. Cheap, emotional, drives retention past the logging phase.
- **Postpartum parent tracker** — mood check-in, medication, recovery notes, with an EPDS-style prompt at week 2/6 and resources. Nara's version of this is well-received and the market underserves it.
- **Nanny/daycare day-sheet import** from a photo (OCR via Vision + FM extraction). Daycares still hand out paper.
- **Twins/multiples.** Requires a baby-switcher in every logging surface — decide *now* whether the data model supports it (it should) even if the UI ships later.
- **Bottle-warmer / smart-device integration.** Skip.

---

## 5. Non-goals

- No social feed, no comparison to other babies, no leaderboards.
- No cloud backend of our own in v1. Every feature must work with CloudKit or nothing.
- No third-party analytics SDK. Use Apple's own App Analytics only.
- No ads. Ever. In a health app about an infant, this is both an ethics line and a rankings advantage.
- No sleep-training program, no schedule prescription. That is a different product with different liability.
- No claim, anywhere in the app or its marketing, that the app detects, diagnoses, monitors, or prevents anything.

---

## 6. Success metrics

| Metric | Target | Why |
| --- | --- | --- |
| Time-to-log a feed from cold Lock Screen | **< 3 seconds**, ≤2 taps | The core thesis. Instrument it in a UI test with a stopwatch assertion. |
| Day-7 retention | > 55% | Newborn apps are used daily or abandoned in week one. |
| Week-6 retention | > 35% | Survives the transition out of the newborn haze. |
| Events logged per active day | > 20 | Below this, the parent is logging selectively = losing trust. |
| % of installs with a second caregiver | > 30% | Sharing is the retention multiplier and the referral vector. |
| Pediatrician summary exports per user | > 1 in first 8 weeks | Proxy for the distribution loop. |
| Crash-free sessions | > 99.7% | A tracker that loses a feed log is uninstalled that day. |
| Notification → action rate | > 40% | Below this, the reminder engine is nagging, not helping. |

---

## 7. Technical architecture

### 7.1 Stack decision

| Layer | Choice | Rationale |
| --- | --- | --- |
| UI | SwiftUI, iOS 18.0 deployment target | iOS 18 covers interactive widgets + Controls and gives ~95% device reach; iOS 26 features are `@available`-gated, not required |
| Persistence | **SwiftData** with CloudKit mirroring | First-party, low ceremony, sync for free. Accept its constraints (below). |
| Sync | CloudKit private DB + `CKShare` | Zero infra cost, zero account management, strong privacy story |
| Notifications | `UserNotifications` local + `BGAppRefreshTask` | No push server needed |
| Live state | ActivityKit | Feed/sleep timers on Lock Screen + Dynamic Island |
| Actions | App Intents (single source of truth) | One implementation → widget, Control, Siri, Watch, notification action |
| AI | Foundation Models (on-device) + `NLEmbedding` retrieval | Free, private, offline, no API key |
| Speech | `SpeechAnalyzer` (iOS 26) → `SFSpeechRecognizer` fallback | On-device transcription |
| Export | `SwiftUI` `ImageRenderer` → PDF, plus CSV/JSON | No server |
| Payments | StoreKit 2 | Non-consumable + optional subscription |
| Project gen | XcodeGen (`project.yml`) | Keeps the project diffable and CI/agent-editable — no `.xcodeproj` merge hell |
| Tests | Swift Testing + XCTest UI tests | `swift-testing` for domain, XCUITest for the tap-count assertions |

**SwiftData + CloudKit constraints — design around these from commit one:**
- Every property must be optional or carry a default value.
- No `@Attribute(.unique)` — enforce uniqueness in the domain layer with a UUID.
- All relationships must be optional and have an inverse.
- No `deny` delete rules.
- Model migrations must be additive; plan a `VersionedSchema` from day one.

### 7.2 Data model

A **single `LogEvent` entity with a `kind` discriminator** rather than a class hierarchy. SwiftData's polymorphic support is fragile under CloudKit mirroring, and a flat model makes the timeline query, the export, and the widget snapshot trivially simple.

```
Baby
  id: UUID, name, birthDate, sex?, dueDate?, photoData?, isArchived
  → events: [LogEvent]
  → growthPoints: [GrowthPoint]

LogEvent
  id: UUID                    // client-generated, idempotency key
  kind: EventKind             // .breastfeed .bottle .diaper .sleep .pump .medication
                              // .tummyTime .temperature .note .milestone
  startedAt: Date
  endedAt: Date?              // nil while a timer is running
  // sparse, kind-specific columns — all optional
  side: Side?                 // .left .right .both
  volumeMl: Double?
  feedContents: FeedContents?
  diaperKind: DiaperKind?     // .wet .dirty .both
  stoolColor: StoolColor?
  stoolConsistency: StoolConsistency?
  sleepLocation: SleepLocation?
  medicationName: String?
  doseText: String?           // free text; app never computes a dose
  temperatureC: Double?
  note: String?
  // provenance
  createdBy: String?          // caregiver display name
  source: EventSource?        // .manual .widget .siri .voice .watch .import
  createdAt: Date, modifiedAt: Date

GrowthPoint  { id, measuredAt, weightKg?, lengthCm?, headCm? }
CaregiverPrefs { id, displayName, notificationSettings, theme }
ReminderRule  { id, kind, intervalSeconds, maxGapSeconds?, isEnabled, quietHoursPolicy }
KnowledgeCard { id, question, answer, sourceName, sourceURL, retrievedAt, ageBandLow, ageBandHigh, embedding: Data? }
```

**Invariants (enforce in a domain service, test them):**
- At most one running timer per `kind` per baby.
- `endedAt >= startedAt` when both present.
- `startedAt` may not be in the future.
- Duplicate `id` → upsert, never insert.

### 7.3 Module layout

```
Nestling/
├── project.yml                     # XcodeGen
├── Makefile                        # neutral command surface (see AGENTS.md)
├── AGENTS.md · CLAUDE.md · .cursorrules
├── Sources/
│   ├── NestlingKit/                # pure Swift, no UI — 100% unit-testable
│   │   ├── Models/                 # SwiftData @Model types + enums
│   │   ├── Store/                  # ModelContainer setup, CloudKit config
│   │   ├── Domain/                 # LogService, TimerService, invariants
│   │   ├── Scheduling/             # ReminderEngine (pure fn: state → [Request])
│   │   ├── Insights/               # daily rollups, observation generator
│   │   ├── Knowledge/              # content pack, retrieval, triage classifier
│   │   └── Export/                 # CSV/JSON encoders, PDF model
│   ├── NestlingIntents/            # App Intents — shared by all extensions
│   ├── NestlingApp/                # SwiftUI app target
│   ├── NestlingWidgets/            # WidgetKit + ControlWidget + Live Activity UI
│   └── NestlingWatch/              # watchOS (Phase 7)
├── Resources/knowledge/            # versioned JSON content pack
└── Tests/
    ├── NestlingKitTests/           # Swift Testing
    └── NestlingUITests/            # tap-count + timing assertions
```

**The critical structural rule:** `NestlingKit` and `NestlingIntents` must not import SwiftUI or UIKit. The reminder engine in particular is a pure function `(events, rules, now) -> [UNNotificationRequest]` so it can be exhaustively tested without a device. Widget/Control/Siri intent handlers stay thin — they call `NestlingKit` services and nothing else.

---

## 8. Monetization

**Free forever:** all logging, all reminders, all widgets, Siri, unlimited caregivers, CSV export, the knowledge base, and one baby. This is deliberately more generous than every competitor, because in this category the recommendation channel is other parents and pediatricians, and a crippled free tier kills word of mouth.

**Nestling Plus** — $4.99/mo or $29.99/yr or **$59.99 lifetime** (lead with lifetime; parents of newborns are acutely aware they will not need this in two years):
- Pediatrician PDF summary
- Multiple babies / twins
- Full history beyond 30 days in charts (data is never deleted or held hostage — the raw export stays free)
- Growth charts + WHO percentiles
- Photo montage
- Voice logging
- Custom themes / app icons

**Rules:** no dark patterns, no interstitial paywalls at 3 a.m., cancel-anytime copy on the paywall itself, and the paywall never appears while a timer is running.

---

## 9. Safety, privacy, and compliance

**This section is a shipping gate, not a footnote.**

### 9.1 Medical positioning
- App Store category: **Health & Fitness** (not Medical, not Kids). The Kids Category triggers a prohibition on transmitting personal or device information to third parties and bans third-party analytics — we comply with that anyway, but the category also constrains the paywall and the audience. The user is an adult parent; categorise accordingly.
- Apple reviews apps more strictly where inaccurate data or information could contribute to harm, and expects health-measurement claims to be backed by disclosed data and methodology. Therefore: **make no accuracy claims about anything the app infers.** Present logged data as logged data. Present guidance as sourced quotations of public health bodies.
- Persistent, unmissable disclaimer at first launch and in the Q&A footer: informational only, not medical advice, not a substitute for a pediatrician, call your provider or emergency services with concerns.
- Never the words: *diagnose, detect, monitor, prevent, treat, safe*.

### 9.2 Privacy
- **Default: on-device.** iCloud sync is opt-in at onboarding with plain-language copy.
- Health, fitness, and medical data may not be disclosed to third parties for advertising or data mining, and personal health information may not be stored in iCloud in the sense Apple prohibits — CloudKit private database with the user's own account is the sanctioned path; a third-party server holding infant health records is not a road to go down as a solo developer.
- App Privacy nutrition labels must match reality exactly; audit them on every release that touches data handling. Apple accepts reports of mismatched labels and can force edits or removal.
- Written privacy policy required (any app collecting user data needs one) — host it on GitHub Pages.
- **GDPR/CCPA:** data is about a child but collected from and controlled by a parent. Deletion must be complete and local (a single "delete everything" that also purges the CloudKit zone). Since there is no server, there is no data subject access request to service beyond the export button.
- No IDFA, no ATT prompt, no third-party SDKs of any kind in v1.

### 9.3 Content safety
- Every knowledge card carries a source and a retrieval date, both rendered in the UI.
- The red-flag triage classifier (§4.7) is deterministic, hand-written, unit-tested, and runs before any model. Its test suite is a shipping gate.
- The LLM path has a post-generation validator that rejects outputs containing dose units, diagnostic verbs, or any claim not traceable to a retrieved card.
- A **maternal mental health** path: any query or note matching distress patterns surfaces crisis resources (in the US, 988 Suicide & Crisis Lifeline; Postpartum Support International helpline) before anything else, with no model in the loop.

---

## 10. Risks

| Risk | Severity | Mitigation |
| --- | --- | --- |
| No Mac / no Xcode | **Blocking** | Resolve before Phase 1 (§0). Structure the repo for batch compilation. |
| The LLM says something harmful about an infant | **Existential** | Retrieval-only facts + deterministic triage + output validator + full LLM-free fallback path. §4.7/§9.3. |
| App Review rejection under 1.4.1 | High | No accuracy or health-measurement claims; disclaimers; Health & Fitness category; sourced content only. |
| SwiftData + CloudKit sync bugs (a lost feed log) | High | Append-only events, client UUIDs, idempotent upserts, a local write-ahead log, and a sync-status indicator the user can see. Ship local-only first (Phase 1–3) and add sync as an isolated phase. |
| 64-notification cap causes missed reminders | Medium | Rolling 24h horizon + reconcile on foreground, on write, and in a background refresh task. Unit-test the scheduler as a pure function. |
| Battery drain from Live Activities / background work | Medium | Live Activity only while a timer runs; no background location; Instruments energy profile per release. |
| Feature creep into sleep-training / medical coaching | Medium | §5 is a contract. |
| Solo maintenance burden post-launch | Medium | Free tier that costs nothing to serve; no backend to operate; lifetime tier to avoid a subscription support treadmill. |
| Apple Intelligence unavailable on user's device | Low | Every AI feature is additive with a deterministic fallback. Branch on availability, never assume. |

---

## 11. Release plan

| Milestone | Contents | Gate |
| --- | --- | --- |
| **M0 — Skeleton** | Repo, XcodeGen, CI, model layer, tests | `make ci` green |
| **M1 — Local MVP** | Logging, timeline, Now screen, timers | Dogfood: 48h of real use with no data loss |
| **M2 — Reminders** | Notification engine + actionable notifications | Scheduler test suite 100% branch coverage |
| **M3 — Glanceable** | Widgets, Controls, Live Activity, Siri | Time-to-log < 3s measured on device |
| **M4 — Shared** | CloudKit sync + CKShare caregivers | Two-device sync soak test, 72h |
| **M5 — Insightful** | Daily rollups, pediatrician PDF, CSV/JSON | A real pediatrician reads the PDF and says it's useful |
| **M6 — Informed** | Knowledge pack, retrieval, triage, on-device Q&A | Triage suite green; adversarial red-team pass |
| **M7 — Voice + Watch** | Voice capture, watchOS app | Confirmation flow verified; Watch logs sync |
| **M8 — Ship** | StoreKit, paywall, privacy labels, App Store assets | TestFlight beta ≥10 real parents, ≥2 weeks |

Target: **M1–M3 is the honest MVP** and is where the product's thesis lives. Do not start M6 before M3 is fast.

---

## 12. Naming

`Nestling` is a working title (a nestling is a bird too young to leave the nest — apt, calm, and not baby-talk). Check App Store and USPTO before committing; the baby-app namespace is crowded. Alternates: *Hush*, *Nightfeed*, *Tally*, *Bassinet*, *Ledger for Two*.

---

## 13. Open questions

1. Twins: does the UI ship a baby-switcher in v1 or does the model just leave room for it? (Recommendation: model supports it from M0; UI in M8.)
2. Does the pediatrician PDF belong in the free tier as a distribution play rather than in Plus?
3. Is `SpeechAnalyzer` (iOS 26) worth an availability branch, or ship `SFSpeechRecognizer` only for v1?
4. Should the parent/postpartum tracker be in v1 (differentiation, and genuinely underserved) or v2 (scope)?
5. Knowledge content: author it yourself, or find a pediatric nurse / IBCLC to review it for a fee? (Strong recommendation: pay for review. It is the cheapest liability insurance in the project and it is a marketing asset.)