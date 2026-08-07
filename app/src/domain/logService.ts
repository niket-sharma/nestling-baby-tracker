import type { EventKind, EventSource, LogEvent } from "./types";
import { LogServiceException } from "./errors";
import type { Clock } from "./clock";

// Kinds that are logged as instantaneous points rather than started/stopped ranges.
const INSTANT_KINDS: ReadonlySet<EventKind> = new Set(["diaper"]);

function isRunning(e: LogEvent): boolean {
  return e.endedAt === undefined && e.deletedAt === undefined;
}

function activeEvents(events: LogEvent[]): LogEvent[] {
  return events.filter((e) => e.deletedAt === undefined);
}

/** Invariant: at most one running timer per kind per baby. */
export function findRunningTimer(
  events: LogEvent[],
  babyId: string,
  kind: EventKind
): LogEvent | undefined {
  return activeEvents(events).find(
    (e) => e.babyId === babyId && e.kind === kind && isRunning(e)
  );
}

export interface StartTimerInput {
  babyId: string;
  kind: EventKind;
  startedAt: number;
  source?: EventSource;
  extra?: Partial<LogEvent>;
}

/** Starts a timer-based event (breastfeed, sleep, pump). Throws if one is already running. */
export function startTimer(
  events: LogEvent[],
  input: StartTimerInput,
  clock: Clock,
  newId: () => string
): LogEvent {
  const now = clock.now();
  if (input.startedAt > now) {
    throw new LogServiceException({ kind: "future-start", startedAt: input.startedAt, now });
  }
  const running = findRunningTimer(events, input.babyId, input.kind);
  if (running) {
    throw new LogServiceException({
      kind: "timer-already-running",
      eventKind: input.kind,
      babyId: input.babyId,
      existingEventId: running.id,
    });
  }
  return {
    id: newId(),
    babyId: input.babyId,
    kind: input.kind,
    startedAt: input.startedAt,
    source: input.source ?? "manual",
    createdAt: now,
    modifiedAt: now,
    ...input.extra,
  };
}

/** Ends a running timer-based event. */
export function endTimer(event: LogEvent, endedAt: number, clock: Clock): LogEvent {
  if (endedAt < event.startedAt) {
    throw new LogServiceException({
      kind: "invalid-range",
      startedAt: event.startedAt,
      endedAt,
    });
  }
  return { ...event, endedAt, modifiedAt: clock.now() };
}

export interface LogInstantInput {
  babyId: string;
  kind: EventKind;
  startedAt: number;
  extra?: Partial<LogEvent>;
  source?: EventSource;
}

/** Logs an instantaneous event (diaper) or a manually-entered already-complete range (bottle, backdated feed). */
export function logInstant(
  input: LogInstantInput,
  clock: Clock,
  newId: () => string
): LogEvent {
  const now = clock.now();
  if (input.startedAt > now) {
    throw new LogServiceException({ kind: "future-start", startedAt: input.startedAt, now });
  }
  const endedAt = input.extra?.endedAt;
  if (endedAt !== undefined && endedAt < input.startedAt) {
    throw new LogServiceException({
      kind: "invalid-range",
      startedAt: input.startedAt,
      endedAt,
    });
  }
  return {
    id: newId(),
    babyId: input.babyId,
    kind: input.kind,
    startedAt: input.startedAt,
    source: input.source ?? "manual",
    createdAt: now,
    modifiedAt: now,
    ...input.extra,
  };
}

/** Duplicate id -> upsert, never insert. */
export function upsert(events: LogEvent[], event: LogEvent): LogEvent[] {
  const index = events.findIndex((e) => e.id === event.id);
  if (index === -1) return [...events, event];
  const copy = events.slice();
  copy[index] = event;
  return copy;
}

/** Soft delete — tombstone, never a hard remove, so undo and future sync stay safe. */
export function softDelete(events: LogEvent[], id: string, clock: Clock): LogEvent[] {
  return events.map((e) => (e.id === id ? { ...e, deletedAt: clock.now(), modifiedAt: clock.now() } : e));
}

export function restore(events: LogEvent[], id: string, clock: Clock): LogEvent[] {
  return events.map((e) =>
    e.id === id ? { ...e, deletedAt: undefined, modifiedAt: clock.now() } : e
  );
}

export function isInstantKind(kind: EventKind): boolean {
  return INSTANT_KINDS.has(kind);
}

/** Plausible-ceiling in ms per kind, used to flag "did this end?" on relaunch. PRD §7.2 / Phase 1 task 3. */
const PLAUSIBLE_CEILING_MS: Partial<Record<EventKind, number>> = {
  breastfeed: 2 * 60 * 60 * 1000,
  sleep: 8 * 60 * 60 * 1000,
  pump: 1 * 60 * 60 * 1000,
};

export function staleRunningTimers(events: LogEvent[], now: number): LogEvent[] {
  return activeEvents(events).filter((e) => {
    if (!isRunning(e)) return false;
    const ceiling = PLAUSIBLE_CEILING_MS[e.kind];
    if (ceiling === undefined) return false;
    return now - e.startedAt > ceiling;
  });
}
