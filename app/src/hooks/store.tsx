import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Baby, CaregiverPrefs, EventKind, EventSource, LogEvent, ReminderRule } from "../domain/types";
import { defaultCaregiverPrefs } from "../domain/types";
import { systemClock } from "../domain/clock";
import * as LogService from "../domain/logService";
import { defaultFeedIntervalSeconds } from "../domain/reminderEngine";
import * as db from "../storage/db";

const newId = () => crypto.randomUUID();

interface NestlingState {
  loading: boolean;
  baby: Baby | null;
  events: LogEvent[]; // includes tombstoned; views filter as needed
  prefs: CaregiverPrefs;
  rules: ReminderRule[];
  createBaby: (input: { name: string; birthDate: string; feedingMethod: "breast" | "bottle" | "mixed" }) => Promise<void>;
  startTimer: (kind: EventKind, extra?: Partial<LogEvent>) => Promise<LogEvent>;
  endTimer: (eventId: string, endedAt?: number) => Promise<void>;
  logInstant: (kind: EventKind, startedAt: number, extra?: Partial<LogEvent>, source?: EventSource) => Promise<LogEvent>;
  deleteEvent: (id: string) => Promise<void>;
  undoDelete: (id: string) => Promise<void>;
  updateEvent: (id: string, patch: Partial<LogEvent>) => Promise<void>;
  runningTimer: (kind: EventKind) => LogEvent | undefined;
}

const NestlingContext = createContext<NestlingState | undefined>(undefined);

function ageWeeksFor(birthDate: string, now: number): number {
  const birth = new Date(birthDate).getTime();
  return Math.max(0, (now - birth) / (7 * 24 * 60 * 60 * 1000));
}

export function NestlingProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [baby, setBaby] = useState<Baby | null>(null);
  const [events, setEvents] = useState<LogEvent[]>([]);
  const [prefs, setPrefs] = useState<CaregiverPrefs>(defaultCaregiverPrefs);
  const [rules, setRules] = useState<ReminderRule[]>([]);

  useEffect(() => {
    (async () => {
      const babies = await db.loadBabies();
      const existing = babies.find((b) => !b.isArchived) ?? null;
      if (existing) {
        setBaby(existing);
        const [loadedEvents, loadedRules, loadedPrefs] = await Promise.all([
          db.loadEvents(existing.id),
          db.loadRules(existing.id),
          db.loadPrefs(),
        ]);
        setEvents(loadedEvents);
        setRules(loadedRules);
        if (loadedPrefs) setPrefs(loadedPrefs);
      }
      setLoading(false);
    })();
  }, []);

  const createBaby = useCallback(async (input: { name: string; birthDate: string; feedingMethod: "breast" | "bottle" | "mixed" }) => {
    const now = systemClock.now();
    const newBaby: Baby = {
      id: newId(),
      name: input.name,
      birthDate: input.birthDate,
      isArchived: false,
    };
    const intervalSeconds = defaultFeedIntervalSeconds(ageWeeksFor(input.birthDate, now));
    const rule: ReminderRule = {
      id: newId(),
      babyId: newBaby.id,
      kind: "feed",
      intervalSeconds,
      maxGapSeconds: ageWeeksFor(input.birthDate, now) <= 2 ? 4 * 3600 : undefined,
      isEnabled: true,
    };
    await db.saveBaby(newBaby);
    await db.saveRule(rule);
    setBaby(newBaby);
    setRules([rule]);
    setEvents([]);
  }, []);

  const persistEvent = useCallback(async (event: LogEvent) => {
    setEvents((prev) => LogService.upsert(prev, event));
    await db.saveEvent(event);
  }, []);

  const startTimer = useCallback(
    async (kind: EventKind, extra?: Partial<LogEvent>) => {
      if (!baby) throw new Error("no baby configured");
      const event = LogService.startTimer(events, { babyId: baby.id, kind, startedAt: systemClock.now(), extra }, systemClock, newId);
      await persistEvent(event);
      return event;
    },
    [baby, events, persistEvent]
  );

  const endTimer = useCallback(
    async (eventId: string, endedAt?: number) => {
      const event = events.find((e) => e.id === eventId);
      if (!event) return;
      const ended = LogService.endTimer(event, endedAt ?? systemClock.now(), systemClock);
      await persistEvent(ended);
    },
    [events, persistEvent]
  );

  const logInstant = useCallback(
    async (kind: EventKind, startedAt: number, extra?: Partial<LogEvent>, source?: EventSource) => {
      if (!baby) throw new Error("no baby configured");
      const event = LogService.logInstant({ babyId: baby.id, kind, startedAt, extra, source }, systemClock, newId);
      await persistEvent(event);
      return event;
    },
    [baby, persistEvent]
  );

  const deleteEvent = useCallback(
    async (id: string) => {
      setEvents((prev) => LogService.softDelete(prev, id, systemClock));
      const updated = events.find((e) => e.id === id);
      if (updated) await db.saveEvent({ ...updated, deletedAt: systemClock.now(), modifiedAt: systemClock.now() });
    },
    [events]
  );

  const undoDelete = useCallback(
    async (id: string) => {
      setEvents((prev) => LogService.restore(prev, id, systemClock));
      const updated = events.find((e) => e.id === id);
      if (updated) await db.saveEvent({ ...updated, deletedAt: undefined, modifiedAt: systemClock.now() });
    },
    [events]
  );

  const updateEvent = useCallback(
    async (id: string, patch: Partial<LogEvent>) => {
      const event = events.find((e) => e.id === id);
      if (!event) return;
      const updated: LogEvent = { ...event, ...patch, modifiedAt: systemClock.now() };
      await persistEvent(updated);
    },
    [events, persistEvent]
  );

  const runningTimer = useCallback(
    (kind: EventKind) => (baby ? LogService.findRunningTimer(events, baby.id, kind) : undefined),
    [baby, events]
  );

  const value = useMemo<NestlingState>(
    () => ({
      loading,
      baby,
      events,
      prefs,
      rules,
      createBaby,
      startTimer,
      endTimer,
      logInstant,
      deleteEvent,
      undoDelete,
      updateEvent,
      runningTimer,
    }),
    [loading, baby, events, prefs, rules, createBaby, startTimer, endTimer, logInstant, deleteEvent, undoDelete, updateEvent, runningTimer]
  );

  return <NestlingContext.Provider value={value}>{children}</NestlingContext.Provider>;
}

export function useNestling(): NestlingState {
  const ctx = useContext(NestlingContext);
  if (!ctx) throw new Error("useNestling must be used within NestlingProvider");
  return ctx;
}
