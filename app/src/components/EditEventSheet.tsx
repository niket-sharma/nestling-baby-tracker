import { useState } from "react";
import type { DiaperKind, FeedContents, LogEvent, Side, SleepLocation } from "../domain/types";
import { useNestling } from "../hooks/store";
import { formatTimeOfDay } from "../domain/format";

export function EditEventSheet({ event, onClose }: { event: LogEvent; onClose: () => void }) {
  const { updateEvent, deleteEvent } = useNestling();
  const [note, setNote] = useState(event.note ?? "");
  const [side, setSide] = useState<Side | undefined>(event.side);
  const [diaperKind, setDiaperKind] = useState<DiaperKind | undefined>(event.diaperKind);
  const [contents, setContents] = useState<FeedContents | undefined>(event.feedContents);
  const [location, setLocation] = useState<SleepLocation | undefined>(event.sleepLocation);
  const [volume, setVolume] = useState<number | undefined>(event.volumeMl);

  async function save() {
    await updateEvent(event.id, {
      note: note || undefined,
      side,
      diaperKind,
      feedContents: contents,
      sleepLocation: location,
      volumeMl: volume,
    });
    onClose();
  }

  async function remove() {
    await deleteEvent(event.id);
    onClose();
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h2>Edit {event.kind}</h2>
        <div className="field-label">
          {formatTimeOfDay(event.startedAt)}
          {event.endedAt ? ` – ${formatTimeOfDay(event.endedAt)}` : ""}
        </div>

        {event.kind === "breastfeed" && (
          <div>
            <div className="field-label">Side</div>
            <div className="chip-row">
              {(["left", "right", "both"] as Side[]).map((s) => (
                <button key={s} className={`chip ${side === s ? "selected" : ""}`} onClick={() => setSide(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {event.kind === "diaper" && (
          <div>
            <div className="field-label">Type</div>
            <div className="chip-row">
              {(["wet", "dirty", "both"] as DiaperKind[]).map((d) => (
                <button key={d} className={`chip ${diaperKind === d ? "selected" : ""}`} onClick={() => setDiaperKind(d)}>
                  {d}
                </button>
              ))}
            </div>
          </div>
        )}

        {event.kind === "bottle" && (
          <>
            <div>
              <div className="field-label">Volume (ml)</div>
              <div className="chip-row" style={{ alignItems: "center" }}>
                <button className="chip" onClick={() => setVolume(Math.max(0, (volume ?? 0) - 10))}>
                  −10
                </button>
                <span style={{ fontSize: 18, fontWeight: 700, minWidth: 48, textAlign: "center" }}>{volume ?? 0}</span>
                <button className="chip" onClick={() => setVolume((volume ?? 0) + 10)}>
                  +10
                </button>
              </div>
            </div>
            <div>
              <div className="field-label">Contents</div>
              <div className="chip-row">
                {(["breastMilk", "formula", "mixed", "donor"] as FeedContents[]).map((c) => (
                  <button key={c} className={`chip ${contents === c ? "selected" : ""}`} onClick={() => setContents(c)}>
                    {c}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {event.kind === "sleep" && (
          <div>
            <div className="field-label">Location</div>
            <div className="chip-row">
              {(["crib", "bassinet", "contact", "stroller", "car"] as SleepLocation[]).map((l) => (
                <button key={l} className={`chip ${location === l ? "selected" : ""}`} onClick={() => setLocation(l)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="field-label">Note</div>
          <input className="text-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note" />
        </div>

        <button className="primary-button" onClick={save}>
          Save
        </button>
        <button className="secondary-button" style={{ color: "var(--danger)" }} onClick={remove}>
          Delete
        </button>
        <button className="secondary-button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
