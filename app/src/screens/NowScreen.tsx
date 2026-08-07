import { useMemo, useState } from "react";
import { useNestling } from "../hooks/store";
import { useNow } from "../hooks/useCountdown";
import { sinceLastFeedMs } from "../domain/reminderEngine";
import { dayKey, formatElapsed } from "../domain/format";
import { QuickLogSheet } from "../components/QuickLogSheet";
import type { EventKind } from "../domain/types";

const LOG_BUTTONS: { kind: EventKind; icon: string; label: string }[] = [
  { kind: "breastfeed", icon: "🤱", label: "Feed" },
  { kind: "bottle", icon: "🍼", label: "Bottle" },
  { kind: "diaper", icon: "💧", label: "Diaper" },
  { kind: "sleep", icon: "😴", label: "Sleep" },
  { kind: "pump", icon: "🥛", label: "Pump" },
];

const KIND_ICON: Record<EventKind, string> = {
  breastfeed: "🤱",
  bottle: "🍼",
  diaper: "💧",
  sleep: "😴",
  pump: "🥛",
};

export function NowScreen() {
  const { baby, events, rules, endTimer } = useNestling();
  const now = useNow();
  const [sheetKind, setSheetKind] = useState<EventKind | null>(null);

  const live = events.filter((e) => e.deletedAt === undefined);

  const runningTimers = useMemo(
    () => live.filter((e) => e.endedAt === undefined),
    [live]
  );

  const sinceFeed = baby ? sinceLastFeedMs(live, baby.id, now) : undefined;
  const rule = rules[0];
  const nextWindowMs = useMemo(() => {
    if (sinceFeed === undefined || !rule) return undefined;
    return rule.intervalSeconds * 1000 - sinceFeed;
  }, [sinceFeed, rule]);

  const todayKey = dayKey(now);
  const todayEvents = live.filter((e) => dayKey(e.startedAt) === todayKey);
  const feedCount = todayEvents.filter((e) => e.kind === "breastfeed" || e.kind === "bottle").length;
  const wetCount = todayEvents.filter((e) => e.kind === "diaper" && (e.diaperKind === "wet" || e.diaperKind === "both")).length;
  const dirtyCount = todayEvents.filter((e) => e.kind === "diaper" && (e.diaperKind === "dirty" || e.diaperKind === "both")).length;
  const sleepMs = todayEvents
    .filter((e) => e.kind === "sleep" && e.endedAt !== undefined)
    .reduce((sum, e) => sum + (e.endedAt! - e.startedAt), 0);

  return (
    <div className="scroll-area">
      {runningTimers.map((t) => (
        <div className="active-timer-card" key={t.id}>
          <div>
            <div className="kind">
              {KIND_ICON[t.kind]} {t.kind === "breastfeed" ? `Feeding${t.side ? ` · ${t.side}` : ""}` : t.kind === "sleep" ? "Sleeping" : "Pumping"}
            </div>
            <div className="elapsed">{formatElapsed(now - t.startedAt)}</div>
          </div>
          <button className="stop-button" onClick={() => endTimer(t.id)}>
            Stop
          </button>
        </div>
      ))}

      <div className="card since-last">
        <div className="value">{sinceFeed === undefined ? "—" : formatElapsed(sinceFeed)}</div>
        <div className="label">{sinceFeed === undefined ? "No feeds logged yet" : "since last feed"}</div>
        {nextWindowMs !== undefined && (
          <div className="window">
            {nextWindowMs > 0
              ? `Next window in ${formatElapsed(nextWindowMs)}`
              : `Feed window open — ${formatElapsed(-nextWindowMs)} past the usual gap`}
          </div>
        )}
      </div>

      <div className="card">
        <div className="tally-strip">
          <div className="tally-item">
            <div className="n">{feedCount}</div>
            <div className="label">Feeds</div>
          </div>
          <div className="tally-item">
            <div className="n">{wetCount}</div>
            <div className="label">Wet</div>
          </div>
          <div className="tally-item">
            <div className="n">{dirtyCount}</div>
            <div className="label">Dirty</div>
          </div>
          <div className="tally-item">
            <div className="n">{formatElapsed(sleepMs)}</div>
            <div className="label">Sleep</div>
          </div>
        </div>
      </div>

      <div className="bottom-zone" style={{ borderTop: "none", padding: "8px 0 24px" }}>
        <div className="log-row">
          {LOG_BUTTONS.map((b) => (
            <button key={b.kind} className="log-button" onClick={() => setSheetKind(b.kind)}>
              <span className="icon">{b.icon}</span>
              <span className="label">{b.label}</span>
            </button>
          ))}
        </div>
      </div>

      {sheetKind && <QuickLogSheet kind={sheetKind} onClose={() => setSheetKind(null)} />}
    </div>
  );
}
