import Link from "next/link";
import { ourSide } from "@/lib/portal-progress";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { admin } from "@/lib/supabase/admin";
import { runsSince } from "@/lib/runs";
import { categoryOf, monthStartUTC, CATEGORY_SHARE, type Category } from "@/lib/pricing";
import { LessonsAdmin } from "@/components/learning/lessons-admin";
import { RunEval } from "@/components/learning/evals-admin";
import { QUESTIONS } from "@/evals/questions";
import { PASS, scoreRules } from "@/evals/score";
import { sampleSheet } from "@/evals/sample";
import { MILESTONES, duration, summarize } from "@/lib/first-submission";
import { SETUP_ACTIONS, setupFunnel } from "@/lib/setup-funnel";
import { STAGES, SUBMITTED, every, loadAdmin, scope, type AdminApp, type AdminUser, type Payment } from "./data";
import { TeamToggle } from "./team-toggle";
import { GrantCredits } from "./grant-credits";
import { AccountActions } from "./account-actions";
import { MessageUser } from "./message-user";
import { DOC_KINDS } from "@/lib/doc-kinds";
import { href, inRange, type Range } from "./range";
import { CreditEditor } from "./credit-editor";
import { creditPolicy } from "@/lib/credit";
import { paymentAttempts } from "@/lib/billing";
import { DEFAULT_POLICY } from "@/lib/credit-policy";
import { APPLICATION_CEILING_USD, RESEARCH_MONTHLY_USD, dayStartUTC, tierOf, type Tier } from "@/lib/credit-rules";

// the operator console's views. each loads its own data, so switching views stays quick. every number follows the
// period in the range bar (and says so), and leaves out team and test accounts unless the operator asks for everyone.
// long lists scroll inside their own panel, so a view fits on a screen or two instead of one long page.

export const $ = (n: number) => `$${n.toFixed(2)}`;
export const k = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n.toLocaleString());
export const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "0%");
const th = "px-4 py-2.5 text-left text-[12.5px] font-medium text-muted";
const td = "px-4 py-3 tabular-nums";
const DAY = 86_400_000;

export function ago(iso: string | null | undefined) {
  if (!iso) return "never";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
}
export const date = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "·");
export const stamp = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";

// money in its own currency: payments come in several
export function money(ps: Payment[]) {
  const by = new Map<string, number>();
  for (const p of ps) if (p.amount != null) by.set(p.currency ?? "?", (by.get(p.currency ?? "?") ?? 0) + p.amount);
  return [...by.entries()].map(([c, n]) => `${c} ${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`).join(", ") || "none";
}

// ---- building blocks ----

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[14px] border border-line bg-surface shadow-card ${className}`}>{children}</div>;
}

// a titled panel; `scroll` caps its height and lets the body scroll, so long lists don't stretch the page
const SCROLL = { sm: "max-h-[16rem]", md: "max-h-[24rem]", lg: "max-h-[34rem]", xl: "max-h-[70vh]" } as const;
export function Panel({ title, note, action, scroll, className = "", children }: { title: ReactNode; note?: ReactNode; action?: ReactNode; scroll?: keyof typeof SCROLL; className?: string; children: ReactNode }) {
  return (
    <section className={`flex min-w-0 flex-col rounded-[14px] border border-line bg-surface shadow-card ${className}`}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line/70 px-4 pb-3 pt-4">
        <div className="min-w-0">
          <h2 className="font-serif text-[20px] font-medium leading-tight">{title}</h2>
          {note && <p className="mt-0.5 text-[12.5px] text-muted">{note}</p>}
        </div>
        {action && <div className="text-[13px]">{action}</div>}
      </header>
      <div className={`min-h-0 ${scroll ? `${SCROLL[scroll]} overflow-y-auto overscroll-contain` : ""}`}>{children}</div>
    </section>
  );
}

export type Tone = "go" | "stop" | "signal" | undefined;
export const toneText = (t: Tone) => (t === "go" ? "text-go" : t === "stop" ? "text-stop" : t === "signal" ? "text-signal" : "");
export const dot = (t: Tone) => (t === "go" ? "bg-go" : t === "stop" ? "bg-stop" : t === "signal" ? "bg-signal" : "bg-neutral-400");

export function Kpis({ children }: { children: ReactNode; seven?: boolean }) {
  return <dl className="grid grid-cols-[repeat(auto-fit,minmax(10.5rem,1fr))] gap-3">{children}</dl>;
}

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: ReactNode; tone?: Tone }) {
  return (
    <Card className="px-4 py-3">
      <dt className="truncate text-[12.5px] text-muted">{label}</dt>
      <dd className={`mt-1 font-serif text-[28px] leading-none tabular-nums ${toneText(tone)}`}>{value}</dd>
      {sub && <dd className="mt-1.5 line-clamp-2 text-[12.5px] text-muted">{sub}</dd>}
    </Card>
  );
}

export function Pill({ tone, children }: { tone?: Tone; children: ReactNode }) {
  const cls = tone === "go" ? "bg-go/10 text-go" : tone === "stop" ? "bg-stop/10 text-stop" : tone === "signal" ? "bg-signal/10 text-signal" : "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300";
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-medium ${cls}`}>{children}</span>;
}

