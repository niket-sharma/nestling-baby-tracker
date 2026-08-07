import { useState } from "react";
import { useNestling } from "../hooks/store";

type FeedingMethod = "breast" | "bottle" | "mixed";

export function Onboarding() {
  const { createBaby } = useNestling();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [feedingMethod, setFeedingMethod] = useState<FeedingMethod>("breast");
  const [saving, setSaving] = useState(false);

  const steps = ["welcome", "name-birthday", "feeding", "done"] as const;
  const current = steps[step];

  async function finish() {
    setSaving(true);
    await createBaby({ name: name.trim() || "Baby", birthDate, feedingMethod });
    setSaving(false);
  }

  return (
    <div className="onboarding-screen">
      <div className="progress-dots">
        {steps.map((_, i) => (
          <span key={i} className={i === step ? "active" : ""} />
        ))}
      </div>

      {current === "welcome" && (
        <>
          <h1>Nestling</h1>
          <p className="sub">
            The fastest, quietest newborn tracker. Everything stays on your phone — no accounts, no ads, no cloud
            required.
          </p>
          <button className="primary-button" onClick={() => setStep(1)}>
            Get started
          </button>
        </>
      )}

      {current === "name-birthday" && (
        <>
          <h1>About your baby</h1>
          <div>
            <div className="field-label">Name</div>
            <input className="text-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Baby's name" />
          </div>
          <div>
            <div className="field-label">Birthday</div>
            <input
              className="text-input"
              type="date"
              value={birthDate}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setBirthDate(e.target.value)}
            />
          </div>
          <button className="primary-button" disabled={!birthDate} onClick={() => setStep(2)}>
            Continue
          </button>
        </>
      )}

      {current === "feeding" && (
        <>
          <h1>Feeding method</h1>
          <p className="sub">This sets sensible defaults — you can log anything regardless.</p>
          <div className="chip-row">
            {(
              [
                ["breast", "Breastfeeding"],
                ["bottle", "Bottle"],
                ["mixed", "Mixed"],
              ] as [FeedingMethod, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                className={`chip ${feedingMethod === value ? "selected" : ""}`}
                onClick={() => setFeedingMethod(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <button className="primary-button" onClick={() => setStep(3)}>
            Continue
          </button>
        </>
      )}

      {current === "done" && (
        <>
          <h1>You're set</h1>
          <p className="sub">
            Log feeds, diapers, and sleep in two taps. We'll ask about notifications after your first feed — not now.
          </p>
          <button className="primary-button" disabled={saving} onClick={finish}>
            {saving ? "Setting up…" : "Start using Nestling"}
          </button>
        </>
      )}
    </div>
  );
}
