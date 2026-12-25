import { CEILING_REASON, LOCKED_REASON, MOVE_REASON, NO_CREDITS_REASON, RESEARCH_REASON, APPLICATION_CEILING_USD } from "@/lib/credit-rules";
import { yourTurn } from "@/lib/portal-progress";

// every way agent work stops, sorted by what restarts it (founder, 2 dec 2026: "a refresh/restart button on the
// admin ... include all the reasons"). pure: the admin's Stopped tab, each user's page, the banner and the restart
// endpoint read the same groups, so a button always matches the rows it acts on.
//
// what a restart may never do: resume an applicant's own pause (theirs to resume), run work for an account without
// credits (grant credits first: lib/wallet releases it), pay a fee or get past a bot check.

export type StopKind =
  // the whole platform
  | "ai_paused" // the AI provider refused calls (out of credit, or the key): all AI work waits
  | "queue_stalled" // work is due and nothing has picked any up for a while
  | "stuck_running" // a job marked running whose worker went away, out of retries, so nothing picks it up again
  | "daily_limit" // held until tomorrow: the platform is near its daily AI limit
  | "agent_allowance" // the library, funding or move agent used its own allowance for the month
  // one account
  | "no_credits" // waits for credits (free account with none, or out of them)
  | "monthly_limit" // the account's monthly AI allowance, or this month's research, is used up
  | "hold" // held for a day: a busy day, an applicant who's away, an agent's daily allowance
  | "paused_by_applicant" // they pressed pause
  // one application
  | "app_ceiling" // one application passed its AI ceiling: waits for the operator
  | "resting" // the day's runs are used: carries on in the morning
  | "ours" // stopped on our side: stuck, wrong site, run failed
  | "timer" // waiting out the site (down, account locked): tries again by itself
  | "applicant" // the applicant's turn: nothing moves until they act
  // one job
  | "failed" // out of retries
  | "retrying"; // waiting to retry after an error

export type StopScope = "platform" | "account" | "application" | "job";

export const STOP_META: Record<StopKind, { scope: StopScope; title: string; what: string }> = {
  ai_paused: { scope: "platform", title: "AI provider paused", what: "Anthropic refused calls (out of credit, or the key). All AI work waits; it checks again by itself every 15 minutes." },
  queue_stalled: { scope: "platform", title: "Queue not moving", what: "Work is due, but nothing has been picked up for 15 minutes." },
  stuck_running: { scope: "platform", title: "Jobs stuck as running", what: "Their worker went away and they're out of retries, so nothing picks them up again." },
  daily_limit: { scope: "platform", title: "Platform's daily AI limit", what: "Held until tomorrow because the platform is near today's AI limit (set in the Credit tab)." },
  agent_allowance: { scope: "platform", title: "An agent's own monthly allowance", what: "The library, funding or move agent used its allowance for the month. It picks up again on the 1st." },
  no_credits: { scope: "account", title: "Waiting for credits", what: "Accounts with no credits, or out of them. Giving credits restarts their work by itself." },
  monthly_limit: { scope: "account", title: "Monthly allowance used", what: "The account's monthly AI allowance, or this month's programme research, is used up. Raising its limit restarts the work." },
  hold: { scope: "account", title: "Held for a day", what: "A busy day, an applicant who's away, or an agent's daily allowance. Each carries on by itself." },
  paused_by_applicant: { scope: "account", title: "Paused by the applicant", what: "They pressed pause. Only they can resume it: message them if it looks forgotten." },
  app_ceiling: { scope: "application", title: "Applications at their AI ceiling", what: `An application that passes $${APPLICATION_CEILING_USD} of AI waits for you before spending more.` },
  resting: { scope: "application", title: "Resting after the day's runs", what: "36 runs today without finishing. It carries on at 05:07 UTC; Continue now gives it 6 more today." },
  ours: { scope: "application", title: "Stuck on our side", what: "Couldn't find the site, went round in circles, or the run failed. The applicant sees \"Ivyward is working on it\"." },
  timer: { scope: "application", title: "Waiting out the site", what: "The site was down, or the account locked for a while. It tries again by itself." },
  applicant: { scope: "application", title: "The applicant's turn", what: "A bot check, sign-in, code, question, document, fee or review. Nothing moves until they act." },
  failed: { scope: "job", title: "Failed jobs", what: "Out of retries. A retry runs it once more from the start." },
  retrying: { scope: "job", title: "Retrying after an error", what: "Waiting minutes to hours before its next try." },
};