// a table whose header stays put while the panel around it scrolls
export function Table({ head, children, min = "40rem" }: { head: string[]; children: ReactNode; min?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13.5px]" style={{ minWidth: min }}>
        <thead className="sticky top-0 z-[1] bg-surface">
          <tr className="border-b border-line">
            {head.map((h) => (
              <th key={h} className={th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export function Empty({ cols, children }: { cols: number; children: ReactNode }) {
  return (
    <tr>
      <td className="px-4 py-3 text-[13px] text-muted" colSpan={cols}>
        {children}
      </td>
    </tr>
  );
}

function Bar({ share, tone }: { share: number; tone?: Tone }) {
  return (
    <span className="mt-1 block h-1 w-20 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
      <span className={`block h-full ${tone === "stop" ? "bg-stop" : "bg-foreground/70"}`} style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }} />
    </span>
  );
}

export function Bars({ rows, total }: { rows: [string, number][]; total: number }) {
  if (!rows.length) return <p className="px-4 py-3 text-[13px] text-muted">Nothing in this period.</p>;
  return (
    <ul className="space-y-2 px-4 py-3">
      {rows.map(([label, n]) => (
        <li key={label} className="grid grid-cols-[minmax(0,10rem)_1fr_2.5rem] items-center gap-3 text-[13px]">
          <span className="truncate">{label}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
            <span className="block h-full rounded-full bg-foreground" style={{ width: `${total ? (n / total) * 100 : 0}%` }} />
          </span>
          <span className="text-right tabular-nums text-muted">{n}</span>
        </li>
      ))}
    </ul>
  );
}

// one column per day across the period (a week per column when the period is longer than about three months)
export function Daily({ values, label, range, fmt = String }: { values: Map<string, number>; label: string; range: Range; fmt?: (n: number) => string }) {
  const first = range.allTime ? [...values.keys()].sort()[0] ?? range.to.slice(0, 10) : range.from.slice(0, 10);
  const span = Math.max(1, Math.round((Date.parse(range.to.slice(0, 10)) - Date.parse(first)) / DAY) + 1);
  const step = span > 92 ? 7 : 1;
  const cols = Math.ceil(span / step);
  const buckets = Array.from({ length: cols }, (_, i) => {
    const start = new Date(Date.parse(first) + i * step * DAY).toISOString().slice(0, 10);
    let n = 0;
    for (let d = 0; d < step; d++) n += values.get(new Date(Date.parse(first) + (i * step + d) * DAY).toISOString().slice(0, 10)) ?? 0;
    return [start, n] as const;
  });
  const max = Math.max(0, ...buckets.map(([, n]) => n));
  const total = buckets.reduce((a, [, n]) => a + n, 0);
  return (
    <div className="px-4 pb-3 pt-3">
      <div className={`flex h-24 items-end ${cols > 60 ? "gap-px" : "gap-[3px]"}`} role="img" aria-label={`${label}, ${range.label}: ${fmt(total)} in total`}>
        {buckets.map(([d, c]) => (
          <span key={d} title={`${step > 1 ? "Week of " : ""}${d}: ${fmt(c)}`} className={`flex-1 rounded-t-sm ${c ? "bg-foreground/70" : "bg-neutral-200 dark:bg-neutral-800"}`} style={{ height: `${c && max ? Math.max(8, (c / max) * 100) : 4}%` }} />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between gap-2 text-[11.5px] text-muted">
        <span>{date(first)}</span>
        <span>
          {fmt(total)} in all, peak {fmt(max)} {step > 1 ? "a week" : "a day"}
        </span>
        <span>{date(range.to)}</span>
      </div>
    </div>
  );
}

export const byDay = (dates: string[]) => {
  const m = new Map<string, number>();
  for (const d of dates) m.set(d.slice(0, 10), (m.get(d.slice(0, 10)) ?? 0) + 1);
  return m;
};

export const linkCls = "underline decoration-current/30 underline-offset-4 hover:text-foreground";

// document kinds in words; short forms for the users table
const DOC_LABEL: Record<string, string> = Object.fromEntries(DOC_KINDS);
const DOC_SHORT: Record<string, string> = { cv: "CV", transcript: "Transcript", degree_certificate: "Degree", test_score: "Test score", passport: "Passport", reference_letter: "Reference", old_essay: "Old essay", award: "Award", portfolio: "Portfolio", financial: "Financial", other: "Other" };
const docLabel = (k: string) => DOC_LABEL[k] ?? k.replace(/_/g, " ");
function DocKinds({ kinds }: { kinds: Record<string, number> }) {
  const list = Object.entries(kinds).sort((a, b) => b[1] - a[1]);
  if (!list.length) return <span className="text-muted">·</span>;
  return (
    <span className="flex max-w-[15rem] flex-wrap gap-1">
      {list.map(([k, n]) => (
        <span key={k} title={docLabel(k)} className="whitespace-nowrap rounded-md bg-neutral-100 px-1.5 py-0.5 text-[11.5px] dark:bg-neutral-800">
          {DOC_SHORT[k] ?? docLabel(k)}
          {n > 1 ? ` ×${n}` : ""}
        </span>
      ))}
    </span>
  );
}

export type Who = { id: string; email: string; name?: string | null; location?: string | null };

// a person, everywhere in the console: their name (or email when there's none yet) and where they are
export function UserLink({ u, r, everyone }: { u: Who; r: Range; everyone?: boolean }) {
  return (
    <span className="min-w-0" title={u.email}>
      <Link href={href("user", r, !!everyone, { id: u.id })} className="decoration-current/30 underline-offset-4 hover:underline">
        {u.name || u.email}
      </Link>
      <span className="text-muted">, {u.location ?? "location unknown"}</span>
    </span>
  );
}

// the same, as plain text (alert titles)
export const whoText = (u: Who) => `${u.name || u.email} (${u.location ?? "location unknown"})`;


// ---- shared data ----


export async function health() {
  const db = admin();
  const [{ data: pause }, { data: lastLock }, queued, { count: gmail }, { data: lastErr }, { data: lastOk }] = await Promise.all([
    db.from("billing_settings").select("value").eq("key", "ai_paused_until").maybeSingle(),
    db.from("jobs").select("locked_at").not("locked_at", "is", null).order("locked_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("jobs").select("run_at", { count: "exact" }).eq("status", "queued").lte("run_at", new Date().toISOString()).order("run_at").limit(1),
    db.from("mail_accounts").select("user_id", { count: "exact", head: true }).eq("status", "active"),
    db.from("agent_runs").select("error, started_at").not("error", "is", null).order("started_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("agent_runs").select("finished_at").eq("status", "done").order("finished_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const pausedUntil = pause?.value ? Date.parse(pause.value) : 0;
  const lastOkAt = (lastOk?.finished_at as string | undefined) ?? null;
  // out of credit: the latest failure says so, and nothing has worked since it
  const credit = /credit balance is too low/i.test(lastErr?.error ?? "") && (!lastOkAt || lastOkAt < lastErr!.started_at);
  return {
    pausedUntil: pausedUntil > Date.now() ? pausedUntil : 0,
    credit,
    lastOk: lastOkAt,
    lastLock: lastLock?.locked_at as string | undefined,
    queued: queued.count ?? 0,
    oldestQueued: (queued.data?.[0]?.run_at as string | undefined) ?? null,
    gmail: gmail ?? 0,
  };
}
export type Health = Awaited<ReturnType<typeof health>>;

const REASON: Record<string, string> = {
  stuck: "Stuck on a page",
  question: "Waiting on the applicant's answer",
  missing: "Missing profile detail or document",
  verification: "Waiting on a verification email",
  login: "Saved password rejected",
  account: "Couldn't create the application account",
  blocked: "Portal blocked the agents",
  captcha: "Bot check",
  unpaid: "Waiting for the applicant to pay",
  payment: "At the payment page",
  failed: "Run failed",
};
export const reasonLabel = (r: string | null) => (r ? (REASON[r] ?? r) : "Other");

export const STATUS_ORDER = ["researching", "shortlisted", "preparing", "packet_approved", "submitted", "under_review", "interview", "waitlisted", "admitted", "accepted", "rejected", "declined", "dropped"];
export const STATUS_LABEL: Record<string, string> = {
  researching: "Researching",
  shortlisted: "Shortlisted",
  preparing: "Preparing the packet",
  packet_approved: "Signed, agents submitting",
  submitted: "Submitted",
  under_review: "Under review",
  interview: "Interview",
  waitlisted: "Waitlisted",
  admitted: "Admitted",
  accepted: "Accepted",
  rejected: "Rejected",
  declined: "Declined",
  dropped: "Dropped",
};
export const RUNNER_LABEL: Record<string, string> = { submitted: "Submitted", failed: "Failed", needs_you: "Needs the applicant", running: "Running", ready: "Queued", paused: "Paused", idle: "Not started" };
export const runnerTone = (s: string): Tone => (s === "submitted" ? "go" : s === "failed" ? "stop" : s === "needs_you" ? "signal" : undefined);

// what happened, in words. actions not listed read as their name
const EVENT: Record<string, string> = {
  "runner.submitted": "Agents submitted an application",
  "application.ready_for_review": "Essays finished: handed to the applicant for sign-off",
  "references.missing": "An application needs references and no referee email is on file",
  "runner.corrections": "Applicant corrected the agents' answers in Chrome",
  "runner.status_changed": "A submitted application's application form changed",
  "runner.status_checked": "Checked a submitted application form (no change)",
  "application.deadline_from_page": "Deadline saved from a programme page",
  "application.submitted": "Application marked submitted",
  "inbox.submission_receipt": "School confirmed a submission by email",
  "runner.started": "Agents started on an application form",
  "runner.needs_you": "Agents stopped and asked the applicant",
  "runner.account_created": "Agents created a application account",
  "runner.portal_found": "Agents found the application form",
  "runner.questions": "Agents asked the applicant questions",
  "runner.queued": "Sent an application to the agents",
  "runner.error": "Agent run hit an error",
  "runner.requeued": "Run queued again",
  "runner.cancelled": "Run cancelled",
  "runner.paused": "Run paused",
  "runner.login_revealed": "Looked at a saved school login",
  "runner.moved_to_chrome": "Moved a run to the Chrome extension",
  "interview.turn": "Talked to the interviewer",
  "profile.patched": "Profile updated",
  "profile.details_saved": "Saved personal details",
  "profile.portal_answer": "Answered an application form question",
  "profile.consolidated": "Profile tidied by the agents",
  "document.uploaded": "Uploaded a document",
  "document.extracted": "Agents read a document",
  "recon.requested": "Asked for programme research",
  "recon.discovered": "Research found programmes",
  "program.shortlisted": "Programme added to the shortlist",
  "application.shortlisted": "Shortlisted a programme",
  "program.dropped": "Programme dropped",
  "application.prepare_requested": "Asked the agents to prepare an application",
  "application.planned": "Application planned",
  "artifact.drafted": "Essay drafted",
  "artifact.ready_for_user": "Essay ready to review",
  "artifact.approved": "Approved an essay",
  "artifact.edited": "Edited an essay",
  "packet.approved": "Signed an application packet",
  "approval.approved": "Approved an agent action",
  "fee_waiver.drafted": "Fee waiver request drafted",
  "scholarships.found": "Scholarships found",
  "mail.connected": "Connected Gmail",
  "mail.disconnected": "Disconnected Gmail",
  "email.sent": "Email sent",
  "preferences.updated": "Changed preferences",
  "controls.paused": "Paused the agents",
  "controls.resumed": "Resumed the agents",
  "billing.pack_paid": "Paid for a pack",
  "job.failed": "A background job failed",
  "references.requested": "Asked referees for letters",
  "account.deactivated": "Staff deactivated the account",
  "staff.messaged": "Staff sent a message",
  "staff.restarted": "Staff restarted stopped work",
  "account.reactivated": "Staff reactivated the account",
};
// machine chatter: left out of activity feeds
export const NOISE = ["runner.page", "runner.status_checked", "runner.resumed", "guard.allow", "guard.allow_with_undo", "system.pinged", "program.researching", "artifact.revised", "artifact.sent_back", "lesson.approve"];
export const eventLabel = (a: string) => EVENT[a] ?? a.replace(/[._]/g, " ");
export const actorLabel = (a: string) => (a === "user" ? "applicant" : a.replace(/^agent:/, ""));

export type Ev = { user_id: string; actor: string; action: string; application_id: string | null; created_at: string };

export function Activity({ rows, apps, users, r, everyone, showUser = true }: { rows: Ev[]; apps: Map<string, AdminApp>; users: Map<string, AdminUser>; r: Range; everyone: boolean; showUser?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {rows.length ? (
        rows.map((e, i) => {
          const u = users.get(e.user_id);
          const app = e.application_id ? apps.get(e.application_id) : undefined;
          return (
            <li key={i} className="grid gap-x-3 gap-y-0.5 px-4 py-2 text-[13px] sm:grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,12rem)]">
              <span className="text-[12px] text-muted" title={stamp(e.created_at)}>
                {ago(e.created_at)}
              </span>
              <span className="min-w-0">
                {eventLabel(e.action)}
                {app && <span className="text-muted">: {app.school}</span>}
                <span className="ml-2 text-[12px] text-muted">by {actorLabel(e.actor)}</span>
              </span>
              {showUser && <span className="truncate text-[12px] text-muted sm:text-right">{u ? <UserLink u={u} r={r} everyone={everyone} /> : "deleted account"}</span>}
            </li>
          );
        })
      ) : (
        <li className="px-4 py-3 text-[13px] text-muted">Nothing in this period.</li>
      )}
    </ul>
  );
}

export async function recentEvents(ids: string[], r: Range, limit: number) {
  if (!ids.length) return [];
  const { data } = await admin()
    .from("events")
    .select("user_id, actor, action, application_id, created_at")
    .in("user_id", ids.slice(0, 200))
    .not("action", "in", `(${NOISE.join(",")})`)
    .gte("created_at", r.from)
    .lte("created_at", r.to)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as Ev[];
}

// agent runs inside the period (runsSince reads from a date; the end is cut here)
export async function runsIn<T extends { started_at: string }>(cols: string, r: Range, userId?: string) {
  const rows = await runsSince<T>(cols.includes("started_at") ? cols : `${cols}, started_at`, r.from, userId);
  return rows.filter((x) => x.started_at <= r.to);
}

export function ScopeNote({ hidden, everyone, r, view }: { hidden: number; everyone: boolean; r: Range; view: string }) {
  if (everyone || !hidden) return null;
  return (
    <p className="text-[12.5px] text-muted">
      {hidden} team or test account{hidden === 1 ? "" : "s"} left out.{" "}
      <Link href={href(view, r, true)} className={linkCls}>
        Include them
      </Link>
    </p>
  );
}

// ---- users ----

// the people list shows a page at a time (review G4): the page stays small however many accounts there are
const USERS_PAGE = 100;

export async function UsersView({ range: r, everyone, q, page = 1 }: { range: Range; everyone: boolean; q: string; page?: number }) {
  const [d, runs] = await Promise.all([loadAdmin(), runsIn<{ user_id: string; cost_usd: number | null; started_at: string }>("user_id, cost_usd, started_at", r)]);
  const spend = new Map<string, number>();
  for (const x of runs) spend.set(x.user_id, (spend.get(x.user_id) ?? 0) + (Number(x.cost_usd) || 0));
  const { users, hidden } = scope(d, everyone);
  const needle = q.trim().toLowerCase();
  // in the period: joined or did something in it (all time: everyone)
  const shown = users
    .filter((u) => r.allTime || inRange(u.joined, r) || inRange(u.lastActive, r))
    .filter((u) => !needle || [u.email, u.name, u.location, u.citizenship, u.applying?.replace("_", " "), u.fundingNeed && `${u.fundingNeed} funding`].some((x) => (x ?? "").toLowerCase().includes(needle)))
    .sort((a, b) => b.joined.localeCompare(a.joined));
  const pages = Math.max(1, Math.ceil(shown.length / USERS_PAGE));
  const at = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  const onPage = shown.slice((at - 1) * USERS_PAGE, at * USERS_PAGE);
  const pageHref = (n: number) => href("users", r, everyone, { ...(q ? { q } : {}), ...(n > 1 ? { page: String(n) } : {}) });
  const stageLabel = (key: string) => STAGES.find((s) => s.key === key)?.label ?? key;
  const dash = <span className="text-muted">·</span>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form method="get" action="/admin" className="flex items-center gap-2" role="search">
          <input type="hidden" name="view" value="users" />
          {r.key === "custom" ? (
            <>
              <input type="hidden" name="from" value={r.from.slice(0, 10)} />
              <input type="hidden" name="to" value={r.to.slice(0, 10)} />
            </>
          ) : r.key !== "30d" ? (
            <input type="hidden" name="range" value={r.key} />
          ) : null}
          {everyone && <input type="hidden" name="all" value="1" />}
          <label htmlFor="user-q" className="sr-only">
            Find a user
          </label>
          <input id="user-q" name="q" defaultValue={q} placeholder="Find by name, email or country" className="w-64 max-w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-[13.5px]" />
          <button className="tap rounded-lg border border-line px-3 py-1.5 text-[13px] hover:border-foreground/40">Find</button>
          {q && (
            <Link href={href("users", r, everyone)} className={`text-[13px] text-muted ${linkCls}`}>
              Clear
            </Link>
          )}
        </form>
        <ScopeNote hidden={hidden} everyone={everyone} r={r} view="users" />
      </div>
      <Panel
        title={`Users (${shown.length})`}
        action={pages > 1 ? <span className="text-[12.5px] text-muted">page {at} of {pages}</span> : undefined}
        note={`${r.allTime ? "Every account" : `Joined or active in ${r.label}`}, newest first. AI spend is for the same period. Mark your own and test accounts as team so the numbers show real applicants.`}
        scroll="xl"
      >
        <Table head={["User", "Counted as", "Joined", "Source", "Last active", "Furthest step", "Apps", "Submitted", "Stopped", "Documents", "Gmail", "Credits", "AI spend"]} min="86rem">
          {shown.length ? (
            onPage.map((u) => (
              <tr key={u.id}>
                <td className="max-w-[16rem] px-4 py-2.5">
                  <span className="block">
                    <UserLink u={u} r={r} everyone={everyone} />
                  </span>
                  <span className="block truncate text-[12px] text-muted">{[u.name ? u.email : "no name yet", u.plan !== "free" ? u.plan : null].filter(Boolean).join(", ")}</span>
                  {u.deactivated && <Pill tone="stop">Deactivated</Pill>}
                </td>
                <td className="px-4 py-2.5">
                  <TeamToggle userId={u.id} team={u.team} admin={u.admin} />
                </td>
                <td className="px-4 py-2.5 text-muted">{date(u.joined)}</td>
                <td className="px-4 py-2.5 text-muted">{u.source}</td>
                <td className="px-4 py-2.5 text-muted">{ago(u.lastActive)}</td>
                <td className="px-4 py-2.5">{stageLabel(u.stage)}</td>
                <td className={td}>{u.appCount || dash}</td>
                <td className={`${td} ${u.submitted ? "font-medium text-go" : ""}`}>{u.submitted || dash}</td>
                <td className={`${td} ${u.waiting ? "text-signal" : ""}`}>{u.waiting || dash}</td>
                <td className="px-4 py-2.5">
                  <DocKinds kinds={u.docKinds} />
                </td>
                <td className="px-4 py-2.5">{u.gmail?.status === "active" ? <Pill tone="go">Connected</Pill> : dash}</td>
                <td className={td}>
                  {u.credits || u.held ? u.credits : dash}
                  {u.held ? <span className="block text-[12px] text-muted">{u.held} set aside</span> : null}
                </td>
                <td className={td}>
                  {$(spend.get(u.id) ?? 0)}
                  <Bar share={(spend.get(u.id) ?? 0) / Math.max(0.01, u.budget)} tone={(spend.get(u.id) ?? 0) > u.budget * 0.9 ? "stop" : undefined} />
                </td>
              </tr>
            ))
          ) : (
            <Empty cols={13}>{needle ? `No user matches "${q}" in ${r.label}.` : `Nobody joined or was active in ${r.label}.`}</Empty>
          )}
        </Table>
        {pages > 1 ? (
          <nav aria-label="Pages" className="flex justify-between border-t border-line/70 px-4 py-3 text-[13px]">
            {at > 1 ? (
              <Link href={pageHref(at - 1)} className={linkCls}>
                Newer
              </Link>
            ) : (
              <span />
            )}
            {at < pages ? (
              <Link href={pageHref(at + 1)} className={linkCls}>
                Older
              </Link>
            ) : null}
          </nav>
        ) : null}
      </Panel>
    </div>
  );
}

// the credit wallet's words for the console (lib/wallet)
const CREDIT_SOURCE: Record<string, string> = { pack: "Bought a pack", pro: "Pro month", invite: "Invite reward", group: "Study group reward", converted: "Converted from an old pack", grant: "Given by the team", submission: "Old one-off submission" };
const CREDIT_USE: Record<string, string> = { application: "An application", check: "A programme check", request: "A funding request" };

// ---- one user ----

const FIT_LABEL: Record<string, [string, Tone]> = { strong: ["Strong", "go"], possible: ["Good", undefined], long_shot: ["Long shot", "signal"] };
type Match = { fit: string | null; status: string | null; created_at: string; funding_opportunities: { name: string; sponsor?: string | null; institution?: string | null; amount_min?: number | null; amount_max?: number | null; currency?: string | null; amount_usd?: number | null; deadline: string | null; url: string | null } | null };
const matchMoney = (o: NonNullable<Match["funding_opportunities"]>) => {
  const n = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (o.amount_max != null || o.amount_min != null) {
    const c = o.currency ? `${o.currency} ` : "";
    return o.amount_min != null && o.amount_max != null && o.amount_min !== o.amount_max ? `${c}${n(o.amount_min)}–${n(o.amount_max)}` : `${c}${n((o.amount_max ?? o.amount_min)!)}`;
  }
  return o.amount_usd ? `$${n(o.amount_usd)}` : null;
};

export async function UserView({ id, range: r, everyone, stopped }: { id: string; range: Range; everyone: boolean; stopped?: ReactNode }) {
  const db = admin();
  const d = await loadAdmin();
  const u = d.users.find((x) => x.id === id);
  if (!u) return <p className="text-muted">No account with that id. It may have been deleted.</p>;
  const matchCols = "fit, status, created_at, funding_opportunities(name, sponsor, institution, amount_min, amount_max, currency, deadline, url)";
  const [runs, { data: events }, { data: errors }, { data: jobs }, { data: docs }, { data: grants }, { data: uses }, matches, { data: wa }] = await Promise.all([
    runsIn<{ agent: string; cost_usd: number | null; status: string; started_at: string }>("agent, cost_usd, status, started_at", r, id),
    db.from("events").select("user_id, actor, action, application_id, created_at").eq("user_id", id).not("action", "in", `(${NOISE.join(",")})`).gte("created_at", r.from).lte("created_at", r.to).order("created_at", { ascending: false }).limit(150),
    db.from("agent_runs").select("agent, error, started_at").eq("user_id", id).eq("status", "failed").not("error", "is", null).gte("started_at", r.from).lte("started_at", r.to).order("started_at", { ascending: false }).limit(200),
    db.from("jobs").select("agent, task, status, last_error, attempts, run_at, finished_at").eq("user_id", id).in("status", ["queued", "running", "failed"]).order("created_at", { ascending: false }).limit(50),
    db.from("documents").select("id, kind, filename, status, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(200),
    db.from("credit_grants").select("source, amount, remaining, expires_at, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(50),
    db.from("credit_uses").select("kind, ref, amount, status, created_at").eq("user_id", id).neq("status", "released").order("created_at", { ascending: false }).limit(50),
    // funding the agents matched for them (the catalog's columns arrive with migration 0042; before it, the old ones)
    db
      .from("user_funding")
      .select(matchCols)
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(30)
      .then(async (x) => (x.error ? await db.from("user_funding").select("fit, status, created_at, funding_opportunities(name, amount_usd, deadline, url)").eq("user_id", id).order("created_at", { ascending: false }).limit(30) : x)),
    db.from("whatsapp_contacts").select("status").eq("user_id", id).maybeSingle(),
  ]);
  const mine = d.apps.filter((a) => a.userId === id).sort((a, b) => (b.updated ?? "").localeCompare(a.updated ?? ""));
  const appMap = new Map(d.apps.map((a) => [a.id, a]));
  const spent = runs.reduce((s, x) => s + (Number(x.cost_usd) || 0), 0);
  const cats: Record<Category, number> = { research: 0, writing: 0, core: 0 };
  for (const x of runs) cats[categoryOf(x.agent)] += Number(x.cost_usd) || 0;
  const errGroups = groupErrors(errors ?? []);
  const ours = mine.filter((a) => (a.runner === "needs_you" || a.runner === "failed") && ourSide({ status: a.status, runnerStatus: a.runner, reason: a.reason === "failed" ? null : a.reason, note: a.note }));
  const found = ((matches.data ?? []) as unknown as Match[]).filter((m) => m.funding_opportunities);
  const initials =
    (u.name || u.email)
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((x) => x[0]!.toUpperCase())
      .join("") || "?";
  const steps = [{ key: "signup", label: "Signed up", at: u.joined as string | null }, ...MILESTONES.map((m) => ({ key: m.key as string, label: m.label as string, at: u.journey.at[m.key] ?? null }))];
  const current = steps.findIndex((s) => !s.at);
  const btn = "tap inline-flex min-h-10 items-center rounded-[10px] border border-line bg-surface px-4 text-[13.5px] transition hover:border-foreground/40";

  return (
    <div className="space-y-6">
      <p className="text-[13px] text-muted">
        <Link href={href("users", r, everyone)} className={linkCls}>
          Everyone
        </Link>{" "}
        / {u.name || u.email}
      </p>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-[1_1_34rem] items-start gap-4">
          <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-brand/10 font-serif text-[22px] text-brand">
            {initials}
          </span>
          <div className="min-w-0">
            <h1 className="break-words font-serif text-[32px] font-medium leading-tight">{u.name || u.email}</h1>
            <p className="mt-1 text-[13.5px] text-muted">
              {u.name ? `${u.email} · ` : ""}
              {u.location ?? "location unknown"}
              {u.citizenship && u.citizenship !== u.location?.split(", ").pop() ? ` (${u.citizenship} citizen)` : ""} · joined {date(u.joined)} from {u.source}
              {u.invited ? " (invited)" : ""} · {u.lastActive ? `active ${ago(u.lastActive)}` : "no activity yet"}
            </p>
            <p className="mt-0.5 text-[13.5px] text-muted">
              {u.applying === "this_cycle" ? "Applying this cycle" : u.applying === "next_year" ? "Applying next year" : u.applying === "exploring" ? "Just exploring" : "Plans not asked yet"} ·{" "}
              {u.fundingNeed === "full" ? "needs full funding" : u.fundingNeed === "partial" ? "partial funding is fine" : u.fundingNeed === "self" ? "can pay" : "funding not asked yet"}
              {u.budgetUsd ? `, can cover about $${u.budgetUsd.toLocaleString()} a year` : ""}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {u.plan !== "free" ? <span className="rounded-full bg-ink px-2.5 py-0.5 text-[12px] font-semibold capitalize text-on-ink">{u.plan}</span> : <Pill>Free</Pill>}
              <Pill tone={u.gmail?.status === "active" ? "go" : undefined}>{u.gmail?.status === "active" ? "Gmail on" : "Gmail off"}</Pill>
              <Pill tone={wa?.status === "active" ? "go" : undefined}>{wa?.status === "active" ? "WhatsApp linked" : "No WhatsApp"}</Pill>
              {u.deactivated ? <Pill tone="stop">Deactivated: can&apos;t sign in, agents stopped</Pill> : null}
              <TeamToggle userId={u.id} team={u.team} admin={u.admin} />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="#message" className="tap inline-flex min-h-10 items-center rounded-[10px] bg-ink px-4 text-[13.5px] font-medium text-on-ink">
            Message
          </a>
          <a href="#credits" className={btn}>
            Give credits
          </a>
          <a href="#account" className={btn}>
            Account
          </a>
        </div>
      </div>

      <ol aria-label="Journey" className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-3 rounded-[14px] border border-line bg-surface p-4 shadow-card">
        {steps.map((s, i) => (
          <li key={s.key} className="flex items-start gap-2.5" title={s.at && s.key !== "signup" ? `${duration(Date.parse(s.at) - Date.parse(u.joined))} after sign-up` : undefined}>
            <span aria-hidden className={`grid size-[22px] shrink-0 place-items-center rounded-full border text-[11.5px] font-semibold ${s.at ? "border-go bg-go text-on-ink" : i === current ? "border-foreground text-foreground" : "border-line text-muted"}`}>
              {s.at ? "✓" : i + 1}
            </span>
            <span className="min-w-0">
              <span className="block text-[13px] font-medium leading-snug">{s.label}</span>
              <span className="block text-[12px] text-muted">{s.at ? date(s.at) : "not yet"}</span>
            </span>
          </li>
        ))}
      </ol>

      <Kpis>
        <Stat label="Applications" value={`${u.appCount}`} sub={`${u.submitted} submitted`} tone={u.submitted ? "go" : undefined} />
        <Stat label="Stopped" value={`${u.waiting}`} sub={ours.length ? `${ours.length} on our side` : "waiting on them or failed"} tone={ours.length ? "stop" : u.waiting ? "signal" : undefined} />
        <Stat label="Credits" value={`${u.credits}`} sub={u.held ? `${u.held} set aside for applications in progress` : "to use now"} tone={u.credits || u.held ? undefined : "signal"} />
        <Stat label="Paid, all time" value={u.payments.length ? money(u.payments) : "0"} sub={`${u.payments.length} payment${u.payments.length === 1 ? "" : "s"}`} />
        <Stat label={`AI, ${r.label}`} value={$(spent)} sub={`Research ${$(cats.research)}, writing ${$(cats.writing)}, core ${$(cats.core)}. Backstop ${$(u.budget)} a month`} tone={spent > u.budget * 0.9 ? "stop" : undefined} />
        <Stat label="Funding matched" value={`${found.length}`} sub={`${found.filter((m) => m.fit === "strong").length} strong`} tone={found.length ? "go" : undefined} />
        <Stat label="Documents" value={`${u.docs}`} sub={Object.keys(u.docKinds).map((kk) => DOC_SHORT[kk] ?? docLabel(kk)).join(", ") || "none uploaded"} />
      </Kpis>

      {/* what's stopped on this account, with its restart (admin/stopped) */}
      {stopped}
      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_36rem] flex-col gap-6">
          <Panel title={`Applications (${mine.length})`} note="Most recently worked on first." scroll="lg">
            <Table head={["School", "Status", "Agents", "What they said", "Portal", "Updated"]} min="58rem">
              {mine.length ? (
                mine.map((a) => (
                  <tr key={a.id}>
                    <td className="max-w-[16rem] px-4 py-2.5">
                      <span className="block truncate font-medium">{a.school}</span>
                      {a.program && <span className="block truncate text-[12px] text-muted">{a.program}</span>}
                    </td>
                    <td className="px-4 py-2.5">
                      <Pill tone={SUBMITTED.has(a.status) ? "go" : undefined}>{STATUS_LABEL[a.status] ?? a.status}</Pill>
                    </td>
                    <td className="px-4 py-2.5">
                      <Pill tone={runnerTone(a.runner)}>{RUNNER_LABEL[a.runner] ?? a.runner}</Pill>
                      {a.reason && a.reason !== "failed" && <span className="mt-1 block text-[12px] text-muted">{reasonLabel(a.reason)}</span>}
                    </td>
                    <td className="max-w-[22rem] px-4 py-2.5 text-[12.5px] text-muted">
                      <span className="line-clamp-2">{a.note || "·"}</span>
                    </td>
                    <td className="max-w-[10rem] truncate px-4 py-2.5 font-mono text-[12px] text-muted">{a.host ?? "·"}</td>
                    <td className="px-4 py-2.5 text-muted">{ago(a.updated)}</td>
                  </tr>
                ))
              ) : (
                <Empty cols={6}>No applications yet.</Empty>
              )}
            </Table>
          </Panel>

          <Panel title="Funding matched" note="What the scholarships agent found for them, newest first. Strong matches are sent to them." scroll="md" action={<Link href={href("funding-matches", r, everyone)} className={`text-muted ${linkCls}`}>All matches</Link>}>
            <ul className="divide-y divide-line">
              {found.length ? (
                found.map((m, i) => {
                  const o = m.funding_opportunities!;
                  const [fit, tone] = FIT_LABEL[m.fit ?? ""] ?? ["·", undefined];
                  return (
                    <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5">
                      <span className="min-w-0 flex-[1_1_18rem]">
                        {o.url ? (
                          <a href={o.url} target="_blank" rel="noreferrer noopener" className="block truncate font-medium decoration-current/30 underline-offset-4 hover:underline">
                            {o.name}
                          </a>
                        ) : (
                          <span className="block truncate font-medium">{o.name}</span>
                        )}
                        <span className="block truncate text-[12px] text-muted">{[o.institution || o.sponsor, m.status && m.status !== "identified" ? m.status : null].filter(Boolean).join(" · ") || "·"}</span>
                      </span>
                      <span className="shrink-0 text-[13px] font-medium tabular-nums">{matchMoney(o) ?? ""}</span>
                      <span className="w-24 shrink-0 text-[12.5px] text-muted">{o.deadline ? `closes ${date(o.deadline)}` : "no date given"}</span>
                      <Pill tone={tone}>{fit}</Pill>
                    </li>
                  );
                })
              ) : (
                <li className="px-4 py-3 text-[13px] text-muted">Nothing matched yet.</li>
              )}
            </ul>
          </Panel>

          <Panel title="History" note={`What happened on this account in ${r.label} (latest 150).`} scroll="lg">
            <Activity rows={(events ?? []) as Ev[]} apps={appMap} users={new Map([[u.id, u]])} r={r} everyone={everyone} showUser={false} />
          </Panel>

          <Panel title={`Documents (${(docs ?? []).length})`} note="What they uploaded, newest first, and whether the agents have read it." scroll="sm">
            <Table head={["Type", "File", "Read", "Uploaded"]} min="30rem">
              {(docs ?? []).length ? (
                (docs ?? []).map((dd) => (
                  <tr key={dd.id}>
                    <td className="whitespace-nowrap px-4 py-2">{docLabel(dd.kind)}</td>
                    <td className="max-w-[14rem] truncate px-4 py-2 text-muted" title={dd.filename}>
                      {dd.filename}
                    </td>
                    <td className="px-4 py-2">
                      <Pill tone={dd.status === "extracted" ? "go" : dd.status === "failed" ? "stop" : undefined}>{dd.status === "extracted" ? "Read" : dd.status === "failed" ? "Couldn't read" : dd.status === "extracting" ? "Reading" : "Waiting"}</Pill>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-muted">{date(dd.created_at)}</td>
                  </tr>
                ))
              ) : (
                <Empty cols={4}>No documents uploaded.</Empty>
              )}
            </Table>
          </Panel>
        </div>

        <div className="flex min-w-0 flex-[1_1_22rem] flex-col gap-6">
          {ours.map((a) => (
            <section key={a.id} aria-label={`${a.school}: stopped on our side`} className="rounded-[14px] border border-stop/30 bg-stop/5 px-4 py-4">
              <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-stop">Stopped on our side</p>
              <h2 className="mt-1.5 text-[15.5px] font-semibold">
                {a.school}
                {a.host ? <span className="font-normal text-muted"> · {a.host}</span> : null}
              </h2>
              <p className="mt-1.5 text-[13.5px]">{a.note || "No note from the agents."}</p>
              <p className="mt-1.5 text-[12.5px] text-muted">
                {a.reason ? `${reasonLabel(a.reason)} · ` : ""}stopped {ago(a.updated)} · they see &ldquo;Ivyward is working on this school&apos;s application form&rdquo;
              </p>
              <Link href={href("portals", r, everyone)} className="tap mt-3 inline-flex min-h-9 items-center rounded-[9px] bg-ink px-3.5 text-[13px] font-medium text-on-ink">
                Open application form runs
              </Link>
            </section>
          ))}

          <div id="message" className="scroll-mt-6">
            <Panel title="Send a message" note="Lands in their notifications, marked important, and by email if ticked. Sent messages show in History.">
              <MessageUser userId={u.id} firstName={(u.name ?? "").split(/\s+/)[0] || null} apps={mine.slice(0, 60).map((a) => ({ id: a.id, label: `${a.school}${a.program ? `: ${a.program}` : ""}` }))} />
            </Panel>
          </div>

          <div id="credits" className="scroll-mt-6 grid gap-6">
            <Panel title="Give credits" note="A refund, a goodwill top-up, a partner or ambassador reward, or your own testing. Logged with your reason.">
              <GrantCredits userId={u.id} />
            </Panel>
            <Panel title="Credits in and out" note={`${u.credits} to use, ${u.held} set aside. Newest first.`} scroll="sm">
              <Table head={["When", "What", "Credits", "Left or state"]} min="26rem">
                {[...(grants ?? []).map((g) => ({ at: g.created_at as string, what: CREDIT_SOURCE[g.source as string] ?? (g.source as string), n: `+${g.amount}`, state: `${g.remaining} left${g.expires_at ? `, until ${date(g.expires_at as string)}` : ""}` })), ...(uses ?? []).map((x) => ({ at: x.created_at as string, what: CREDIT_USE[x.kind as string] ?? (x.kind as string), n: `-${x.amount}`, state: x.status === "held" ? "set aside" : "spent" }))]
                  .sort((a, b) => b.at.localeCompare(a.at))
                  .slice(0, 60)
                  .map((row, i) => (
                    <tr key={i}>
                      <td className="whitespace-nowrap px-4 py-2 text-muted">{date(row.at)}</td>
                      <td className="px-4 py-2">{row.what}</td>
                      <td className={`${td} ${row.n.startsWith("+") ? "text-go" : ""}`}>{row.n}</td>
                      <td className="px-4 py-2 text-muted">{row.state}</td>
                    </tr>
                  ))}
                {!(grants ?? []).length && !(uses ?? []).length ? <Empty cols={4}>No credits yet.</Empty> : null}
              </Table>
            </Panel>
          </div>

          <Suspense fallback={<Panel title="Payment attempts" note="Asking Bachs…"><p className="px-4 py-3 text-[13px] text-muted">Loading…</p></Panel>}>
            <PaymentAttempts userId={u.id} />
          </Suspense>

          {(jobs ?? []).length > 0 && (
            <Panel title="Open and failed jobs" note="As they stand now." scroll="sm">
              <ul className="divide-y divide-line">
                {(jobs ?? []).map((j, i) => (
                  <li key={i} className="px-4 py-2 text-[13px]">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-[12.5px]">
                        {j.agent}.{j.task}
                      </span>
                      <Pill tone={j.status === "failed" ? "stop" : undefined}>
                        {j.status === "queued" ? `due ${ago(j.run_at)}` : j.status}
                        {j.attempts ? `, ${j.attempts} tries` : ""}
                      </Pill>
                    </div>
                    {j.last_error && <p className="mt-1 break-words font-mono text-[11.5px] text-muted">{String(j.last_error).slice(0, 240)}</p>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {errGroups.length > 0 && (
            <Panel title="AI calls that failed" note={`In ${r.label}, grouped by cause.`} scroll="sm">
              <ErrorList groups={errGroups} />
            </Panel>
          )}

          <div id="account" className="scroll-mt-6">
            <Panel title="Account" note="Deactivating stops sign-in and the agents, and can be undone. Deleting is for good.">
              <div className="px-4 py-3">{u.admin ? <p className="text-[13px] text-muted">An admin account: change it in Supabase.</p> : <AccountActions userId={u.id} email={u.email} deactivated={u.deactivated} usersHref={href("users", r, everyone)} />}</div>
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---- submissions ----

export async function SubmissionsView({ range: r, everyone }: { range: Range; everyone: boolean }) {
  const d = await loadAdmin();
  const { users, apps, hidden } = scope(d, everyone);
  // the funnel follows the people who signed up in the period; the list, the applications submitted in it
  const cohort = (r.allTime ? users : users.filter((u) => inRange(u.joined, r))).map((u) => u.journey).sort((a, b) => b.signedUp.localeCompare(a.signedUp));
  const funnel = summarize(cohort);
  const done = apps.filter((a) => SUBMITTED.has(a.status) && (r.allTime || inRange(a.submittedAt, r))).sort((a, b) => (b.submittedAt ?? b.updated ?? "").localeCompare(a.submittedAt ?? a.updated ?? ""));
  const userMap = new Map(d.users.map((u) => [u.id, u]));
  return (
    <div className="space-y-4">
      <ScopeNote hidden={hidden} everyone={everyone} r={r} view="submissions" />
      <Kpis>
        <Stat label="Submitted in period" value={`${done.length}`} sub={`for ${new Set(done.map((a) => a.userId)).size} user${new Set(done.map((a) => a.userId)).size === 1 ? "" : "s"}`} tone={done.length ? "go" : undefined} />
        <Stat label="Sign-ups who submitted" value={`${funnel.submitted} of ${funnel.users}`} sub={r.allTime ? "all accounts" : `who joined in ${r.label}`} />
        <Stat label="Median time to submit" value={duration(funnel.medianToSubmitMs)} sub="from sign-up" />
        <Stat label="Within 24 hours" value={`${funnel.within24h}`} />
        <Stat label="Within 7 days" value={`${funnel.within7d}`} />
      </Kpis>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={`Submitted applications (${done.length})`} note={`Submitted in ${r.label}, newest first.`} scroll="md">
          <Table head={["School", "User", "Status", "Submitted"]} min="36rem">
            {done.length ? (
              done.map((a) => (
                <tr key={a.id}>
                  <td className="max-w-[16rem] px-4 py-2.5">
                    <span className="block truncate">{a.school}</span>
                    {a.program && <span className="block truncate text-[12px] text-muted">{a.program}</span>}
                  </td>
                  <td className="max-w-[12rem] truncate px-4 py-2.5 text-muted">{userMap.get(a.userId) ? <UserLink u={userMap.get(a.userId)!} r={r} everyone={everyone} /> : a.email}</td>
                  <td className="px-4 py-2.5">{STATUS_LABEL[a.status] ?? a.status}</td>
                  <td className="px-4 py-2.5 text-muted">{a.submittedAt ? stamp(a.submittedAt) : "date not recorded"}</td>
                </tr>
              ))
            ) : (
              <Empty cols={4}>No submissions in {r.label}.</Empty>
            )}
          </Table>
        </Panel>
        <Panel title="Where people stop" note={`Of the ${funnel.users} who ${r.allTime ? "signed up" : `joined in ${r.label}`}: how many reached each step, and how long it took (medians).`} scroll="md">
          <Table head={["Step", "Reached it", "From sign-up", "From the step before"]} min="34rem">
            {funnel.steps.map((x) => (
              <tr key={x.key}>
                <td className="px-4 py-2.5">{x.label}</td>
                <td className={td}>
                  {x.users} <span className="text-muted">({pct(x.users, funnel.users)})</span>
                  <Bar share={funnel.users ? x.users / funnel.users : 0} />
                </td>
                <td className={td}>{duration(x.medianFromSignupMs)}</td>
                <td className={td}>{duration(x.medianFromPreviousMs)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      </div>
      <Panel title={`Each user (${cohort.length})`} note="Time from sign-up to each step." scroll="lg">
        <Table head={["User", "Signed up", ...MILESTONES.map((m) => m.label)]} min="64rem">
          {cohort.length ? (
            cohort.map((j) => (
              <tr key={j.userId}>
                <td className="max-w-[14rem] truncate px-4 py-2.5">
                  <UserLink u={userMap.get(j.userId) ?? { id: j.userId, email: j.email }} r={r} everyone={everyone} />
                </td>
                <td className={td}>{date(j.signedUp)}</td>
                {MILESTONES.map((m) => (
                  <td key={m.key} className={`${td} ${m.key === "submitted" && j.at.submitted ? "font-medium text-go" : ""}`}>
                    {j.at[m.key] ? duration(Date.parse(j.at[m.key]!) - Date.parse(j.signedUp)) : <span className="text-muted">·</span>}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <Empty cols={2 + MILESTONES.length}>Nobody signed up in {r.label}.</Empty>
          )}
        </Table>
      </Panel>
    </div>
  );
}

// ---- portals ----

export async function PortalsView({ range: r, everyone }: { range: Range; everyone: boolean }) {
  const d = await loadAdmin();
  const { apps, hidden } = scope(d, everyone);
  // applications the agents worked on in the period (their last run fell in it)
  const worked = apps.filter((a) => (a.runner !== "idle" || SUBMITTED.has(a.status)) && (r.allTime || inRange(a.updated ?? a.submittedAt, r)));
  const bySchool = new Map<string, { school: string; host: string | null; total: number; submitted: number; stopped: number; running: number; reasons: Map<string, number>; last: string | null }>();
  for (const a of worked) {
    const row = bySchool.get(a.school) ?? { school: a.school, host: a.host, total: 0, submitted: 0, stopped: 0, running: 0, reasons: new Map(), last: null };
    row.total++;
    if (SUBMITTED.has(a.status) || a.runner === "submitted") row.submitted++;
    else if (a.runner === "needs_you" || a.runner === "failed") {
      row.stopped++;
      const why = a.reason ?? "other";
      row.reasons.set(why, (row.reasons.get(why) ?? 0) + 1);
    } else if (a.runner === "running" || a.runner === "ready") row.running++;
    row.host ??= a.host;
    if (a.updated && (!row.last || a.updated > row.last)) row.last = a.updated;
    bySchool.set(a.school, row);
  }
  const rows = [...bySchool.values()].sort((a, b) => (b.last ?? "").localeCompare(a.last ?? ""));
  const totals = rows.reduce((s, x) => ({ total: s.total + x.total, submitted: s.submitted + x.submitted, stopped: s.stopped + x.stopped, running: s.running + x.running }), { total: 0, submitted: 0, stopped: 0, running: 0 });
  const ids = [...worked].sort((a, b) => (b.updated ?? "").localeCompare(a.updated ?? "")).map((a) => a.id).slice(0, 150);
  const { data } = ids.length
    ? await admin().from("applications").select("id, user_id, runner_status, runner_note, portal_url, runner_state, runner_updated_at, programs(schools(name))").in("id", ids).order("runner_updated_at", { ascending: false })
    : { data: [] };
  const email = new Map(d.users.map((u) => [u.id, u as Who]));
  return (
    <div className="space-y-4">
      <ScopeNote hidden={hidden} everyone={everyone} r={r} view="portals" />
      <Kpis>
        <Stat label="Worked on" value={`${totals.total}`} sub={`at ${rows.length} school${rows.length === 1 ? "" : "s"} in ${r.label}`} />
        <Stat label="Submitted" value={`${totals.submitted}`} sub={`${pct(totals.submitted, totals.total)} of them`} tone={totals.submitted ? "go" : undefined} />
        <Stat label="Stopped" value={`${totals.stopped}`} sub="waiting on the applicant or failed" tone={totals.stopped ? "signal" : undefined} />
        <Stat label="In progress" value={`${totals.running}`} sub="running or queued" />
      </Kpis>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Panel title={`By school (${rows.length})`} note="Most recently worked on first." scroll="xl">
          <Table head={["School", "Apps", "Submitted", "Stopped", "Running", "Why they stopped", "Last run"]} min="46rem">
            {rows.length ? (
              rows.map((x) => (
                <tr key={x.school}>
                  <td className="max-w-[15rem] px-4 py-2.5">
                    <span className="block truncate">{x.school}</span>
                    <span className="block truncate font-mono text-[11.5px] text-muted">{x.host ?? "·"}</span>
                  </td>
                  <td className={td}>{x.total}</td>
                  <td className={`${td} ${x.submitted ? "font-medium text-go" : ""}`}>{x.submitted}</td>
                  <td className={`${td} ${x.stopped ? "text-signal" : ""}`}>{x.stopped}</td>
                  <td className={td}>{x.running}</td>
                  <td className="px-4 py-2.5 text-[12px] text-muted">{[...x.reasons.entries()].map(([why, n]) => `${reasonLabel(why)}${n > 1 ? ` ×${n}` : ""}`).join(", ") || "·"}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-muted">{ago(x.last)}</td>
                </tr>
              ))
            ) : (
              <Empty cols={7}>The agents didn&apos;t work on any application form in {r.label}.</Empty>
            )}
          </Table>
        </Panel>
        <Panel title="Each run" note="Newest first, latest 150. Open one for what the page said, the last steps and the raw page details." scroll="xl">
          <div className="p-3">
            <RunList rows={(data ?? []) as Record<string, unknown>[]} email={email} r={r} everyone={everyone} />
          </div>
        </Panel>
      </div>
    </div>
  );
}

// ---- costs ----

export async function CostsView({ range: r, everyone }: { range: Range; everyone: boolean }) {
  type Run = { user_id: string; agent: string; model: string; cost_usd: number | null; input_tokens: number | null; output_tokens: number | null; started_at: string };
  const [d, all] = await Promise.all([loadAdmin(), runsIn<Run>("user_id, agent, model, cost_usd, input_tokens, output_tokens, started_at", r)]);
  const { ids } = scope(d, everyone);
  // a call the api turned away (no credit, overloaded) never reached the model and cost nothing: count it apart
  const billedRun = (x: Run) => x.cost_usd != null || (x.input_tokens ?? 0) > 0;
  const runs = all.filter(billedRun);
  const refused = all.length - runs.length;
  const perDay = new Map<string, number>();
  for (const x of runs) perDay.set(x.started_at.slice(0, 10), (perDay.get(x.started_at.slice(0, 10)) ?? 0) + (Number(x.cost_usd) || 0));

  type Row = { cost: number; cat: Record<Category, number>; calls: number };
  const perUser = new Map<string, Row>();
  const perAgent = new Map<string, { cost: number; calls: number; inTok: number; outTok: number }>();
  for (const x of runs) {
    const c = Number(x.cost_usd) || 0;
    const u = perUser.get(x.user_id) ?? { cost: 0, cat: { research: 0, writing: 0, core: 0 }, calls: 0 };
    u.cost += c;
    u.cat[categoryOf(x.agent)] += c;
    u.calls++;
    perUser.set(x.user_id, u);
    const key = `${x.agent}|${x.model}`;
    const a = perAgent.get(key) ?? { cost: 0, calls: 0, inTok: 0, outTok: 0 };
    a.cost += c;
    a.calls++;
    a.inTok += x.input_tokens ?? 0;
    a.outTok += x.output_tokens ?? 0;
    perAgent.set(key, a);
  }
  const total = [...perUser.values()].reduce((s, u) => s + u.cost, 0);
  const real = [...perUser.entries()].filter(([id]) => !d.team.has(id)).reduce((s, [, u]) => s + u.cost, 0);
  const realUsers = d.users.filter((u) => !u.team).length;
  const agents = [...perAgent.entries()].sort((a, b) => b[1].cost - a[1].cost);
  const top = agents[0]?.[1].cost || 1;
  const days = r.allTime ? Math.max(1, perDay.size) : r.days;
  const shown = d.users.filter((u) => ids.has(u.id) || perUser.has(u.id)).filter((u) => everyone || !u.team || (perUser.get(u.id)?.cost ?? 0) > 0).filter((u) => perUser.has(u.id));

  return (
    <div className="space-y-4">
      <Kpis>
        <Stat label="AI cost" value={$(total)} sub={`${r.label}. Real users ${$(real)}, team and test ${$(total - real)}`} />
        <Stat label="Per day" value={$(total / days)} sub={r.allTime ? "over the days with spend" : `over ${days} day${days === 1 ? "" : "s"}`} />
        <Stat label="Per real user" value={$(real / Math.max(1, realUsers))} sub={`${realUsers} real account${realUsers === 1 ? "" : "s"}`} />
        <Stat label="Billed calls" value={k(runs.length)} sub={`${$(total / Math.max(1, runs.length))} each${refused ? `. ${k(refused)} turned away, not billed` : ""}`} />
        <Stat label="Most expensive agent" value={agents[0]?.[0].split("|")[0] ?? "none"} sub={agents[0] ? `${$(agents[0][1].cost)}, ${pct(agents[0][1].cost, total)} of spend` : undefined} />
      </Kpis>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Spend per day" note={`Billed calls, every account, ${r.label}.`}>
          <Daily values={perDay} label="AI spend" range={r} fmt={$} />
        </Panel>
        <Panel title="By agent and model" note="Every account." scroll="sm">
          <Table head={["Agent", "Model", "Calls", "Tokens in / out", "Cost", "Per call"]} min="40rem">
            {agents.length ? (
              agents.map(([key, a]) => {
                const [agent, model] = key.split("|");
                return (
                  <tr key={key}>
                    <td className="px-4 py-2.5 font-medium">{agent}</td>
                    <td className="px-4 py-2.5 font-mono text-[12px] text-muted">{model}</td>
                    <td className={td}>{k(a.calls)}</td>
                    <td className={td}>
                      {k(a.inTok)} / {k(a.outTok)}
                    </td>
                    <td className={td}>
                      {$(a.cost)}
                      <Bar share={a.cost / top} />
                    </td>
                    <td className={td}>{$(a.cost / Math.max(1, a.calls))}</td>
                  </tr>
                );
              })
            ) : (
              <Empty cols={6}>No billed calls in {r.label}.</Empty>
            )}
          </Table>
        </Panel>
      </div>
      <Panel title={`By user (${shown.length})`} note="Spend in the period. The budget is monthly (plan, paid submissions and any override)." scroll="lg">
        <Table head={["User", "Plan", "Spent", "Research", "Writing", "Core", "Calls"]} min="50rem">
          {shown.length ? (
            shown
              .map((u) => ({ u, row: perUser.get(u.id)! }))
              .sort((a, b) => b.row.cost - a.row.cost)
              .map(({ u, row }) => {
                const share = u.budget ? row.cost / u.budget : 0;
                return (
                  <tr key={u.id}>
                    <td className="max-w-[14rem] truncate px-4 py-2.5">
                      <UserLink u={u} r={r} everyone={everyone} />
                      {u.team && <span className="ml-2 text-[12px] text-muted">team</span>}
                    </td>
                    <td className="px-4 py-2.5 capitalize">{u.admin ? "staff" : u.plan}</td>
                    <td className={td}>
                      <span className={share > 0.9 ? "font-medium text-stop" : ""}>
                        {$(row.cost)} <span className="text-muted">of {$(u.budget)}/mo</span>
                      </span>
                      <Bar share={share} tone={share > 0.9 ? "stop" : undefined} />
                    </td>
                    {(["research", "writing", "core"] as const).map((c) => (
                      <td key={c} className={td}>
                        {$(row.cat[c])} <span className="text-muted">of {$(u.budget * CATEGORY_SHARE[c])}</span>
                      </td>
                    ))}
                    <td className={td}>{k(row.calls)}</td>
                  </tr>
                );
              })
          ) : (
            <Empty cols={7}>No spend in {r.label}.</Empty>
          )}
        </Table>
      </Panel>
    </div>
  );
}

// ---- growth ----

export async function GrowthView({ range: r, everyone }: { range: Range; everyone: boolean }) {
  const db = admin();
  const [d, alerts, { data: ambassadors }] = await Promise.all([
    loadAdmin(),
    db.from("alert_subscribers").select("id", { count: "exact", head: true }).not("confirmed_at", "is", null).is("unsubscribed_at", null),
    db.from("ambassador_applications").select("name, email, country, institution, audience, channels, created_at").gte("created_at", r.from).lte("created_at", r.to).order("created_at", { ascending: false }).limit(100),
  ]);
  const { users, hidden } = scope(d, everyone);
  const cohort = r.allTime ? users : users.filter((u) => inRange(u.joined, r));
  const paying = cohort.filter((u) => u.payments.length).length;
  // how each source converts, step by step, for the people who joined in the period
  const bySource = new Map<string, AdminUser[]>();
  for (const u of cohort) bySource.set(u.source, [...(bySource.get(u.source) ?? []), u]);
  const steps = ["profile", "shortlist", "signed", "submitted"] as const;
  const rows = [...bySource.entries()].sort((a, b) => b[1].length - a[1].length);
  // setup, screen by screen (review P5/G7): screens are recorded from the first one seen after this shipped, so only
  // accounts that joined since then are counted
  const { data: firstSeen } = await db.from("events").select("created_at").in("action", SETUP_ACTIONS).order("created_at", { ascending: true }).limit(1);
  const tracked = firstSeen?.[0]?.created_at as string | undefined;
  // an account opens setup straight after signing up: an hour's margin keeps the first recorded account in
  const trackedFrom = tracked ? new Date(Date.parse(tracked) - 3600_000).toISOString() : null;
  const setupCohort = trackedFrom ? cohort.filter((u) => Date.parse(u.joined) >= Date.parse(trackedFrom)) : [];
  const setupEvents = setupCohort.length
    ? await every<{ user_id: string; action: string }>((a, b) => db.from("events").select("user_id, action").in("action", SETUP_ACTIONS).gte("created_at", setupCohort.reduce((m, u) => (u.joined < m ? u.joined : m), setupCohort[0].joined)).order("id").range(a, b)).catch(() => [])
    : [];
  const setup = setupFunnel(setupCohort.map((u) => u.id), setupEvents);
  const waScreen = setup.rows.find((x) => x.key === "whatsapp");
  return (
    <div className="space-y-4">
      <ScopeNote hidden={hidden} everyone={everyone} r={r} view="growth" />
      <Kpis>
        <Stat label="Sign-ups" value={`${cohort.length}`} sub={`${users.length} accounts in all`} />
        <Stat label="By invite" value={`${cohort.filter((u) => u.invited).length}`} />
        <Stat label="Have an application" value={`${cohort.filter((u) => u.appCount).length}`} sub={`${pct(cohort.filter((u) => u.appCount).length, cohort.length)} of sign-ups`} />
        <Stat label="Submitted" value={`${cohort.filter((u) => u.submitted).length}`} sub={`${pct(cohort.filter((u) => u.submitted).length, cohort.length)} of sign-ups`} />
        <Stat label="Paying" value={`${paying}`} />
        <Stat label="Deadline alerts" value={alerts.error ? "n/a" : `${alerts.count ?? 0}`} sub="confirmed subscribers, now" />
      </Kpis>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-4">
          <Panel title="Sign-ups" note={r.label}>
            <Daily values={byDay(users.map((u) => u.joined))} label="Sign-ups" range={r} />
          </Panel>
          <Panel title="How each source converts" note={`Accounts that joined in ${r.label}, by first-touch source, and how many reached each step.`} scroll="md">
            <Table head={["Source", "Sign-ups", "Profile", "Shortlist", "Signed", "Submitted", "Paying"]} min="42rem">
              {rows.length ? (
                rows.map(([src, us]) => (
                  <tr key={src}>
                    <td className="px-4 py-2.5">{src}</td>
                    <td className={td}>{us.length}</td>
                    {steps.map((s) => {
                      const n = us.filter((u) => u.journey.at[s]).length;
                      return (
                        <td key={s} className={td}>
                          {n} <span className="text-muted">({pct(n, us.length)})</span>
                        </td>
                      );
                    })}
                    <td className={td}>{us.filter((u) => u.payments.length).length}</td>
                  </tr>
                ))
              ) : (
                <Empty cols={7}>No sign-ups in {r.label}.</Empty>
              )}
            </Table>
          </Panel>
          <Panel
            title="Setup, screen by screen"
            note={
              tracked
                ? `Accounts that joined in ${r.label}, counted from ${new Date(tracked).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })} when setup screens began to be recorded: how many saw each screen, and the last one before they stopped.`
                : "Setup screens are recorded from the next sign-up on."
            }
            scroll="md"
          >
            <Table head={["Screen", "Saw it", "Stopped here"]} min="20rem">
              {setup.accounts ? (
                <>
                  <tr>
                    <td className="px-4 py-2.5">Signed up</td>
                    <td className={td}>{setup.accounts}</td>
                    <td className={td}>
                      {setup.accounts - setup.opened} <span className="text-muted">never opened setup</span>
                    </td>
                  </tr>
                  {setup.rows.map((x) => (
                    <tr key={x.key} className={x.key === "whatsapp" || x.key === "linked" ? "bg-signal/5" : undefined}>
                      <td className="px-4 py-2.5">{x.label}</td>
                      <td className={td}>
                        {x.saw} <span className="text-muted">({pct(x.saw, setup.accounts)})</span>
                      </td>
                      <td className={td}>{x.key === "done" ? "" : <>{x.stoppedHere} <span className="text-muted">({pct(x.stoppedHere, setup.accounts)})</span></>}</td>
                    </tr>
                  ))}
                </>
              ) : (
                <Empty cols={3}>{tracked ? `No sign-ups in ${r.label} since setup screens began to be recorded.` : "Nothing recorded yet."}</Empty>
              )}
            </Table>
            {setup.accounts > 0 && (
              <p className="border-t border-line/70 px-4 py-3 text-[12.5px] text-muted">
                WhatsApp is required in setup (except where it&apos;s blocked). {waScreen?.stoppedHere ?? 0} of the {waScreen?.saw ?? 0} who reached its screen went no further.
                {setup.skipped ? ` ${setup.skipped} pressed Skip setup.` : ""}
              </p>
            )}
          </Panel>
        </div>
        <FeeDraw users={d.users} />
        <Panel title={`Ambassador applications (${(ambassadors ?? []).length})`} note={`Received in ${r.label}, newest first.`} scroll="xl">
          <ul className="divide-y divide-line text-[13.5px]">
            {(ambassadors ?? []).length ? (
              (ambassadors ?? []).map((a) => (
                <li key={a.email + a.created_at} className="px-4 py-2.5">
                  <p className="font-medium">
                    {a.name} <span className="font-normal text-muted">{a.email}</span>
                    <span className="ml-2 text-[12px] text-muted">{ago(a.created_at)}</span>
                  </p>
                  <p className="text-muted">{[a.country, a.institution].filter(Boolean).join(", ")}</p>
                  {a.audience && <p className="mt-0.5">{a.audience}</p>}
                  {a.channels && <p className="mt-0.5 break-all text-muted">{a.channels}</p>}
                </li>
              ))
            ) : (
              <li className="px-4 py-3 text-muted">None in this period.</li>
            )}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

// ---- learning ----

export async function LearningView() {
  // the rules' score is computed here and now; the models' scores are the last runs kept in events
  const sheet = sampleSheet();
  const rules = QUESTIONS.map((q) => scoreRules(q, sheet));
  const { data: runs } = await admin().from("events").select("context, created_at").eq("action", "eval.model").order("created_at", { ascending: false }).limit(10);
  type R = { tier: string; total: number; correct: number; wrong: number; asked_ok: number; filled_should_ask: number; left: number; detail: { id: string; stage: string; got?: string; ok: boolean }[] };
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
      <Panel title="Evals" note="Questions real application forms asked, answered for a made-up applicant. The rules run in every test; the model runs are kept here." scroll="xl">
        <div className="space-y-3 border-b border-line px-4 py-3 text-[13.5px]">
          <p>
            Rules: <b>{rules.filter((x) => PASS.includes(x.verdict)).length}</b> of {QUESTIONS.length} handled, {rules.filter((x) => x.verdict === "unresolved").length} left for the model,{" "}
            <b className={rules.some((x) => ["wrong", "filled_should_ask", "shown_should_hide"].includes(x.verdict)) ? "text-stop" : ""}>{rules.filter((x) => ["wrong", "filled_should_ask", "shown_should_hide"].includes(x.verdict)).length} harmful</b>.
          </p>
          <RunEval />
        </div>
        <ul className="divide-y divide-line">
          {(runs ?? []).map((e) => {
            const x = e.context as R;
            return (
              <li key={e.created_at} className="px-4 py-2.5 text-[12.5px]">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone={x.wrong || x.filled_should_ask ? "stop" : "go"}>{x.tier === "expert" ? "Opus" : "Sonnet"}</Pill>
                  <span>
                    {x.correct} right · {x.wrong} wrong · {x.filled_should_ask} filled that should be asked · {x.left} left to the applicant · {x.asked_ok} rightly asked (of {x.total})
                  </span>
                  <span className="text-muted">{ago(e.created_at)}</span>
                </div>
                {x.detail.some((dd) => !dd.ok) && (
                  <p className="mt-1 text-muted">
                    Missed: {x.detail.filter((dd) => !dd.ok).map((dd) => `${dd.id}${dd.got ? ` (${dd.got})` : ""}`).join(", ")}
                  </p>
                )}
              </li>
            );
          })}
          {!runs?.length && <li className="px-4 py-3 text-[13px] text-muted">No model runs yet.</li>}
        </ul>
      </Panel>
      <Panel title="Lessons" note="What the agents learned from stuck runs and edits. Portal notes apply at once; general lessons wait for your approval." scroll="xl">
        <div className="p-4">
          <LessonsAdmin {...await lessonData()} />
        </div>
      </Panel>
    </div>
  );
}

function RunList({ rows, email, r, everyone }: { rows: Record<string, unknown>[]; email: Map<string, Who>; r: Range; everyone: boolean }) {
  return (
    <div className="space-y-2">
      {rows.length === 0 && <p className="px-1 text-[13px] text-muted">No runs in this period.</p>}
      {rows.map((a) => {
        const st = (a.runner_state ?? {}) as {
          last_url?: string;
          reason?: string;
          steps?: number;
          totalSteps?: number;
          stuckRepeats?: number;
          navHistory?: string[];
          debug?: { title?: string; fields?: string[]; values?: string[]; buttons?: string[]; errors?: string[]; complaints?: string[]; unnamed?: string[]; captcha?: boolean; body?: string };
        };
        const dbg = st.debug;
        const p = a.programs as { schools?: { name?: string } } | null;
        const status = (a.runner_status as string) ?? "idle";
        const uid = a.user_id as string;
        return (
          <details key={a.id as string} className="group rounded-2xl border border-line bg-surface shadow-card">
            <summary className="grid cursor-pointer list-none gap-x-4 gap-y-1 px-4 py-3 marker:hidden sm:grid-cols-[minmax(0,14rem)_9rem_minmax(0,1fr)_6rem] sm:items-center">
              <span className="min-w-0">
                <span className="block truncate text-[14.5px] font-medium">{p?.schools?.name ?? "Unknown school"}</span>
                <span className="block truncate text-[12px] text-muted">{email.get(uid) ? whoText(email.get(uid)!) : "deleted account"}</span>
              </span>
              <span>
                <Pill tone={runnerTone(status)}>{RUNNER_LABEL[status] ?? status}</Pill>
              </span>
              <span className="line-clamp-2 text-[13px] text-muted">{a.runner_note as string}</span>
              <span className="text-[12px] text-muted sm:text-right">{ago(a.runner_updated_at as string)}</span>
            </summary>
            <div className="space-y-3 border-t border-line px-4 py-3 text-[12.5px]">
              <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                <div className="truncate">
                  <dt className="inline text-muted">Last page: </dt>
                  <dd className="inline break-all">{st.last_url ?? "none"}</dd>
                </div>
                <div>
                  <dt className="inline text-muted">Reason: </dt>
                  <dd className="inline">{st.reason ? reasonLabel(st.reason) : "none"}</dd>
                </div>
                <div>
                  <dt className="inline text-muted">Steps: </dt>
                  <dd className="inline">
                    {st.steps ?? 0} this run, {st.totalSteps ?? 0} in all{st.stuckRepeats ? `, stuck ${st.stuckRepeats}× on this page` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="inline text-muted">Applicant: </dt>
                  <dd className="inline">{email.get(uid) ? <UserLink u={email.get(uid)!} r={r} everyone={everyone} /> : "deleted account"}</dd>
                </div>
                {dbg?.title && (
                  <div className="truncate">
                    <dt className="inline text-muted">Page title: </dt>
                    <dd className="inline">{dbg.title}</dd>
                  </div>
                )}
              </dl>
              {dbg?.complaints?.length || dbg?.errors?.length ? <p className="text-stop">What the page said: {[...(dbg?.errors ?? []), ...(dbg?.complaints ?? [])].join(" / ")}</p> : null}
              {st.navHistory?.length ? (
                <ol className="list-decimal space-y-0.5 pl-5 text-muted">
                  {st.navHistory.slice(-8).map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ol>
              ) : null}
              {dbg && (
                <div className="space-y-1 rounded-xl bg-neutral-100 p-3 font-mono text-[11.5px] leading-relaxed dark:bg-neutral-900">
                  <p>fields: {(dbg.fields ?? []).join(" | ")}</p>
                  <p>values: {(dbg.values ?? []).join(" | ")}</p>
                  <p>buttons: {(dbg.buttons ?? []).join(" | ")}</p>
                  {dbg.unnamed?.length ? <p>buttons without text: {dbg.unnamed.join(" | ")}</p> : null}
                  <p>captcha: {String(dbg.captcha ?? false)}</p>
                  <p className="whitespace-pre-wrap">body: {dbg.body}</p>
                </div>
              )}
            </div>
          </details>
        );
      })}
    </div>
  );
}

// ---- errors ----

// one line per cause: the same error with different ids, urls or numbers is one problem
export function groupErrors(rows: { agent: string; error: string | null; started_at: string }[]) {
  const by = new Map<string, { sig: string; sample: string; agents: Set<string>; n: number; last: string }>();
  for (const r of rows) {
    const e = String(r.error ?? "");
    const sig = e
      .replace(/https?:\/\/\S+/g, "<url>")
      .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, "<id>")
      .replace(/req_[A-Za-z0-9]+/g, "<req>")
      .replace(/\d+/g, "#")
      .slice(0, 140);
    const g = by.get(sig) ?? { sig, sample: e.slice(0, 400), agents: new Set<string>(), n: 0, last: r.started_at };
    g.n++;
    g.agents.add(r.agent);
    if (r.started_at > g.last) g.last = r.started_at;
    by.set(sig, g);
  }
  return [...by.values()].sort((a, b) => b.last.localeCompare(a.last));
}

export function ErrorList({ groups }: { groups: ReturnType<typeof groupErrors> }) {
  return (
    <ul className="divide-y divide-line">
        {groups.length ? (
          groups.map((g) => (
            <li key={g.sig} className="px-4 py-2.5 text-[12.5px]">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone="stop">{k(g.n)}×</Pill>
                <span className="font-medium">{[...g.agents].join(", ")}</span>
                <span className="text-muted">last {ago(g.last)}</span>
              </div>
              <p className="mt-1 break-words font-mono text-[11.5px] text-muted">{g.sample}</p>
            </li>
          ))
        ) : (
          <li className="px-4 py-3 text-[13.5px] text-muted">None.</li>
        )}
    </ul>
  );
}

export async function lessonData() {
  const db = admin();
  const empty = { proposed: [], active: [], retired: [], personal: { users: 0, lessons: 0 } };
  const { data, error } = await db.from("lessons").select("id, scope, user_id, agent, task, topic, text, status, evidence, created_at, retired_reason").order("created_at", { ascending: false }).limit(1000);
  if (error) return empty;
  const rows = data ?? [];
  const global = rows.filter((l) => l.scope === "global");
  const runs = await runsSince<{ lesson_ids: string[] | null }>("lesson_ids", monthStartUTC());
  const uses = new Map<string, number>();
  for (const r of runs) for (const id of r.lesson_ids ?? []) uses.set(id, (uses.get(id) ?? 0) + 1);
  const withUses = (xs: typeof rows) => xs.map((l) => ({ ...l, uses: uses.get(l.id) ?? 0 }));
  const personal = rows.filter((l) => l.scope === "user" && l.status === "active");
  return {
    proposed: withUses(global.filter((l) => l.status === "proposed")),
    active: withUses(global.filter((l) => l.status === "active")),
    retired: withUses(global.filter((l) => l.status === "retired").slice(0, 10)),
    personal: { users: new Set(personal.map((l) => l.user_id)).size, lessons: personal.length },
  };
}

// ---- credit: who gets AI first, and the asks to pay ----

const TIER_LABEL: Record<Tier, string> = { paid: "Agents working (paid or holding a credit)", staff: "Staff and team", locked: "Free (no credit yet)" };

export function tierOfUser(u: AdminUser): Tier {
  return tierOf({ staff: u.admin || u.team, paid: u.payments.length > 0 || u.plan === "pro", credits: u.credits + u.held, signedWithFree: (u.apps.packet_approved ?? 0) > 0 && u.bonus > 0 });
}

export async function CreditView({ range: r, everyone }: { range: Range; everyone: boolean }) {
  const db = admin();
  const [d, policy, today, spendIn, waiting, nudgeEvents, grantsIn, usesIn, expiringSoon] = await Promise.all([
    loadAdmin(),
    creditPolicy(true),
    runsSince<{ user_id: string; cost_usd: number | null }>("user_id, cost_usd", dayStartUTC()),
    runsIn<{ user_id: string; cost_usd: number | null; started_at: string }>("user_id, cost_usd, started_at", r),
    every<{ user_id: string; last_error: string | null }>((a, b) => db.from("jobs").select("user_id, last_error").eq("status", "queued").like("last_error", "budget:%").range(a, b)),
    every<{ user_id: string; action: string; context: { angle?: string } | null; created_at: string }>((a, b) =>
      db.from("events").select("user_id, action, context, created_at").in("action", ["nudge.clicked", "nudge.emailed"]).gte("created_at", r.from).lte("created_at", r.to).range(a, b),
    ),
    // the credit wallet in the period: credits in by where they came from, credits used by what for
    every<{ user_id: string; source: string; amount: number }>((a, b) => db.from("credit_grants").select("user_id, source, amount").gte("created_at", r.from).lte("created_at", r.to).range(a, b)).catch(() => []),
    every<{ user_id: string; kind: string; amount: number; status: string }>((a, b) => db.from("credit_uses").select("user_id, kind, amount, status").neq("status", "released").gte("created_at", r.from).lte("created_at", r.to).range(a, b)).catch(() => []),
    every<{ user_id: string; remaining: number }>((a, b) => db.from("credit_grants").select("user_id, remaining").gt("remaining", 0).gt("expires_at", new Date().toISOString()).lte("expires_at", new Date(Date.now() + 7 * 86_400_000).toISOString()).range(a, b)).catch(() => []),
  ]);
  const { users } = scope(d, true);
  const tierBy = new Map(users.map((u) => [u.id, tierOfUser(u)]));
  const counted = (id: string) => everyone || !d.team.has(id);
  const creditsIn = new Map<string, number>();
  for (const g of grantsIn) if (counted(g.user_id)) creditsIn.set(g.source, (creditsIn.get(g.source) ?? 0) + Number(g.amount || 0));
  const creditsUsed = new Map<string, number>();
  for (const x of usesIn) if (counted(x.user_id)) creditsUsed.set(x.kind, (creditsUsed.get(x.kind) ?? 0) + Number(x.amount || 0));
  const sold = (creditsIn.get("pack") ?? 0) + (creditsIn.get("pro") ?? 0);
  const given = [...creditsIn.entries()].filter(([k]) => k !== "pack" && k !== "pro").reduce((a, [, n]) => a + n, 0);
  const usedTotal = [...creditsUsed.values()].reduce((a, n) => a + n, 0);
  const heldNow = users.filter((u) => counted(u.id)).reduce((a, u) => a + u.held, 0);
  const toUseNow = users.filter((u) => counted(u.id)).reduce((a, u) => a + u.credits, 0);
  const expiring = expiringSoon.filter((g) => counted(g.user_id)).reduce((a, g) => a + Number(g.remaining || 0), 0);
  const spentToday = today.reduce((a, x) => a + (Number(x.cost_usd) || 0), 0);
  const limit = policy.dailyLimitUsd;
  const state = !limit ? "No daily alert" : spentToday >= limit ? "Alert sent" : "Under the alert";
  const tone: Tone = !limit ? undefined : spentToday >= limit ? "signal" : "go";

  const shown = (id: string) => everyone || !d.team.has(id);
  const tiers: Tier[] = ["paid", "locked", "staff"];
  const rows = tiers.map((t) => {
    const ids = users.filter((u) => tierBy.get(u.id) === t && shown(u.id)).map((u) => u.id);
    const set = new Set(ids);
    const sum = (xs: { user_id: string; cost_usd: number | null }[]) => xs.filter((x) => set.has(x.user_id)).reduce((a, x) => a + (Number(x.cost_usd) || 0), 0);
    return { t, n: ids.length, range: sum(spendIn), today: sum(today) };
  });
  const totalRange = rows.reduce((a, x) => a + x.range, 0);

  const lockedWait = waiting.filter((j) => j.last_error?.startsWith("budget: the agents")).length;
  const ceilingWait = waiting.filter((j) => j.last_error?.startsWith("budget: this application is waiting")).length;
  const researchWait = waiting.filter((j) => j.last_error?.startsWith("budget: this month's programme research")).length;
  const freeAccounts = rows.find((x) => x.t === "locked")?.n ?? 0;

  const byAngle = new Map<string, { emailed: number; clicked: number }>();
  for (const e of nudgeEvents) {
    if (!shown(e.user_id)) continue;
    const a = e.context?.angle ?? "?";
    const v = byAngle.get(a) ?? { emailed: 0, clicked: 0 };
    if (e.action === "nudge.emailed") v.emailed++;
    else v.clicked++;
    byAngle.set(a, v);
  }
  const clickers = new Set(nudgeEvents.filter((e) => e.action === "nudge.clicked").map((e) => e.user_id));
  const paidAfter = users.filter((u) => clickers.has(u.id) && u.payments.some((p) => inRange(p.at, r))).length;

  return (
    <div className="space-y-4">
      <Kpis>
        <Stat label="AI spend today (UTC)" value={$(spentToday)} sub={limit ? `alert at ${$(limit)} · ${state}` : state} tone={tone} />
        <Stat label="Work waiting for a credit" value={String(lockedWait)} sub="free accounts" />
        <Stat label="Applications paused at the ceiling" value={String(ceilingWait)} sub={`over ${$(APPLICATION_CEILING_USD)} each, for you to check`} tone={ceilingWait ? "signal" : undefined} />
        <Stat label="Research stopped for the month" value={String(researchWait)} sub={`accounts past ${$(RESEARCH_MONTHLY_USD)}`} />
        <Stat label="Free accounts" value={String(freeAccounts)} sub="who the asks to pay go to" />
        <Stat label="Paid after an ask" value={String(paidAfter)} sub={`tapped one, then paid · ${r.label}`} tone={paidAfter ? "go" : undefined} />
      </Kpis>

      <Kpis>
        <Stat label={`Credits sold, ${r.label}`} value={String(sold)} sub={`packs ${creditsIn.get("pack") ?? 0}, Pro ${creditsIn.get("pro") ?? 0}`} />
        <Stat label={`Credits given, ${r.label}`} value={String(given)} sub={`invites ${creditsIn.get("invite") ?? 0}, groups ${creditsIn.get("group") ?? 0}, by the team ${creditsIn.get("grant") ?? 0}`} />
        <Stat label={`Credits used, ${r.label}`} value={String(usedTotal)} sub={`applications ${creditsUsed.get("application") ?? 0}, checks ${creditsUsed.get("check") ?? 0}, requests ${creditsUsed.get("request") ?? 0}`} />
        <Stat label="Credits to use now" value={String(toUseNow)} sub={`${heldNow} more set aside for applications in progress`} />
        <Stat label="Expiring in 7 days" value={String(expiring)} sub="unused credits from packs and Pro" tone={expiring ? "signal" : undefined} />
      </Kpis>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Accounts and AI spend by tier" note={`${r.label}; today is UTC. ${everyone ? "Every account." : "Team accounts left out except under Staff."}`}>
          <Table head={["Tier", "Accounts", "Spend in period", "Share", "Today"]} min="30rem">
            {rows.map((x) => (
              <tr key={x.t}>
                <td className="px-4 py-3">{TIER_LABEL[x.t]}</td>
                <td className={td}>{x.n}</td>
                <td className={td}>{$(x.range)}</td>
                <td className={td}>
                  {pct(x.range, totalRange)}
                  <Bar share={totalRange ? x.range / totalRange : 0} />
                </td>
                <td className={td}>{$(x.today)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
        <Panel title="Asks to pay" note={`Emails sent and taps on the dashboard card, by angle · ${r.label}`}>
          <Table head={["Angle", "Emails", "Taps"]} min="20rem">
            {byAngle.size ? (
              [...byAngle.entries()]
                .sort((a, b) => b[1].clicked - a[1].clicked || b[1].emailed - a[1].emailed)
                .map(([a, v]) => (
                  <tr key={a}>
                    <td className="px-4 py-3">{a}</td>
                    <td className={td}>{v.emailed}</td>
                    <td className={td}>{v.clicked}</td>
                  </tr>
                ))
            ) : (
              <Empty cols={3}>No asks sent or tapped in this period yet.</Empty>
            )}
          </Table>
        </Panel>
      </div>

      <CreditEditor initial={policy} defaults={DEFAULT_POLICY} />
    </div>
  );
}

// checkouts that never completed, as Bachs sees them: opened and left, declined (and why), or still open
async function PaymentAttempts({ userId }: { userId: string }) {
  const { mode, attempts } = await paymentAttempts(userId).catch((e: Error) => ({ mode: "off" as const, attempts: [], error: e.message }));
  return (
    <Panel title={`Payment attempts (${attempts.length})`} note={mode === "off" ? "Payments aren't switched on." : `Checkouts that didn't complete, from Bachs (${mode === "live" ? "live" : "SANDBOX: test payments only, real cards can't pay"}).`} scroll="sm">
      <Table head={["Started", "What", "Bachs status", "Payment", "Amount", "Why"]} min="40rem">
        {attempts.length ? (
          attempts.map((a) => (
            <tr key={a.ref}>
              <td className="px-4 py-3 text-muted">{a.at ? stamp(a.at) : "?"}</td>
              <td className={td}>{a.kind}</td>
              <td className={td}>{a.status}</td>
              <td className={td}>{a.payment}</td>
              <td className={td}>{a.amount}</td>
              <td className="px-4 py-3 text-[12.5px] text-muted">{a.detail.join(" · ") || "no reason given"}</td>
            </tr>
          ))
        ) : (
          <Empty cols={6}>No unfinished checkouts.</Empty>
        )}
      </Table>
    </Panel>
  );
}

// the monthly fee draw (marketing plan): two application fees a month go to winners from this list. counted: friends
// who joined through the person's link and finished setup this calendar month (UTC).
function FeeDraw({ users }: { users: AdminUser[] }) {
  const now = new Date();
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const byId = new Map(users.map((u) => [u.id, u]));
  const count = new Map<string, number>();
  for (const u of users) if (u.referredBy && u.setupRewardedAt && u.setupRewardedAt >= month) count.set(u.referredBy, (count.get(u.referredBy) ?? 0) + 1);
  const top = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20);
  const label = now.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <Panel title={`Fee draw: top inviters, ${label}`} note="Friends who joined through each link and finished setup this month. Two application fees a month go to winners from this list." scroll="xl">
      <ul className="divide-y divide-line text-[13.5px]">
        {top.length ? (
          top.map(([id, n], i) => {
            const u = byId.get(id);
            return (
              <li key={id} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                <span>
                  <span className="mr-2 tabular-nums text-muted">{i + 1}.</span>
                  {u?.name ?? u?.email ?? id} {u?.name && <span className="text-muted">{u.email}</span>}
                </span>
                <span className="tabular-nums font-medium">{n}</span>
              </li>
            );
          })
        ) : (
          <li className="px-4 py-3 text-muted">No friends have finished setup through an invite this month yet.</li>
        )}
      </ul>
    </Panel>
  );
}
