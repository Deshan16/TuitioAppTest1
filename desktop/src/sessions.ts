import { WebviewWindow } from "@tauri-apps/api/webviewWindow";

export type SessionInfo = {
  course_id: number; subject: string; grade: string; teacher: string; room: string;
  start_time: string; end_time: string; status: string; actual_start: string;
  actual_end: string; note: string; present: number; enrolled: number;
  expected_end: number; // unix seconds: actual start + duration + extra minutes (0 if not started)
  extra_minutes: number;
  moved?: boolean; // the teacher changed this date's start time
};

const MISSED_AFTER_MIN = 30; // not started this long after its time counts as missed

function rank(s: SessionInfo, now?: Date) {
  if (s.status === "ongoing") return 0;
  if (s.status === "scheduled") {
    if (!now) return 1;
    const [h, m] = s.start_time.split(":").map(Number);
    return now.getHours() * 60 + now.getMinutes() - (h * 60 + m) > MISSED_AFTER_MIN ? 2 : 1;
  }
  return s.status === "completed" ? 3 : 4;
}

// In progress first, then the classes about to start (soonest first), then classes that were
// never started, then finished and cancelled ones. Pass `now` only when listing today.
export const sortSessions = (list: SessionInfo[], now?: Date) =>
  [...list].sort((a, b) => rank(a, now) - rank(b, now) || a.start_time.localeCompare(b.start_time));

export const clock = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const span = (n: number) => (n >= 60 ? `${Math.floor(n / 60)} h ${n % 60} min` : `${n} min`);

export function timing(s: SessionInfo, now: Date): string {
  if (s.status === "ongoing") {
    if (!s.expected_end) return `In progress since ${s.actual_start}`;
    const left = Math.round((s.expected_end * 1000 - now.getTime()) / 60000);
    const end = clock(new Date(s.expected_end * 1000));
    return left > 0 ? `In progress · ends in ${span(left)} (${end})` : `Time is up (was due ${end})`;
  }
  if (s.status === "completed") return `Finished at ${s.actual_end}`;
  if (s.status === "cancelled") return "Cancelled";
  const [h, m] = s.start_time.split(":").map(Number);
  const diff = h * 60 + m - (now.getHours() * 60 + now.getMinutes());
  if (diff > 0) return `Starts in ${span(diff)}`;
  return diff === 0 ? "Starting now" : `${span(-diff)} past start time`;
}

// Each class gets its own window; opening it again just brings it forward.
export async function openSession(courseId: number, date: string, title: string) {
  const label = `session-${courseId}-${date}`;
  const existing = await WebviewWindow.getByLabel(label);
  if (existing) {
    await existing.setFocus();
    return;
  }
  new WebviewWindow(label, {
    url: `index.html?session=${courseId}&date=${date}`,
    title, width: 540, height: 840, center: true,
  });
}
