// one score for each agent: of the work it did in a week, how much came out as it should. every score says in words what
// counts as good, so a low one points at something to fix, and it's read beside the week before. counted from the log,
// with no model. pure
export interface JobRow { agent: string; task: string; status: string; created_at: string; finished_at: string | null; result: Record<string, unknown> | null }
export interface EventRow { action: string; created_at: string; application_id: string | null; context: Record<string, unknown> | null }
export interface MailRow { purpose: string | null; status: string; created_at: string }
export interface RunRow { agent: string; cost_usd: number | null; started_at: string }
export interface Facts { jobs: JobRow[]; events: EventRow[]; mails: MailRow[]; runs: RunRow[] }

export interface Tally { good: number; all: number }
export interface Measure {
  key: string;
  name: string; // the agent, by what it does
  good: string; // what the score counts
  target?: number;
  agents: string[]; // whose model calls its cost adds up
  count: (f: Facts, inside: (at: string | null) => boolean) => Tally;
}

const str = (o: Record<string, unknown> | null, k: string) => (typeof o?.[k] === "string" ? (o[k] as string) : null);
const events = (good: string[], other: string[]) => (f: Facts, inside: (at: string | null) => boolean): Tally => {
  const all = f.events.filter((e) => inside(e.created_at) && (good.includes(e.action) || other.includes(e.action)));
  return { good: all.filter((e) => good.includes(e.action)).length, all: all.length };
};
const jobs = (which: (j: JobRow) => boolean, good: (j: JobRow) => boolean) => (f: Facts, inside: (at: string | null) => boolean): Tally => {
  const all = f.jobs.filter((j) => inside(j.finished_at) && which(j));
  return { good: all.filter(good).length, all: all.length };
};

// a run on a form that ended in one of these got the applicant no nearer
const STUCK = ["needs_you", "wait", "finding_portal_again", "moved_to_chrome", "gave_up", "failed"];
const ONWARD = ["continue", "submitted", "waiting_for_payment", "done"];
const AFTER = ["planner", "travel", "city", "sponsor", "admission"];
const MINUTE = 60_000;

export const MEASURES: Measure[] = [
  { key: "papers", name: "Reads papers", good: "Papers it could read", agents: ["intake"], count: events(["document.extracted"], ["document.unreadable"]) },
  { key: "checks", name: "Checks programmes", good: "Checks that end in a clear yes or no, not “worth a check”", target: 75, agents: ["recon"], count: events(["program.shortlisted", "program.dropped"], ["program.researching"]) },
  {
    key: "awards",
    name: "Finds scholarships",
    good: "Searches that found something the student could well win",
    agents: ["funding"],
    count: (f, inside) => {
      const all = f.events.filter((e) => e.action === "scholarships.found" && inside(e.created_at));
      return { good: all.filter((e) => Number(e.context?.strong ?? 0) > 0).length, all: all.length };
    },
  },
  {
    key: "plans",
    name: "Plans applications",
    good: "Plans made from the question the school asks this year",
    agents: ["strategist"],
    count: (f, inside) => {
      const all = f.events.filter((e) => e.action === "application.planned" && inside(e.created_at) && str(e.context, "prompts"));
      return { good: all.filter((e) => str(e.context, "prompts") === "yes").length, all: all.length };
    },
  },
  { key: "essays", name: "Writes essays", good: "Drafts its checker passed without sending them back", agents: ["writer", "redteam"], count: events(["artifact.ready_for_user"], ["artifact.sent_back"]) },
  { key: "liked", name: "Essays, as students see them", good: "Essays approved without the student changing them", agents: [], count: events(["artifact.approved"], ["artifact.edited"]) },
  {
    key: "letters",
    name: "Writes emails",
    good: "Emails it wrote that the student sent",
    agents: ["closer"],
    count: (f, inside) => {
      const all = f.mails.filter((m) => m.purpose && m.status !== "cancelled" && inside(m.created_at));
      return { good: all.filter((m) => ["sent", "scheduled"].includes(m.status)).length, all: all.length };
    },
  },
  { key: "doors", name: "Finds application forms", good: "Searches that found the school's own form", agents: [], count: jobs((j) => j.agent === "runner" && ["find_form", "find_portal"].includes(j.task) && j.status === "done" && !j.result?.skipped, (j) => !!j.result?.url) },
  { key: "forms", name: "Fills in forms", good: "Tries that got further with a form, or finished it", agents: ["runner"], count: jobs((j) => j.agent === "runner" && j.task === "run" && [...STUCK, ...ONWARD].includes(str(j.result, "outcome") ?? ""), (j) => ONWARD.includes(str(j.result, "outcome") ?? "")) },
  {
    key: "inbox",
    name: "Reads schools' emails",
    good: "Emails it tied to one of the student's applications",
    agents: ["inbox"],
    count: (f, inside) => {
      const all = f.events.filter((e) => e.action.startsWith("inbox.") && e.action !== "inbox.info_or_marketing" && inside(e.created_at));
      return { good: all.filter((e) => e.application_id).length, all: all.length };
    },
  },
  { key: "pages", name: "Reads schools' pages", good: "Pages the school's site let it read", agents: ["library"], count: jobs((j) => j.agent === "library" && j.task === "read_page" && j.status === "done" && !j.result?.skipped, (j) => str(j.result, "status") === "read") },
  {
    key: "chat",
    name: "Answers on WhatsApp",
    good: "Messages answered within two minutes",
    agents: ["interviewer"],
    count: jobs((j) => j.agent === "whatsapp" && j.task === "reply" && j.status === "done" && str(j.result, "result") !== "not on", (j) => str(j.result, "result") === "replied" && Date.parse(j.finished_at!) - Date.parse(j.created_at) <= 2 * MINUTE),
  },
  { key: "after", name: "After admission", good: "Visa, money, travel and city work that finished", agents: AFTER, count: jobs((j) => AFTER.includes(j.agent) && ["done", "failed"].includes(j.status), (j) => j.status === "done") },
];

