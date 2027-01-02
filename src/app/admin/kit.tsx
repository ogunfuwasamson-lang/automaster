import Link from "next/link";
import type { ReactNode } from "react";
import { admin } from "@/lib/supabase/admin";
import { runsSince } from "@/lib/runs";
import { monthStartUTC } from "@/lib/pricing";
import { type AdminApp, type AdminUser, type Payment } from "./data";
import { DOC_KINDS } from "@/lib/doc-kinds";
import { href, type Range } from "./range";

// the staff console's shared pieces: panels, tables, bars, number and date wording, and who and what a row is about

export const $ = (n: number) => `$${n.toFixed(2)}`;
export const k = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n.toLocaleString());
export const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "0%");
const th = "px-4 py-2.5 text-left text-[12.5px] font-medium text-muted";
export const td = "px-4 py-3 tabular-nums";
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

export function Bar({ share, tone }: { share: number; tone?: Tone }) {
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
export const DOC_SHORT: Record<string, string> = { cv: "CV", transcript: "Transcript", degree_certificate: "Degree", test_score: "Test score", passport: "Passport", reference_letter: "Reference", old_essay: "Old essay", award: "Award", portfolio: "Portfolio", financial: "Financial", other: "Other" };
export const docLabel = (k: string) => DOC_LABEL[k] ?? k.replace(/_/g, " ");
export function DocKinds({ kinds }: { kinds: Record<string, number> }) {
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
  "runner.account_created": "Agents created an account on a school's site",
  "runner.account_made": "Applicant made their account on a school's site",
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
  "profile.answered": "Answered a profile question",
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
