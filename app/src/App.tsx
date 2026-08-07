import { useState } from "react";
import { NestlingProvider, useNestling } from "./hooks/store";
import { Onboarding } from "./screens/Onboarding";
import { NowScreen } from "./screens/NowScreen";
import { TimelineScreen } from "./screens/TimelineScreen";

type Tab = "now" | "timeline";

function Shell() {
  const { loading, baby } = useNestling();
  const [tab, setTab] = useState<Tab>("now");

  if (loading) return null;
  if (!baby) return <Onboarding />;

  return (
    <div className="app-shell">
      {tab === "now" ? <NowScreen /> : <TimelineScreen />}
      <nav className="tab-bar">
        <button className={`tab-item ${tab === "now" ? "active" : ""}`} onClick={() => setTab("now")}>
          <span>🏠</span>
          <span>Now</span>
        </button>
        <button className={`tab-item ${tab === "timeline" ? "active" : ""}`} onClick={() => setTab("timeline")}>
          <span>📋</span>
          <span>Timeline</span>
        </button>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <NestlingProvider>
      <Shell />
    </NestlingProvider>
  );
}