// what the page has to read: the entries any of the measures counts
export const COUNTED = ["document.extracted", "document.unreadable", "program.shortlisted", "program.dropped", "program.researching", "scholarships.found", "application.planned", "artifact.ready_for_user", "artifact.sent_back", "artifact.approved", "artifact.edited"];

export const ENOUGH = 5; // fewer than this is a handful of cases, not a score
export const percent = (t: Tally): number | null => (t.all >= ENOUGH ? Math.round((t.good / t.all) * 100) : null);

export interface Score {
  measure: Measure;
  week: Tally & { pct: number | null; usd: number };
  before: Tally & { pct: number | null; usd: number };
  base: Tally & { pct: number | null }; // everything read, for a week with nothing in it
  change: number | null; // in points, this week against the one before
}
const DAY = 86_400_000;
export function scores(f: Facts, now = new Date()): Score[] {
  const end = now.getTime();
  const between = (from: number, to: number) => (at: string | null) => !!at && Date.parse(at) >= from && Date.parse(at) < to;
  const week = between(end - 7 * DAY, end + DAY), before = between(end - 14 * DAY, end - 7 * DAY);
  const usd = (m: Measure, inside: (at: string | null) => boolean) => f.runs.reduce((s, r) => s + (m.agents.includes(r.agent) && inside(r.started_at) ? Number(r.cost_usd) || 0 : 0), 0);
  return MEASURES.map((measure) => {
    const [a, b, c] = [week, before, () => true].map((w) => measure.count(f, w as typeof week));
    const pa = percent(a), pb = percent(b);
    return { measure, week: { ...a, pct: pa, usd: usd(measure, week) }, before: { ...b, pct: pb, usd: usd(measure, before) }, base: { ...c, pct: percent(c) }, change: pa !== null && pb !== null ? pa - pb : null };
  });
}

// five points either way is a change worth a look; a target decides before that
export function tone(s: Score): "go" | "stop" | "signal" | undefined {
  if (s.week.pct === null) return undefined;
  if (s.measure.target && s.week.pct < s.measure.target) return s.change !== null && s.change >= 5 ? "signal" : "stop";
  if (s.change === null) return undefined;
  return s.change <= -5 ? "stop" : s.change >= 5 ? "go" : undefined;
}
// "3 up, 1 down since the week before. 2 had nothing to do."
export function summary(all: Score[]): string {
  const up = all.filter((s) => (s.change ?? 0) >= 5).length, down = all.filter((s) => (s.change ?? 0) <= -5).length, idle = all.filter((s) => !s.week.all).length;
  const moved = up || down ? `${[up ? `${up} up` : null, down ? `${down} down` : null].filter(Boolean).join(", ")} since the week before.` : "No score moved by five points or more.";
  return `${moved}${idle ? ` ${idle === all.length ? "No agent" : idle === 1 ? "1 agent" : `${idle} agents`} had ${idle === all.length ? "any work" : "no work"} this week.` : ""}`;
}
