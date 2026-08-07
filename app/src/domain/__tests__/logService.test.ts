import { describe, it, expect } from "vitest";
import { fixedClock } from "../clock";
import {
  startTimer,
  endTimer,
  logInstant,
  upsert,
  softDelete,
  restore,
  findRunningTimer,
  staleRunningTimers,
} from "../logService";
import { LogServiceException } from "../errors";
import type { LogEvent } from "../types";

const BABY = "baby-1";
let idCounter = 0;
const newId = () => `id-${++idCounter}`;

describe("startTimer", () => {
  it("creates a running event with no endedAt", () => {
    const clock = fixedClock(1000);
    const e = startTimer([], { babyId: BABY, kind: "breastfeed", startedAt: 1000 }, clock, newId);
    expect(e.endedAt).toBeUndefined();
    expect(e.startedAt).toBe(1000);
  });

  it("rejects a future startedAt", () => {
    const clock = fixedClock(1000);
    expect(() =>
      startTimer([], { babyId: BABY, kind: "breastfeed", startedAt: 5000 }, clock, newId)
    ).toThrow(LogServiceException);
  });

  it("rejects a second concurrent timer of the same kind for the same baby", () => {
    const clock = fixedClock(2000);
    const first = startTimer([], { babyId: BABY, kind: "sleep", startedAt: 1000 }, clock, newId);
    expect(() =>
      startTimer([first], { babyId: BABY, kind: "sleep", startedAt: 1500 }, clock, newId)
    ).toThrow(LogServiceException);
  });

  it("allows concurrent timers of different kinds for the same baby", () => {
    const clock = fixedClock(2000);
    const feed = startTimer([], { babyId: BABY, kind: "breastfeed", startedAt: 1000 }, clock, newId);
    expect(() =>
      startTimer([feed], { babyId: BABY, kind: "sleep", startedAt: 1500 }, clock, newId)
    ).not.toThrow();
  });

  it("allows concurrent timers of the same kind for different babies", () => {
    const clock = fixedClock(2000);
    const feedA = startTimer([], { babyId: "baby-A", kind: "sleep", startedAt: 1000 }, clock, newId);
    expect(() =>
      startTimer([feedA], { babyId: "baby-B", kind: "sleep", startedAt: 1500 }, clock, newId)
    ).not.toThrow();
  });
});

describe("endTimer", () => {
  it("sets endedAt when valid", () => {
    const clock = fixedClock(5000);
    const running = startTimer([], { babyId: BABY, kind: "sleep", startedAt: 1000 }, fixedClock(1000), newId);
    const ended = endTimer(running, 4000, clock);
    expect(ended.endedAt).toBe(4000);
  });

  it("rejects endedAt before startedAt", () => {
    const running = startTimer([], { babyId: BABY, kind: "sleep", startedAt: 1000 }, fixedClock(1000), newId);
    expect(() => endTimer(running, 500, fixedClock(2000))).toThrow(LogServiceException);
  });

  it("accepts endedAt === startedAt (instantaneous range)", () => {
    const running = startTimer([], { babyId: BABY, kind: "pump", startedAt: 1000 }, fixedClock(1000), newId);
    const ended = endTimer(running, 1000, fixedClock(1000));
    expect(ended.endedAt).toBe(1000);
  });
});

describe("logInstant", () => {
  it("rejects a future startedAt", () => {
    expect(() =>
      logInstant({ babyId: BABY, kind: "diaper", startedAt: 9999 }, fixedClock(1000), newId)
    ).toThrow(LogServiceException);
  });

  it("rejects an inverted explicit range", () => {
    expect(() =>
      logInstant(
        { babyId: BABY, kind: "bottle", startedAt: 1000, extra: { endedAt: 500 } },
        fixedClock(2000),
        newId
      )
    ).toThrow(LogServiceException);
  });

  it("logs a complete bottle event", () => {
    const e = logInstant(
      { babyId: BABY, kind: "bottle", startedAt: 1000, extra: { endedAt: 1200, volumeMl: 90 } },
      fixedClock(2000),
      newId
    );
    expect(e.volumeMl).toBe(90);
    expect(e.endedAt).toBe(1200);
  });
});

describe("upsert", () => {
  it("inserts a new event", () => {
    const e: LogEvent = mkEvent("a");
    const result = upsert([], e);
    expect(result).toHaveLength(1);
  });

  it("upserts on duplicate id rather than inserting a second row", () => {
    const e: LogEvent = mkEvent("a");
    const updated: LogEvent = { ...e, note: "changed" };
    const result = upsert([e], updated);
    expect(result).toHaveLength(1);
    expect(result[0].note).toBe("changed");
  });
});

describe("softDelete / restore", () => {
  it("tombstones instead of removing", () => {
    const e = mkEvent("a");
    const result = softDelete([e], "a", fixedClock(5000));
    expect(result).toHaveLength(1);
    expect(result[0].deletedAt).toBe(5000);
  });

  it("restore clears the tombstone (undo)", () => {
    const e = mkEvent("a");
    const deleted = softDelete([e], "a", fixedClock(5000));
    const restored = restore(deleted, "a", fixedClock(6000));
    expect(restored[0].deletedAt).toBeUndefined();
  });

  it("findRunningTimer ignores tombstoned events", () => {
    const running = startTimer([], { babyId: BABY, kind: "sleep", startedAt: 1000 }, fixedClock(1000), newId);
    const deleted = softDelete([running], running.id, fixedClock(2000));
    expect(findRunningTimer(deleted, BABY, "sleep")).toBeUndefined();
  });
});

describe("staleRunningTimers", () => {
  it("flags a breastfeed running longer than 2 hours", () => {
    const running = startTimer([], { babyId: BABY, kind: "breastfeed", startedAt: 0 }, fixedClock(0), newId);
    const stale = staleRunningTimers([running], 3 * 60 * 60 * 1000);
    expect(stale).toHaveLength(1);
  });

  it("does not flag a breastfeed running for 30 minutes", () => {
    const running = startTimer([], { babyId: BABY, kind: "breastfeed", startedAt: 0 }, fixedClock(0), newId);
    const stale = staleRunningTimers([running], 30 * 60 * 1000);
    expect(stale).toHaveLength(0);
  });

  it("does not flag a timer that has already ended", () => {
    const running = startTimer([], { babyId: BABY, kind: "sleep", startedAt: 0 }, fixedClock(0), newId);
    const ended = endTimer(running, 1000, fixedClock(1000));
    const stale = staleRunningTimers([ended], 20 * 60 * 60 * 1000);
    expect(stale).toHaveLength(0);
  });
});

function mkEvent(id: string): LogEvent {
  return {
    id,
    babyId: BABY,
    kind: "diaper",
    startedAt: 1000,
    diaperKind: "wet",
    source: "manual",
    createdAt: 1000,
    modifiedAt: 1000,
  };
}