// the order the tab shows them in: the platform first, then what the operator can fix, then what only waits
export const STOP_ORDER: StopKind[] = ["ai_paused", "queue_stalled", "stuck_running", "ours", "failed", "app_ceiling", "monthly_limit", "no_credits", "resting", "retrying", "daily_limit", "hold", "timer", "applicant", "paused_by_applicant", "agent_allowance"];

export type StopJob = {
  id: string;
  user_id: string;
  agent: string;
  task: string;
  status: string;
  last_error: string | null;
  run_at: string;
  locked_at: string | null;
  attempts: number;
  max_attempts: number;
  application_id: string | null;
  created_at: string;
};
export type StopApp = {
  id: string;
  user_id: string;
  status: string;
  runner_status: string | null;
  runner_note: string | null;
  reason: string | null;
  paused: boolean;
  wait_until: string | null;
  wait_why: string | null;
  resting: string | null;
  updated_at: string | null;
  label: string; // "School: programme"
};
export type StopCord = { user_id: string; scope_kind: string; scope_value: string | null; created_at: string };
export type StopPlatform = { aiPausedUntil: number; lastPickedUp: string | null; dueJobs: number; oldestDue: string | null };

export type StopItem = {
  kind: StopKind;
  userId: string | null;
  applicationId: string | null;
  jobId: string | null;
  label: string;
  detail: string;
  since: string | null;
  until: string | null; // when it carries on by itself, if it will
  reason?: string | null; // an application's stop reason (captcha, stuck, ...)
};
export type StopGroup = { kind: StopKind; scope: StopScope; title: string; what: string; items: StopItem[]; accounts: number; applications: number; jobs: number; until: string | null };

// the same words as lib/jobs isBillingError (kept here so this file stays pure)
const BILLING = /credit balance is too low|billing|insufficient.?credit|payment required|AI is paused until/i;
const CREDIT_WORDS = /agents (start|unlock)|out of credits|starter|free allowance/i;
// a job parked this long past its last lock, out of retries, isn't coming back by itself
export const STUCK_RUNNING_MS = 15 * 60_000;
export const QUEUE_STALL_MS = 15 * 60_000;
const AFTER_SUBMIT = new Set(["submitted", "under_review", "interview", "waitlisted", "admitted", "accepted", "rejected", "declined", "dropped", "withdrawn"]);

const ms = (iso: string | null | undefined) => (iso ? Date.parse(iso) || 0 : 0);

