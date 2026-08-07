# Nestling — PWA track

The v1 implementation of the newborn tracker described in `../Prd.md`, built as an installable
Progressive Web App because this environment has no Mac/Xcode (see `../Prd.md` §0 and
`../implementation-plan.md` "PWA Track" for why, and what's deferred to a native Swift port).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173, live reload
```

## Install on an iPhone

1. Run `npm run build && npm run preview -- --host` (or deploy `dist/` to any static host/HTTPS URL —
   iOS requires HTTPS, except for `localhost`, for a PWA to be fully installable).
2. Open the URL in **Safari** on the iPhone (must be Safari, not Chrome — only Safari exposes
   "Add to Home Screen" with full PWA support on iOS).
3. Tap the **Share** icon → **Add to Home Screen**.
4. Launch it from the Home Screen icon — it opens full-screen, no browser chrome, exactly like a
   native app.

## What works today

- Log breastfeeds, bottles, diapers, sleep, and pumps in ≤2 taps from the Now screen.
- Live-running timers for breastfeed/sleep/pump with an active-timer card.
- Backdating chips (`now / −15m / −30m / −1h`) on every quick-log sheet.
- Timeline with 10-second undo, tap-to-edit, delete (soft-delete/tombstone, never a hard remove).
- Dark-first, true-black theme.
- ≤4-screen onboarding; notification permission is intentionally never requested (no delivery
  mechanism is wired up yet — see below).
- Fully offline, local-only (IndexedDB). Nothing leaves the device; no backend, no accounts.
- Installable + offline-cached via a service worker (`vite-plugin-pwa`).

## Known gaps vs. the native plan

- **No background notifications.** The reminder-engine math (`src/domain/reminderEngine.ts`) is
  ported 1:1 from the PRD's spec and fully unit-tested, but iOS Safari PWAs cannot reliably
  schedule notifications while the app is closed or the phone is locked without a push server —
  and a push server contradicts the PRD's zero-backend principle (§5). This is a known,
  deliberate gap, not a bug.
- No widgets, Live Activities, Siri/App Intents, CloudKit caregiver sync, on-device Q&A, voice
  logging, or Watch app — all native-only, deferred to the Swift port (native Phases 3–8,
  unchanged in `../implementation-plan.md`).

## Tests

```bash
npm test    # Vitest: 33 domain unit tests (logService, reminderEngine) +
            # 2 full-app integration tests (jsdom + fake-indexeddb) covering
            # onboarding → logging → timer start/stop → timeline → undo → edit →
            # remount persistence, and the concurrent-timer invariant.
```

`src/domain/` has no React import and is the PWA analogue of the native plan's `NestlingKit` —
a future Swift port should be able to translate it close to line-for-line.
