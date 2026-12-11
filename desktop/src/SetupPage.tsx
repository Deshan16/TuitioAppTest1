import { useState } from "react";
import Setup from "./Setup";
import Staff from "./Staff";

const TABS = ["Basics", "Classes", "Fees", "Staff"] as const;

export default function SetupPage({ onExpired }: { onExpired: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Basics");
  return (
    <>
      <main className="tabs">
        {TABS.map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>{t}</button>
        ))}
      </main>
      {tab === "Staff" ? <Staff onExpired={onExpired} /> : <Setup tab={tab} onExpired={onExpired} />}
    </>
  );
}
