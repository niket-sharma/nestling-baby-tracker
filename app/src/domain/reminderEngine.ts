import type { LogEvent, ReminderRule } from "./types";

/**
 * Age-band default feed intervals.
 * Source: AAP/HealthyChildren, "most newborns feed 8-12 times a day" — retrieved 2026-08-07.
 * https://www.healthychildren.org/English/ages-stages/baby/feeding-nutrition/Pages/default.aspx
 */
export const DEFAULT_FEED_INTERVAL_SECONDS_BY_AGE_WEEKS: { maxWeeks: number; seconds: number }[] = [
  { maxWeeks: 4, seconds: 2.5 * 3600 },
  { maxWeeks: 12, seconds: 3 * 3600 },
  { maxWeeks: Infinity, seconds: 3.5 * 3600 },
];

export function defaultFeedIntervalSeconds(ageWeeks: number): number {
  const band = DEFAULT_FEED_INTERVAL_SECONDS_BY_AGE_WEEKS.find((b) => ageWeeks <= b.maxWeeks);
  return band?.seconds ?? DEFAULT_FEED_INTERVAL_SECONDS_BY_AGE_WEEKS.at(-1)!.seconds;
}

export type PendingReminderStage = "soft" | "firm" | "maxGap";

export interface PendingReminder {
  babyId: string;
  stage: PendingReminderStage;
  fireAt: number; // epoch ms
  anchorEventId: string;
}

const FEED_KINDS = new Set(["breastfeed", "bottle"]);

function lastFeedEnd(events: LogEvent[], babyId: string): LogEvent | undefined {
  return events
    .filter((e) => e.deletedAt === undefined && e.babyId === babyId && FEED_KINDS.has(e.kind) && e.endedAt !== undefined)
    .sort((a, b) => b.endedAt! - a.endedAt!)[0];
}

/**
 * Pure function: (events, rules, now, horizon) -> reminders due within the horizon window.
 * No UNUserNotificationCenter / Notification API call inside — the caller schedules delivery.
 * Anchored to the end of the last feed; a newly logged feed makes prior anchors irrelevant
 * because this is recomputed from current state every time, not from a stored schedule.
 */
export function computeReminders(
  events: LogEvent[],
  rules: ReminderRule[],
  now: number,
  horizonMs: number
): PendingReminder[] {
  const reminders: PendingReminder[] = [];

  for (const rule of rules) {
    if (!rule.isEnabled || rule.kind !== "feed") continue;
    const anchor = lastFeedEnd(events, rule.babyId);
    if (!anchor || anchor.endedAt === undefined) continue;

    const softAt = anchor.endedAt + rule.intervalSeconds * 1000;
    const firmAt = anchor.endedAt + rule.intervalSeconds * 1000 * 1.5;

    if (softAt >= now && softAt <= now + horizonMs) {
      reminders.push({ babyId: rule.babyId, stage: "soft", fireAt: softAt, anchorEventId: anchor.id });
    }
    if (firmAt >= now && firmAt <= now + horizonMs) {
      reminders.push({ babyId: rule.babyId, stage: "firm", fireAt: firmAt, anchorEventId: anchor.id });
    }
    if (rule.maxGapSeconds !== undefined) {
      const maxGapAt = anchor.endedAt + rule.maxGapSeconds * 1000;
      if (maxGapAt >= now && maxGapAt <= now + horizonMs) {
        reminders.push({ babyId: rule.babyId, stage: "maxGap", fireAt: maxGapAt, anchorEventId: anchor.id });
      }
    }
  }

  return reminders.sort((a, b) => a.fireAt - b.fireAt);
}

export function sinceLastFeedMs(events: LogEvent[], babyId: string, now: number): number | undefined {
  const anchor = lastFeedEnd(events, babyId);
  if (!anchor || anchor.endedAt === undefined) return undefined;
  return now - anchor.endedAt;
}
