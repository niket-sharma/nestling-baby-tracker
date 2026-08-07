import { useMemo, useState } from "react";
import { useNestling } from "../hooks/store";
import { useNow } from "../hooks/useCountdown";
import { dayKey, formatDayHeader, formatTimeOfDay } from "../domain/format";
import { EditEventSheet } from "../components/EditEventSheet";
import type { EventKind, LogEvent } from "../domain/types";

const KIND_ICON: Record<EventKind, string> = {
  breastfeed: "🤱",
  bottle: "🍼",
  diaper: "💧",
  sleep: "😴",
  pump: "🥛",
};

function describe(e: LogEvent): string {
  switch (e.kind) {
    case "breastfeed":
      return `Breastfeed${e.side ? ` · ${e.side}` : ""}${e.endedAt === undefined ? " (running)" : ""}`;
    case "bottle":
      return `Bottle${e.volumeMl ? ` · ${e.volumeMl}ml` : ""}${e.feedContents ? ` · ${e.feedContents}` : ""}`;
    case "diaper":
      return `Diaper${e.diaperKind ? ` · ${e.diaperKind}` : ""}`;
    case "sleep":
      return `Sleep${e.sleepLocation ? ` · ${e.sleepLocation}` : ""}${e.endedAt === undefined ? " (running)" : ""}`;
    case "pump":
      return `Pump${e.volumeMl ? ` · ${e.volumeMl}ml` : ""}${e.endedAt === undefined ? " (running)" : ""}`;
  }
}

const UNDO_WINDOW_MS = 10_000;

export function TimelineScreen() {
  const { events, deleteEvent, undoDelete } = useNestling();
  const now = useNow();
  const [editing, setEditing] = useState<LogEvent | null>(null);
  const [pendingUndo, setPendingUndo] = useState<{ id: string; expiresAt: number } | null>(null);

  const live = useMemo(
    () => events.filter((e) => e.deletedAt === undefined).sort((a, b) => b.startedAt - a.startedAt),
    [events]
  );

  const groups = useMemo(() => {
    const map = new Map<string, LogEvent[]>();
    for (const e of live) {
      const key = dayKey(e.startedAt);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(e);
    }
    return Array.from(map.entries());
  }, [live]);

  async function handleDelete(id: string) {
    await deleteEvent(id);
    setPendingUndo({ id, expiresAt: Date.now() + UNDO_WINDOW_MS });
  }

  const showToast = pendingUndo && pendingUndo.expiresAt > now;

  return (
    <div className="scroll-area">
      {live.length === 0 && <div className="empty-state">Nothing logged yet. Use the buttons on Now to get started.</div>}

      {groups.map(([key, dayEvents]) => (
        <div key={key}>
          <div className="timeline-day-header">{formatDayHeader(dayEvents[0].startedAt, now)}</div>
          {dayEvents.map((e) => (
            <div className="timeline-row" key={e.id} onClick={() => setEditing(e)}>
              <div className="info">
                <span className="icon">{KIND_ICON[e.kind]}</span>
                <div>
                  <div className="desc">{describe(e)}</div>
                  <div className="time">{formatTimeOfDay(e.startedAt)}</div>
                </div>
              </div>
              <button
                className="delete-btn"
                onClick={(evt) => {
                  evt.stopPropagation();
                  handleDelete(e.id);
                }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      ))}

      {editing && <EditEventSheet event={editing} onClose={() => setEditing(null)} />}

      {showToast && (
        <div className="undo-toast">
          <span>Deleted</span>
          <button
            onClick={() => {
              undoDelete(pendingUndo!.id);
              setPendingUndo(null);
            }}
          >
            Undo
          </button>
        </div>
      )}
    </div>
  );
}
