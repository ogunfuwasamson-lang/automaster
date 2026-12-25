// the decision watch: when each school's decision is due, and when to ask the applicant whether they've heard. the
// inbox watcher catches most decisions from the school's own email; this covers the rest (no Gmail connected, a
// decision posted only in the school's portal, an email the watcher missed). pure, so it's tested.

export type WatchApp = {
  id: string;
  school: string;
  status: string;
  level: "undergraduate" | "masters" | "phd";
  submittedAt: string | null; // ISO
  deadline: string | null; // YYYY-MM-DD
  lastAskedAt: string | null; // the last time we asked about this application
  notYetAt: string | null; // the last time they said "not yet"
};

export const WATCHED = ["submitted", "under_review", "interview", "waitlisted"];

// how long after the later of submission and deadline decisions usually come, in weeks, by level
const WINDOW: Record<WatchApp["level"], [number, number]> = { undergraduate: [8, 14], masters: [6, 12], phd: [8, 14] };
const ASK_GAP_DAYS = 21; // never ask about the same application more often
const NOT_YET_DAYS = 14; // after a "not yet", wait at least this long

const DAY = 86_400_000;
const d = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

// the window decisions usually arrive in, or null when there's nothing to go on yet
export function decisionWindow(a: Pick<WatchApp, "status" | "level" | "submittedAt" | "deadline">): { from: string; to: string } | null {
  if (!WATCHED.includes(a.status)) return null;
  const sub = a.submittedAt ? d(a.submittedAt) : null;
  const dl = a.deadline ? d(a.deadline) : null;
  // rolling and early submissions: the clock starts at the deadline when it's later (round-based programmes decide
  // after it closes), else at submission
  const base = sub != null && dl != null ? Math.max(sub, dl) : (sub ?? dl);
  if (base == null) return null;
  const [lo, hi] = WINDOW[a.level] ?? WINDOW.masters;
  // an interview means a decision is close: a few weeks from now, whatever the window said
  if (a.status === "interview") return { from: iso(base + 3 * 7 * DAY), to: iso(base + (hi + 2) * 7 * DAY) };
  return { from: iso(base + lo * 7 * DAY), to: iso(base + hi * 7 * DAY) };
}

// should we ask them now whether they've heard? once the window opens, at most every three weeks, and not within
// two weeks of a "not yet". waitlists are asked about on the same rhythm until they're decided
export function askDue(a: WatchApp, today: string): boolean {
  const w = decisionWindow(a);
  if (!w || today < w.from) return false;
  const now = d(today);
  if (a.lastAskedAt && now - d(a.lastAskedAt) < ASK_GAP_DAYS * DAY) return false;
  if (a.notYetAt && now - d(a.notYetAt) < NOT_YET_DAYS * DAY) return false;
  return true;
}

// the line shown with the question: when decisions usually come, and whether that's passed
export function windowLine(a: Pick<WatchApp, "status" | "level" | "submittedAt" | "deadline">, today: string): string {
  const w = decisionWindow(a);
  if (!w) return "";
  const fmt = (s: string) => new Date(`${s}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  if (today > w.to) return `Decisions usually arrive by ${fmt(w.to)}, so it may be out.`;
  return `Decisions usually arrive between ${fmt(w.from)} and ${fmt(w.to)}.`;
}

// what they said, from a tap or a typed word
export type Heard = "admitted" | "waitlisted" | "rejected" | "interview" | "not_yet";
export const HEARD_OPTIONS: { id: Heard; label: string }[] = [
  { id: "admitted", label: "Admitted" },
  { id: "waitlisted", label: "Waitlisted" },
  { id: "rejected", label: "Not admitted" },
  { id: "not_yet", label: "Not yet" },
];
export function heardFrom(text: string): Heard | null {
  const t = text.toLowerCase().trim();
  if (/^(not yet|no news|nothing yet|still waiting|waiting)\b/.test(t)) return "not_yet";
  if (/\b(not admitted|rejected|declined me|turned (me )?down|refused|unsuccessful)\b/.test(t)) return "rejected";
  if (/\bwait ?list(ed)?\b/.test(t)) return "waitlisted";
  if (/\binterview\b/.test(t)) return "interview";
  if (/\b(admitted|accepted me|got in|offer(ed)?|admission)\b/.test(t)) return "admitted";
  return null;
}
