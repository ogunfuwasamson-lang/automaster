// the operator console's map (founder's redesign, 7 dec 2026): six sections instead of twelve tabs, each with the views
// inside it, plus the words the home page leads with. pure, so it's tested (tests/admin-sections.test.ts).

export const SECTIONS = [
  { key: "home", label: "Home", views: [["overview", "Home"]] },
  { key: "people", label: "People", views: [["users", "Everyone"], ["growth", "Growth"], ["visitors", "Visitors"], ["creators", "Creators"]] },
  // Stopped first: the section's badge counts stopped applications, and its tab is where each one restarts (lib/restart)
  { key: "applications", label: "Applications", views: [["stopped", "Stopped"], ["submissions", "Where people stop"], ["portals", "Portal runs"]] },
  { key: "money", label: "Money", views: [["credit", "Revenue and credits"]] },
  {
    key: "funding",
    label: "Funding catalog",
    views: [["funding", "Overview"], ["funding-review", "Review queue"], ["funding-sources", "Sources"], ["funding-rechecks", "Rechecks"], ["funding-matches", "Matches"]],
  },
  {
    key: "system",
    label: "Agents and system",
    views: [["system", "Health and queue"], ["scores", "Agent scores"], ["failures", "Failures"], ["costs", "AI costs"], ["switches", "Switches"], ["learning", "Learning"], ["email", "Email and WhatsApp"]],
  },
] as const;

export type SectionKey = (typeof SECTIONS)[number]["key"];
export type ViewKey = (typeof SECTIONS)[number]["views"][number][0] | "user" | "search";

const VIEWS = new Set<string>(SECTIONS.flatMap((s) => s.views.map(([v]) => v)));

// the view a url asks for: a known one, a person's page (it needs an id), a search (it needs words), else home
export function viewOf(want: string | undefined, id?: string, q?: string): ViewKey {
  if (want === "user") return id ? "user" : "users";
  if (want === "search") return q?.trim() ? "search" : "overview";
  return want && VIEWS.has(want) ? (want as ViewKey) : "overview";
}

// the section a view lives in (a person's page is under People; a search under none)
export function sectionOf(view: ViewKey): SectionKey | null {
  if (view === "user") return "people";
  if (view === "search") return null;
  return SECTIONS.find((s) => s.views.some(([v]) => v === view))?.key ?? "home";
}

// views whose numbers follow the period picker; the others show what's true now
export const RANGED = new Set<ViewKey>(["overview", "users", "user", "growth", "visitors", "creators", "submissions", "portals", "credit", "costs", "failures"]);

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const count = (n: number) => (n <= 10 ? WORDS[n] : String(n));

// the home page's first line: how many things are broken and how many wait on the operator
export function headline(broken: number, waiting: number): string {
  const b = broken === 0 ? "Nothing is broken." : `${count(broken)} ${broken === 1 ? "thing is" : "things are"} broken.`;
  if (waiting === 0) return broken === 0 ? "Nothing is broken and nothing is waiting on you." : `${b} Nothing else is waiting on you.`;
  if (broken === 0) return `${b} ${count(waiting)} ${waiting === 1 ? "thing is" : "things are"} waiting on you.`;
  return `${b} ${count(waiting)} ${waiting === 1 ? "is" : "are"} waiting on you.`;
}

// the funding catalog's quarterly re-collection (.github/workflows/refresh-funding.yml: 02:41 UTC on the 3rd of
// January, April, July and October): the next run after `now`
export function nextRefresh(now = new Date()): Date {
  for (let y = now.getUTCFullYear(); ; y++) {
    for (const m of [0, 3, 6, 9]) {
      const at = new Date(Date.UTC(y, m, 3, 2, 41));
      if (at > now) return at;
    }
  }
}

// what a staff fix may change on a catalog record, and the values each takes (the review route and the loader)
export const FIXABLE = ["deadline", "amount_min", "amount_max", "currency", "status", "intl_eligible"] as const;
export type Fixable = (typeof FIXABLE)[number];
const STATUSES = ["open", "upcoming", "rolling", "closed", "unknown", "discontinued"];

export function cleanFix(raw: Record<string, unknown>): Partial<Record<Fixable, string | number | boolean | null>> {
  const out: Partial<Record<Fixable, string | number | boolean | null>> = {};
  for (const k of FIXABLE) {
    if (!(k in raw)) continue;
    const v = raw[k];
    if (v === null || v === "") {
      if (k !== "status") out[k] = null;
      continue;
    }
    if (k === "deadline" && typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))) out[k] = v;
    if ((k === "amount_min" || k === "amount_max") && Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) < 10_000_000) out[k] = Math.round(Number(v) * 100) / 100;
    if (k === "currency" && typeof v === "string" && /^[A-Za-z]{3}$/.test(v)) out[k] = v.toUpperCase();
    if (k === "status" && typeof v === "string" && STATUSES.includes(v)) out[k] = v;
    if (k === "intl_eligible" && typeof v === "boolean") out[k] = v;
  }
  return out;
}

// why a catalog record waits for a person, in words: the collector's own note, else its source's rule
export function reviewReason(source: string | null | undefined, details: Record<string, unknown> | null | undefined, agentNote?: string | null): string {
  if (agentNote) return `The recheck: ${agentNote}`;
  const d = details ?? {};
  if (typeof d.review_note === "string" && d.review_note) return d.review_note;
  if (source === "campusfrance" && typeof d.listing_ends === "string") return `Its closing date (${d.listing_ends}) is over a year old`;
  if (source === "prodigy") return "Its page shows no interest rate or course list";
  return "The collector couldn't confirm every fact on its page";
}
