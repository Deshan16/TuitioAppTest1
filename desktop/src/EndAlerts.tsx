import { useEffect, useRef, useState } from "react";
import {
  isPermissionGranted, requestPermission, sendNotification,
} from "@tauri-apps/plugin-notification";
import { api } from "./api";
import { clock } from "./sessions";
import type { SessionInfo } from "./sessions";
import { today } from "./StudentDetail";
import "./alerts.css";

const LEAD_MIN = 5; // warn this many minutes before a class ends

type Alert = { key: string; courseId: number; title: string; message: string };

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.3].forEach((at) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.value = 0.15;
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + at);
      osc.stop(ctx.currentTime + at + 0.2);
    });
  } catch {
    // sound is optional
  }
}

async function notify(a: Alert) {
  try {
    let ok = await isPermissionGranted();
    if (!ok) ok = (await requestPermission()) === "granted";
    if (ok) sendNotification({ title: a.title, body: a.message });
  } catch {
    // the on-screen alert still shows
  }
}

// Watches today's classes. An extended class gets a fresh alert at its new end time.
export default function EndAlerts() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const seen = useRef(new Set<string>());

  useEffect(() => {
    let stopped = false;
    async function check() {
      let list: SessionInfo[];
      try {
        list = await api<SessionInfo[]>(`/sessions?date=${today()}`);
      } catch {
        return;
      }
      if (stopped) return;
      const fresh: Alert[] = [];
      for (const s of list) {
        if (s.status !== "ongoing" || !s.expected_end) continue;
        const left = s.expected_end * 1000 - Date.now();
        if (left > LEAD_MIN * 60000) continue;
        const over = left <= 0;
        const key = `${s.course_id}-${s.expected_end}-${over ? "over" : "soon"}`;
        if (seen.current.has(key)) continue;
        seen.current.add(key);
        const end = clock(new Date(s.expected_end * 1000));
        fresh.push({
          key, courseId: s.course_id,
          title: over ? "Class time is up" : "Class ending soon",
          message: over
            ? `${s.subject} · ${s.grade} (${s.room}) has reached its end time of ${end}.`
            : `${s.subject} · ${s.grade} (${s.room}) ends in ${Math.max(1, Math.round(left / 60000))} min, at ${end}.`,
        });
      }
      const running = new Set(list.filter((s) => s.status === "ongoing").map((s) => s.course_id));
      const replaced = new Set(fresh.map((f) => f.courseId));
      setAlerts((old) => [
        ...old.filter((o) => running.has(o.courseId) && !replaced.has(o.courseId)),
        ...fresh,
      ]);
      if (fresh.length) {
        beep();
        fresh.forEach(notify);
      }
    }
    check();
    const t = setInterval(check, 20000);
    return () => { stopped = true; clearInterval(t); };
  }, []);

  async function act(a: Alert, body: object) {
    try {
      await api(`/courses/${a.courseId}/sessions/${today()}`, body);
      setAlerts((old) => old.filter((o) => o.key !== a.key));
    } catch {
      // leave the alert so staff can try again or use the session window
    }
  }

  if (alerts.length === 0) return null;
  return (
    <div className="end-alerts" role="alert">
      {alerts.map((a) => (
        <div className="end-alert" key={a.key}>
          <strong>{a.title}</strong>
          <p>{a.message}</p>
          <div className="row">
            <button onClick={() => act(a, { action: "extend", minutes: 15 })}>+15 min</button>
            <button onClick={() => act(a, { action: "extend", minutes: 30 })}>+30 min</button>
            <button onClick={() => act(a, { action: "end" })}>End class</button>
            <button type="button" onClick={() => setAlerts((o) => o.filter((x) => x.key !== a.key))}>
              Dismiss
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
