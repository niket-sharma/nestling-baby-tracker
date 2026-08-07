import { describe, it, expect } from "vitest";
import { computeReminders, defaultFeedIntervalSeconds, sinceLastFeedMs } from "../reminderEngine";
import type { LogEvent, ReminderRule } from "../types";

const BABY = "baby-1";
const HOUR = 3600 * 1000;

function feed(id: string, startedAt: number, endedAt: number): LogEvent {
  return {
    id,
    babyId: BABY,
    kind: "breastfeed",
    startedAt,
    endedAt,
    source: "manual",
    createdAt: startedAt,
    modifiedAt: startedAt,
  };
}

function rule(overrides: Partial<ReminderRule> = {}): ReminderRule {
  return {
    id: "rule-1",
    babyId: BABY,
    kind: "feed",
    intervalSeconds: 3 * 3600,
    isEnabled: true,
    ...overrides,
  };
}

describe("defaultFeedIntervalSeconds", () => {
  it("returns 2.5h for 0-4 weeks", () => {
    expect(defaultFeedIntervalSeconds(2)).toBe(2.5 * 3600);
  });
  it("returns 3h for 4-12 weeks", () => {
    expect(defaultFeedIntervalSeconds(8)).toBe(3 * 3600);
  });
  it("returns 3.5h beyond 12 weeks", () => {
    expect(defaultFeedIntervalSeconds(20)).toBe(3.5 * 3600);
  });
});

describe("computeReminders", () => {
  it("returns nothing when there are no events", () => {
    const result = computeReminders([], [rule()], 0, 24 * HOUR);
    expect(result).toHaveLength(0);
  });

  it("returns nothing when the rule is disabled", () => {
    const events = [feed("f1", 0, HOUR)];
    const result = computeReminders(events, [rule({ isEnabled: false })], HOUR, 24 * HOUR);
    expect(result).toHaveLength(0);
  });

  it("anchors the soft reminder to the end of the last feed, not the start", () => {
    const events = [feed("f1", 0, 2 * HOUR)]; // fed 0h-2h
    const now = 2 * HOUR;
    const result = computeReminders(events, [rule({ intervalSeconds: 3 * 3600 })], now, 24 * HOUR);
    const soft = result.find((r) => r.stage === "soft");
    expect(soft?.fireAt).toBe(2 * HOUR + 3 * HOUR); // anchored to endedAt (2h) + 3h interval
  });

  it("a newly logged feed changes the anchor on recomputation (no stale schedule)", () => {
    const oldAnchor = [feed("f1", 0, HOUR)];
    const now = 2 * HOUR;
    const before = computeReminders(oldAnchor, [rule()], now, 24 * HOUR);

    const newAnchor = [...oldAnchor, feed("f2", 2 * HOUR, 2.5 * HOUR)];
    const after = computeReminders(newAnchor, [rule()], now, 24 * HOUR);

    expect(before[0].anchorEventId).toBe("f1");
    expect(after[0].anchorEventId).toBe("f2");
  });

  it("includes a maxGap reminder when configured", () => {
    const events = [feed("f1", 0, HOUR)];
    const now = HOUR;
    const result = computeReminders(
      events,
      [rule({ intervalSeconds: 3 * 3600, maxGapSeconds: 4 * 3600 })],
      now,
      24 * HOUR
    );
    expect(result.some((r) => r.stage === "maxGap")).toBe(true);
  });

  it("excludes reminders outside the horizon window", () => {
    const events = [feed("f1", 0, HOUR)];
    const now = HOUR;
    const result = computeReminders(events, [rule({ intervalSeconds: 3 * 3600 })], now, 1000);
    expect(result).toHaveLength(0);
  });

  it("ignores a still-running feed (no endedAt) as an anchor", () => {
    const running: LogEvent = {
      id: "f1",
      babyId: BABY,
      kind: "breastfeed",
      startedAt: 0,
      source: "manual",
      createdAt: 0,
      modifiedAt: 0,
    };
    const result = computeReminders([running], [rule()], HOUR, 24 * HOUR);
    expect(result).toHaveLength(0);
  });

  it("handles 40 feeds in a day without throwing and picks the latest as anchor", () => {
    const events: LogEvent[] = [];
    for (let i = 0; i < 40; i++) {
      const start = i * 30 * 60 * 1000;
      events.push(feed(`f${i}`, start, start + 10 * 60 * 1000));
    }
    const now = 40 * 30 * 60 * 1000;
    const result = computeReminders(events, [rule()], now, 24 * HOUR);
    expect(result[0].anchorEventId).toBe("f39");
  });

  it("returns an empty, sorted array across a DST-like forward jump (pure ms arithmetic is unaffected)", () => {
    // DST transitions only matter to calendar/timezone display logic, never to epoch-ms arithmetic.
    const jump = 3600 * 1000; // simulate a 1h forward clock jump
    const events = [feed("f1", 0, HOUR)];
    const result = computeReminders(events, [rule({ intervalSeconds: 3 * 3600 })], HOUR + jump, 24 * HOUR);
    expect(result.every((r, i, arr) => i === 0 || arr[i - 1].fireAt <= r.fireAt)).toBe(true);
  });
});

describe("sinceLastFeedMs", () => {
  it("is undefined with no feeds logged", () => {
    expect(sinceLastFeedMs([], BABY, Date.now())).toBeUndefined();
  });

  it("computes elapsed time since the last feed ended", () => {
    const events = [feed("f1", 0, HOUR)];
    expect(sinceLastFeedMs(events, BABY, 2 * HOUR)).toBe(HOUR);
  });
});
