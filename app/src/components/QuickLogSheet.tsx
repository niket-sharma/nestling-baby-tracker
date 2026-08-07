import { useState } from "react";
import type { DiaperKind, EventKind, FeedContents, LogEvent, Side, SleepLocation, StoolColor } from "../domain/types";
import { useNestling } from "../hooks/store";

const TIMER_KINDS: EventKind[] = ["breastfeed", "sleep", "pump"];

const BACKDATE_CHIPS = [
  { label: "Now", ms: 0 },
  { label: "−15m", ms: 15 * 60 * 1000 },
  { label: "−30m", ms: 30 * 60 * 1000 },
  { label: "−1h", ms: 60 * 60 * 1000 },
];

const KIND_TITLES: Record<EventKind, string> = {
  breastfeed: "Breastfeed",
  bottle: "Bottle",
  diaper: "Diaper",
  sleep: "Sleep",
  pump: "Pump",
};

function lastVolume(kind: EventKind): number {
  const raw = localStorage.getItem(`nestling.lastVolume.${kind}`);
  return raw ? Number(raw) : 90;
}

function oppositeSide(events: LogEvent[], babyId: string): Side {
  const lastFeed = events
    .filter((e) => e.babyId === babyId && e.kind === "breastfeed" && e.side && e.side !== "both")
    .sort((a, b) => b.startedAt - a.startedAt)[0];
  if (lastFeed?.side === "left") return "right";
  if (lastFeed?.side === "right") return "left";
  return "left";
}

export function QuickLogSheet({ kind, onClose }: { kind: EventKind; onClose: () => void }) {
  const { baby, events, startTimer, logInstant } = useNestling();
  const [side, setSide] = useState<Side>(baby ? oppositeSide(events, baby.id) : "left");
  const [diaperKind, setDiaperKind] = useState<DiaperKind>("wet");
  const [stoolColor, setStoolColor] = useState<StoolColor | undefined>(undefined);
  const [contents, setContents] = useState<FeedContents>("breastMilk");
  const [location, setLocation] = useState<SleepLocation>("bassinet");
  const [volume, setVolume] = useState<number>(() => lastVolume(kind));
  const [busy, setBusy] = useState(false);

  const isTimerKind = TIMER_KINDS.includes(kind);

  async function handleChip(ms: number) {
    if (!baby || busy) return;
    setBusy(true);
    const now = Date.now();
    const extra: Partial<LogEvent> = {};
    if (kind === "breastfeed") extra.side = side;
    if (kind === "pump") {
      extra.side = side;
      extra.volumeMl = volume;
      localStorage.setItem(`nestling.lastVolume.${kind}`, String(volume));
    }
    if (kind === "bottle") {
      extra.volumeMl = volume;
      extra.feedContents = contents;
      localStorage.setItem(`nestling.lastVolume.${kind}`, String(volume));
    }
    if (kind === "diaper") {
      extra.diaperKind = diaperKind;
      if (stoolColor) extra.stoolColor = stoolColor;
    }
    if (kind === "sleep") extra.sleepLocation = location;

    try {
      if (isTimerKind && ms === 0) {
        await startTimer(kind, extra);
      } else if (isTimerKind) {
        await logInstant(kind, now - ms, { ...extra, endedAt: now });
      } else {
        await logInstant(kind, now - ms, { ...extra, endedAt: now - ms });
      }
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h2>{KIND_TITLES[kind]}</h2>

        {kind === "breastfeed" && (
          <div>
            <div className="field-label">Side</div>
            <div className="chip-row">
              {(["left", "right", "both"] as Side[]).map((s) => (
                <button key={s} className={`chip ${side === s ? "selected" : ""}`} onClick={() => setSide(s)}>
                  {s === "left" ? "Left" : s === "right" ? "Right" : "Both"}
                </button>
              ))}
            </div>
          </div>
        )}

        {kind === "pump" && (
          <>
            <div>
              <div className="field-label">Side</div>
              <div className="chip-row">
                {(["left", "right", "both"] as Side[]).map((s) => (
                  <button key={s} className={`chip ${side === s ? "selected" : ""}`} onClick={() => setSide(s)}>
                    {s === "left" ? "Left" : s === "right" ? "Right" : "Both"}
                  </button>
                ))}
              </div>
            </div>
            <VolumeStepper volume={volume} setVolume={setVolume} />
          </>
        )}

        {kind === "bottle" && (
          <>
            <VolumeStepper volume={volume} setVolume={setVolume} />
            <div>
              <div className="field-label">Contents</div>
              <div className="chip-row">
                {(
                  [
                    ["breastMilk", "Breast milk"],
                    ["formula", "Formula"],
                    ["mixed", "Mixed"],
                    ["donor", "Donor"],
                  ] as [FeedContents, string][]
                ).map(([value, label]) => (
                  <button key={value} className={`chip ${contents === value ? "selected" : ""}`} onClick={() => setContents(value)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {kind === "diaper" && (
          <>
            <div>
              <div className="field-label">Type</div>
              <div className="chip-row">
                {(["wet", "dirty", "both"] as DiaperKind[]).map((d) => (
                  <button key={d} className={`chip ${diaperKind === d ? "selected" : ""}`} onClick={() => setDiaperKind(d)}>
                    {d === "wet" ? "Wet" : d === "dirty" ? "Dirty" : "Both"}
                  </button>
                ))}
              </div>
            </div>
            {diaperKind !== "wet" && (
              <div>
                <div className="field-label">Stool colour (optional)</div>
                <div className="chip-row">
                  {(["yellow", "brown", "green", "black", "darkGreen", "red", "white"] as StoolColor[]).map((c) => (
                    <button
                      key={c}
                      className={`chip ${stoolColor === c ? "selected" : ""}`}
                      onClick={() => setStoolColor(stoolColor === c ? undefined : c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {kind === "sleep" && (
          <div>
            <div className="field-label">Location</div>
            <div className="chip-row">
              {(
                [
                  ["crib", "Crib"],
                  ["bassinet", "Bassinet"],
                  ["contact", "Contact"],
                  ["stroller", "Stroller"],
                  ["car", "Car"],
                ] as [SleepLocation, string][]
              ).map(([value, label]) => (
                <button key={value} className={`chip ${location === value ? "selected" : ""}`} onClick={() => setLocation(value)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="field-label">{isTimerKind ? "When did it start?" : "When?"}</div>
          <div className="chip-row">
            {BACKDATE_CHIPS.map((c) => (
              <button key={c.label} className="chip" disabled={busy} onClick={() => handleChip(c.ms)}>
                {isTimerKind && c.ms === 0 ? "Start now" : c.label}
              </button>
            ))}
          </div>
        </div>

        <button className="secondary-button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function VolumeStepper({ volume, setVolume }: { volume: number; setVolume: (v: number) => void }) {
  return (
    <div>
      <div className="field-label">Volume (ml)</div>
      <div className="chip-row" style={{ alignItems: "center" }}>
        <button className="chip" onClick={() => setVolume(Math.max(0, volume - 10))}>
          −10
        </button>
        <span style={{ fontSize: 20, fontWeight: 700, minWidth: 56, textAlign: "center" }}>{volume}</span>
        <button className="chip" onClick={() => setVolume(volume + 10)}>
          +10
        </button>
      </div>
    </div>
  );
}