// why a parked job's budget message parked it
export function budgetKind(reason: string): StopKind {
  const r = reason.replace(/^budget:\s*/i, "").trim();
  if (r.startsWith(CEILING_REASON)) return "app_ceiling";
  if (r === LOCKED_REASON || r === NO_CREDITS_REASON || CREDIT_WORDS.test(r)) return "no_credits";
  if (r === MOVE_REASON || /used this month's allowance/i.test(r)) return "agent_allowance";
  if (r === RESEARCH_REASON || /monthly( \w+)? limit reached|month's allowance for agent work/i.test(r)) return "monthly_limit";
  return "monthly_limit";
}

export function jobStop(j: StopJob, now = Date.now()): StopKind | null {
  if (j.status === "failed") return "failed";
  if (j.status === "running") return j.locked_at && now - ms(j.locked_at) > STUCK_RUNNING_MS && j.attempts >= j.max_attempts ? "stuck_running" : null;
  if (j.status !== "queued") return null;
  if (ms(j.run_at) <= now) return null; // due: the worker's to pick up (the queue's health covers it)
  const e = (j.last_error ?? "").trim();
  if (!e) return null; // scheduled for later on purpose (reminders, spread-out checks)
  if (/^budget:/i.test(e)) return budgetKind(e);
  if (/^hold:/i.test(e)) return /today's AI limit/i.test(e) ? "daily_limit" : "hold";
  if (BILLING.test(e)) return "ai_paused";
  return "retrying";
}

export function appStop(a: StopApp, now = Date.now()): StopKind | null {
  if (AFTER_SUBMIT.has(a.status)) return null;
  const note = a.runner_note ?? "";
  if (a.paused || /^waiting: you paused/i.test(note)) return "paused_by_applicant";
  if (a.runner_status === "ready") {
    if (a.resting && ms(a.resting) > now) return "resting";
    if (a.wait_until && ms(a.wait_until) > now) {
      const why = a.wait_why ?? "";
      if (why.startsWith(CEILING_REASON)) return "app_ceiling";
      if (CREDIT_WORDS.test(why)) return "no_credits";
      if (/allowance for agent work|programme research is done/i.test(why)) return "monthly_limit";
      if (/today's AI limit/i.test(why)) return "daily_limit";
      return "timer";
    }
    return null;
  }
  if (a.runner_status === "failed") return "ours";
  if (a.runner_status === "needs_you") {
    if (a.reason === "credits") return "no_credits";
    return yourTurn({ runnerStatus: a.runner_status, reason: a.reason, note: a.runner_note, status: a.status }) ? "applicant" : "ours";
  }
  return null;
}

const CORD_LABEL = (c: StopCord) => (c.scope_kind === "all" ? "Everything paused" : c.scope_kind === "agent" ? `Paused: the ${c.scope_value ?? "an"} agent` : c.scope_kind === "school" ? "Paused: one school" : `Paused: ${c.scope_kind}`);

export function stopItems(input: { jobs: StopJob[]; apps: StopApp[]; cords: StopCord[]; platform?: StopPlatform | null }, now = Date.now()): StopItem[] {
  const out: StopItem[] = [];
  const p = input.platform;
  if (p && p.aiPausedUntil > now)
    out.push({ kind: "ai_paused", userId: null, applicationId: null, jobId: null, label: "AI provider", detail: "Every AI call waits", since: null, until: new Date(p.aiPausedUntil).toISOString() });
  // while the AI is paused nothing is picked up on purpose (lib/jobs): that's the pause, not a stalled worker
  if (p && p.aiPausedUntil <= now && p.dueJobs > 0 && (!p.lastPickedUp || now - ms(p.lastPickedUp) > QUEUE_STALL_MS))
    out.push({ kind: "queue_stalled", userId: null, applicationId: null, jobId: null, label: "Job worker", detail: `${p.dueJobs} due${p.lastPickedUp ? "" : ", none ever picked up"}`, since: p.oldestDue, until: null });
  for (const j of input.jobs) {
    const kind = jobStop(j, now);
    if (!kind) continue;
    out.push({ kind, userId: j.user_id, applicationId: j.application_id, jobId: j.id, label: `${j.agent}.${j.task}`, detail: (j.last_error ?? "").replace(/^(budget|hold):\s*/i, "").slice(0, 200), since: j.created_at, until: j.status === "queued" ? j.run_at : null });
  }
  for (const a of input.apps) {
    const kind = appStop(a, now);
    if (!kind) continue;
    const until = kind === "resting" ? a.resting : kind === "timer" || kind === "app_ceiling" || kind === "monthly_limit" || kind === "daily_limit" ? a.wait_until : null;
    out.push({ kind, userId: a.user_id, applicationId: a.id, jobId: null, label: a.label, detail: (a.runner_note ?? "").slice(0, 200), since: a.updated_at, until, reason: a.reason });
  }
  for (const c of input.cords) out.push({ kind: "paused_by_applicant", userId: c.user_id, applicationId: null, jobId: null, label: CORD_LABEL(c), detail: "", since: c.created_at, until: null });
  return out;
}

export function groupStops(items: StopItem[]): StopGroup[] {
  const by = new Map<StopKind, StopItem[]>();
  for (const it of items) by.set(it.kind, [...(by.get(it.kind) ?? []), it]);
  return STOP_ORDER.filter((k) => by.has(k)).map((kind) => {
    const list = by.get(kind)!;
    const untils = list.map((x) => x.until).filter((x): x is string => !!x).sort();
    return {
      kind,
      ...STOP_META[kind],
      items: list,
      accounts: new Set(list.map((x) => x.userId).filter(Boolean)).size,
      applications: new Set(list.map((x) => x.applicationId).filter(Boolean)).size,
      jobs: list.filter((x) => x.jobId).length,
      until: untils[0] ?? null,
    };
  });
}
