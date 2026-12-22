import Link from "next/link";
import { every } from "@/lib/paging";
import { admin } from "@/lib/supabase/admin";
import { runsSince } from "@/lib/runs";
import { creditPolicy } from "@/lib/credit";
import { APPLICATION_CEILING_USD, dayStartUTC } from "@/lib/credit-rules";
import { ourSide } from "@/lib/portal-progress";
import { MILESTONES } from "@/lib/first-submission";
import { SUBMITTED, loadAdmin, scope, type Payment } from "./data";
import { href, inRange, type Range } from "./range";
import { headline } from "./sections";
import { $, ago, eventLabel, health, money, reasonLabel, recentEvents, runsIn, whoText, linkCls } from "./views";
import { AttentionList, Box, HealthTiles, TrendStat, type Group, type Item, type Tile } from "./parts";

// the console's home (founder's redesign, 7 dec 2026): what's broken and what waits on the operator first, then the
// period's numbers. the attention list is live whatever the period; the numbers follow the period picker.

const DAY = 86_400_000;
const PER_DAY = Number(process.env.FUNDING_RECHECKS_PER_DAY ?? 2500);
// sign-ups AI assistants sent (founder's target, 26 nov 2026: 5,000 a week): their own sites, and the Ivyward app
// inside them (utm_source=ai-app, app/mcp)
const AI = /chatgpt|openai|perplexity|gemini|bard|copilot|claude|deepseek|meta\.ai|grok|ai-app/i;
const TARGET = 5000;
const FUNNEL = ["profile", "shortlist", "signed", "submitted", "admitted"] as const;

// the period before this one, as long as it
function before(r: Range): Range {
  const len = Date.parse(r.to) - Date.parse(r.from);
  const to = new Date(Date.parse(r.from) - 1).toISOString();
  return { ...r, key: "before", from: new Date(Date.parse(r.from) - len - 1).toISOString(), to };
}
const beforeLabel = (r: Range) => (r.key === "today" ? "yesterday" : r.key === "7d" ? "the week before" : "the period before");

// seven slices of the period, for the small trend bars
function slices(r: Range, dates: { at: string; n?: number }[]): number[] | undefined {
  if (r.allTime) return undefined;
  const from = Date.parse(r.from);
  const step = (Date.parse(r.to) - from) / 7;
  const out = Array<number>(7).fill(0);
  for (const d of dates) {
    const i = Math.floor((Date.parse(d.at) - from) / step);
    if (i >= 0 && i < 7) out[i] += d.n ?? 1;
  }
  return out;
}

function delta(now: number, then: number, r: Range, fmt = (n: number) => String(n)) {
  if (now === then) return { text: `Same as ${beforeLabel(r)}`, tone: undefined };
  const up = now > then;
  return { text: `${up ? "+" : "−"}${fmt(Math.abs(now - then))} on ${beforeLabel(r)}`, tone: up ? ("go" as const) : ("signal" as const) };
}

export async function HomeView({ range: r, everyone }: { range: Range; everyone: boolean }) {
  const db = admin();
  const dayAgo = new Date(Date.now() - DAY).toISOString();
  const prev = before(r);
  // every row, not the first 1,000 (lib/paging)
  const all = async <T,>(page: Parameters<typeof every<T>>[0]) => ({ data: await every<T>(page).catch(() => [] as T[]) });
  const [h, d, runs, prevRuns, today, policy, { data: failedJobs }, { data: admits }, { data: mailFails }, waits, review, lessons, wa, waSent, rechecked] = await Promise.all([
    health(),
    loadAdmin(),
    runsIn<{ user_id: string; cost_usd: number | null; started_at: string }>("user_id, cost_usd, started_at", r),
    r.allTime ? Promise.resolve([]) : runsIn<{ user_id: string; cost_usd: number | null; started_at: string }>("user_id, cost_usd, started_at", prev),
    runsSince<{ cost_usd: number | null }>("cost_usd", dayStartUTC()),
    creditPolicy(true).catch(() => null),
    all<{ user_id: string; agent: string; task: string; last_error: string | null }>((a, b) => db.from("jobs").select("user_id, agent, task, last_error").eq("status", "failed").gte("finished_at", dayAgo).order("id").range(a, b)),
    // the number Ivyward runs by: admissions backed by the school's email or the letter (agents/admission)
    all<{ user_id: string; value: number | null; observed_at: string }>((a, b) => db.from("outcomes").select("user_id, value, observed_at").eq("label", "admission_verified").order("id").range(a, b)),
    // gmail connections that failed (any account: a setup problem hits everyone)
    db.from("events").select("user_id, context, created_at").eq("action", "mail.connect_failed").gte("created_at", dayAgo).order("created_at", { ascending: false }).limit(200),
    all<{ user_id: string; last_error: string | null }>((a, b) => db.from("jobs").select("user_id, last_error").eq("status", "queued").like("last_error", "budget: this application is waiting%").order("id").range(a, b)),
    // the funding catalog's records waiting for a person (none until migration 0042: the count errors, read as zero)
    db.from("funding_opportunities").select("id", { count: "exact", head: true }).eq("review_state", "needs_review").not("source_id", "is", null),
    db.from("lessons").select("id", { count: "exact", head: true }).eq("scope", "global").eq("status", "proposed"),
    db.from("whatsapp_contacts").select("user_id", { count: "exact", head: true }).eq("status", "active"),
    db.from("events").select("id", { count: "exact", head: true }).eq("action", "whatsapp.sent").gte("created_at", new Date(Date.now() - 7 * DAY).toISOString()),
    db.from("jobs").select("id", { count: "exact", head: true }).eq("agent", "funding").eq("task", "recheck").eq("status", "done").gte("finished_at", dayStartUTC()),
  ]);
  const { users, ids, apps, payments } = scope(d, everyone);
  const feed = await recentEvents([...ids], r, 8);
  const userMap = new Map(d.users.map((u) => [u.id, u]));
  const appMap = new Map(d.apps.map((a) => [a.id, a]));
  const within = (iso: string | null, ms: number) => !!iso && Date.now() - Date.parse(iso) < ms;
  const go = (view: string, extra: Record<string, string> = {}) => href(view, r, everyone, extra);
  const workerStale = !h.lastLock || Date.now() - Date.parse(h.lastLock) > 20 * 60_000;
  const catalogLoaded = !review.error;

  // ---- what needs the operator ----
  const broken: Item[] = [];
  const waiting: Item[] = [];
  const look: Item[] = [];
  if (h.credit) broken.push({ title: "The agents can’t work: Anthropic credit is empty", detail: `Nothing has run since ${ago(h.lastOk)}; ${h.queued} job${h.queued === 1 ? "" : "s"} waiting. Top up at console.anthropic.com and the worker picks up within minutes.`, href: go("system"), action: "Open system" });
  else if (h.pausedUntil) broken.push({ title: "AI calls are paused", detail: `Until ${new Date(h.pausedUntil).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC. Queued work waits and carries on after.`, href: go("switches"), action: "See why" });
  if (mailFails?.length) {
    const why = String((mailFails[0].context as { error?: string } | null)?.error ?? "");
    const setup = /permission|api key|unauthori[sz]ed|403|401|auth config/i.test(why);
    const who = new Set(mailFails.map((m) => m.user_id)).size;
    broken.push({
      title: setup ? "Gmail can’t connect for anyone" : `Gmail connection failed ${mailFails.length} time${mailFails.length === 1 ? "" : "s"} today`,
      detail: `${who} ${who === 1 ? "person" : "people"} in 24 hours. ${setup ? "A setup problem: " : "Latest: "}${why.slice(0, 200)}`,
      href: go("system"),
      action: "See the error",
    });
  }
  if (workerStale && h.queued) broken.push({ title: "The job worker has stopped", detail: h.lastLock ? `No job picked up for ${ago(h.lastLock).replace(" ago", "")}, with ${h.queued} due.` : `It has never picked up a job, and ${h.queued} are due.`, href: go("system"), action: "Open the queue" });
  const myFailed = (failedJobs ?? []).filter((j) => everyone || ids.has(j.user_id));
  if (myFailed.length) {
    const kinds = new Map<string, number>();
    for (const j of myFailed) kinds.set(`${j.agent}.${j.task}`, (kinds.get(`${j.agent}.${j.task}`) ?? 0) + 1);
    broken.push({ title: `${myFailed.length} job${myFailed.length === 1 ? "" : "s"} failed in the last 24 hours`, detail: [...kinds.entries()].sort((a, b) => b[1] - a[1]).map(([kk, n]) => `${kk}${n > 1 ? ` ×${n}` : ""}`).join(", "), href: go("failures"), action: "Open failures" });
  }
  const stopped = apps.filter((a) => a.runner === "needs_you" || a.runner === "failed");
  // stops on our side: the applicant only sees "Ivyward is working on this school's portal", so each is ours to fix
  const ours = stopped.filter((a) => ourSide({ status: a.status, runnerStatus: a.runner, reason: a.reason === "failed" ? null : a.reason, note: a.note }));
  for (const a of ours.slice(0, 5)) {
    const u = userMap.get(a.userId);
    broken.push({ title: `${a.school}: stopped on our side${u ? ` for ${u.name || u.email}` : ""}`, detail: `${a.reason ? `${reasonLabel(a.reason)}. ` : ""}${a.note.slice(0, 200)}`, href: go("user", { id: a.userId }), action: "Open the run" });
  }
  if (ours.length > 5) broken.push({ title: `${ours.length - 5} more stopped on our side`, href: go("portals"), action: "See them all" });

  if (waits.data?.length) {
    const n = waits.data.filter((j) => everyone || ids.has(j.user_id)).length;
    if (n) waiting.push({ title: `${n} application${n === 1 ? "" : "s"} paused at the $${APPLICATION_CEILING_USD} ceiling`, detail: "Each has used more AI than an application should. Check them in Money before they carry on.", href: go("credit"), action: "Review" });
  }
  if (review.count) waiting.push({ title: `${review.count.toLocaleString()} funding record${review.count === 1 ? "" : "s"} need a person`, detail: "Students don’t see them until someone checks them against the award’s page.", href: go("funding-review"), action: "Open the queue" });
  if (lessons.count) waiting.push({ title: `${lessons.count} lesson${lessons.count === 1 ? "" : "s"} waiting for approval`, detail: "What the agents learned from stuck runs and edits, for everyone. Portal notes already apply.", href: go("learning"), action: "Approve or reject" });

  const theirs = stopped.filter((a) => !ours.includes(a));
  if (theirs.length) {
    const reasons = new Map<string, number>();
    for (const a of theirs) reasons.set(a.reason ?? "other", (reasons.get(a.reason ?? "other") ?? 0) + 1);
    const who = new Set(theirs.map((a) => a.userId)).size;
    look.push({ title: `${theirs.length} application${theirs.length === 1 ? "" : "s"} waiting on ${who === 1 ? "the applicant" : `${who} applicants`}`, detail: [...reasons.entries()].sort((a, b) => b[1] - a[1]).map(([x, n]) => `${reasonLabel(x)} ${n}`).join(", "), href: go("portals"), action: "See them" });
  }
  const fresh = users.filter((x) => within(x.joined, 2 * DAY));
  if (fresh.length) {
    const from = new Map<string, number>();
    for (const u of fresh) from.set(u.source, (from.get(u.source) ?? 0) + 1);
    look.push({ title: `${fresh.length} new sign-up${fresh.length === 1 ? "" : "s"} in two days`, detail: [...from.entries()].sort((a, b) => b[1] - a[1]).map(([s, n]) => `${n} from ${s}`).join(", "), href: go("users", { range: "7d" }), action: "See them" });
  }
  const quiet = users.filter((u) => !u.submitted && !within(u.lastActive, 3 * DAY) && !within(u.joined, 2 * DAY));
  if (quiet.length) look.push({ title: `${quiet.length} ${quiet.length === 1 ? "person has" : "people have"} gone quiet`, detail: `No activity for three days or more, all before a submission. Longest: ${whoText([...quiet].sort((a, b) => (a.lastActive ?? a.joined).localeCompare(b.lastActive ?? b.joined))[0])}.`, href: go("users"), action: "Message them" });
  const groups: Group[] = [
    { label: "Broken", tone: "stop", items: broken },
    { label: "Waiting on you", tone: "signal", items: waiting },
    { label: "Worth a look", tone: undefined, items: look },
  ];

  // ---- health ----
  const spentToday = today.reduce((s, x) => s + (Number(x.cost_usd) || 0), 0);
  const limit = policy?.dailyLimitUsd ?? 0;
  const tiles: Tile[] = [
    { label: "AI provider", value: h.credit ? `Out of credit since ${ago(h.lastOk)}` : h.pausedUntil ? "Paused" : h.lastOk ? `Working · last answer ${ago(h.lastOk)}` : "Working · no calls yet", tone: h.credit || h.pausedUntil ? "stop" : "go", href: go("system") },
    { label: "Job worker", value: workerStale && h.queued ? (h.lastLock ? `Stopped ${ago(h.lastLock)}` : "Never picked up a job") : h.queued ? `${h.queued} due · oldest ${ago(h.oldestQueued).replace(" ago", "")}` : "Nothing due", tone: workerStale && h.queued ? "stop" : workerStale ? "signal" : "go", href: go("system") },
    { label: "Gmail", value: mailFails?.length ? "New connections failing" : `${h.gmail} connected`, tone: mailFails?.length ? "stop" : h.gmail ? "go" : "signal", href: go("email") },
    { label: "WhatsApp", value: wa.error ? "Not set up" : `${wa.count ?? 0} linked · ${waSent.count ?? 0} sent this week`, tone: wa.error ? undefined : "go", href: go("email") },
    { label: "Funding rechecks", value: catalogLoaded ? `${(rechecked.count ?? 0).toLocaleString()} of ${PER_DAY.toLocaleString()} today` : "Catalog not loaded yet", tone: catalogLoaded ? "go" : undefined, href: go("funding") },
    { label: "AI spend today", value: limit ? `${$(spentToday)} of the ${$(limit)} alert` : `${$(spentToday)} · no daily alert`, tone: limit && spentToday >= limit ? "signal" : "go", href: go("costs") },
  ];

  // ---- the period's numbers ----
  const mine = (admits ?? []).filter((a) => everyone || ids.has(a.user_id as string));
  const admitted = mine.filter((a) => inRange(a.observed_at as string, r));
  const admittedBefore = mine.filter((a) => inRange(a.observed_at as string, prev));
  const joined = users.filter((u) => inRange(u.joined, r));
  const joinedBefore = users.filter((u) => inRange(u.joined, prev));
  const submitted = apps.filter((a) => SUBMITTED.has(a.status) && inRange(a.submittedAt, r));
  const submittedBefore = apps.filter((a) => SUBMITTED.has(a.status) && inRange(a.submittedAt, prev));
  const active = users.filter((u) => inRange(u.lastActive, r));
  const pays = payments.filter((p) => inRange(p.at, r));
  const cost = (xs: { user_id: string; cost_usd: number | null }[]) => xs.filter((x) => everyone || ids.has(x.user_id)).reduce((s, x) => s + (Number(x.cost_usd) || 0), 0);
  const spent = cost(runs);
  const spentBefore = cost(prevRuns);
  const dA = delta(new Set(admitted.map((a) => a.user_id)).size, new Set(admittedBefore.map((a) => a.user_id)).size, r);
  const dS = delta(submitted.length, submittedBefore.length, r);
  const dJ = delta(joined.length, joinedBefore.length, r);
  const dC = delta(Math.round(spent), Math.round(spentBefore), r, (n) => `$${n}`);
  const payers = new Set(pays.map((p: Payment) => p.userId)).size;

  // where the period's sign-ups got to
  const cohort = r.allTime ? users : joined;
  const steps = [{ label: "Signed up", n: cohort.length }, ...FUNNEL.map((key) => ({ label: MILESTONES.find((m) => m.key === key)!.label, n: cohort.filter((u) => u.journey.at[key]).length }))];
  let drop = { at: "", lost: 0 };
  for (let i = 1; i < steps.length; i++) if (steps[i - 1].n - steps[i].n > drop.lost) drop = { at: `${steps[i - 1].label.toLowerCase()} → ${steps[i].label.toLowerCase()}`, lost: steps[i - 1].n - steps[i].n };

  // AI assistants this week (Monday on)
  const monday = new Date();
  monday.setUTCHours(0, 0, 0, 0);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const aiWeek = users.filter((u) => AI.test(u.source) && Date.parse(u.joined) >= monday.getTime());
  const aiBy = new Map<string, number>();
  for (const u of aiWeek) aiBy.set(u.source, (aiBy.get(u.source) ?? 0) + 1);

  const now = new Date();
  const allWell = !h.credit && !h.pausedUntil && !(workerStale && h.queued) && !mailFails?.length;

  return (
    <div className="space-y-6">
      <div className="min-w-0">
        <p className="text-[13px] text-muted">
          {now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })} · {everyone ? "every account" : "real users"} · {r.label}
        </p>
        <h1 className="mt-1.5 font-serif text-[32px] font-medium leading-[1.12] tracking-[-0.01em] sm:text-[40px]">{headline(broken.length, waiting.length)}</h1>
        <p className="mt-2 text-[14px] text-muted">
          {allWell ? "Everything else is running. " : ""}Updated {now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC.
        </p>
      </div>

      <HealthTiles items={tiles} />

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_36rem] flex-col gap-6">
          <Box title="Needs you now" note={`Live, whatever the period · ${broken.length + waiting.length + look.length} item${broken.length + waiting.length + look.length === 1 ? "" : "s"}`} className="pb-1">
            <AttentionList groups={groups} empty="Nothing needs you right now." />
          </Box>
            <Box title="Latest" action={<Link href={go("users")} className={linkCls}>Everyone</Link>}>
              <ul className="pb-1">
                {feed.length ? (
                  feed.map((e, i) => {
                    const u = userMap.get(e.user_id);
                    const app = e.application_id ? appMap.get(e.application_id) : undefined;
                    return (
                      <li key={i} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2.5 border-t border-line/70 px-4 py-2.5">
                        <span className="text-[12.5px] tabular-nums text-muted">{ago(e.created_at).replace(" ago", "")}</span>
                        <span className="min-w-0">
                          <span className="block text-[13.5px]">{eventLabel(e.action)}</span>
                          <span className="block truncate text-[12.5px] text-muted">
                            {u ? (
                              <Link href={go("user", { id: u.id })} className="hover:underline">
                                {u.name || u.email}
                              </Link>
                            ) : (
                              "deleted account"
                            )}
                            {app ? ` · ${app.school}` : ""}
                          </span>
                        </span>
                      </li>
                    );
                  })
                ) : (
                  <li className="border-t border-line/70 px-4 py-3 text-[13px] text-muted">Nothing in this period.</li>
                )}
              </ul>
            </Box>
        </div>

        <div className="flex min-w-0 flex-[1_1_22rem] flex-col gap-6">
          <Box title="At a glance" note={r.label}>
            <dl className="grid grid-cols-2 gap-3 px-4 pb-4 pt-1">
              <TrendStat label="Admitted" value={String(new Set(admitted.map((a) => a.user_id)).size)} sub={r.allTime ? `${mine.filter((a) => Number(a.value) > 0).length} with funding` : dA.text} tone={r.allTime ? undefined : dA.tone} bars={slices(r, admitted.map((a) => ({ at: a.observed_at as string })))} />
              <TrendStat label="Submitted" value={String(submitted.length)} sub={r.allTime ? `for ${new Set(submitted.map((a) => a.userId)).size} people` : dS.text} tone={r.allTime ? undefined : dS.tone} bars={slices(r, submitted.map((a) => ({ at: a.submittedAt! })))} />
              <TrendStat label="New accounts" value={String(joined.length)} sub={r.allTime ? `${users.length} in all` : dJ.text} tone={r.allTime ? undefined : dJ.tone} bars={slices(r, joined.map((u) => ({ at: u.joined })))} />
              <TrendStat label="Active people" value={String(active.length)} sub="signed in or did something" bars={slices(r, active.map((u) => ({ at: u.lastActive! })))} />
              <TrendStat label="Revenue" value={pays.length ? money(pays) : "0"} sub={`${payers} paying ${payers === 1 ? "person" : "people"}`} bars={slices(r, pays.map((p) => ({ at: p.at, n: p.amount ?? 0 })))} />
              <TrendStat label="AI cost" value={$(spent)} sub={r.allTime ? `${$(spent / Math.max(1, users.length))} per account` : dC.text} bars={slices(r, runs.filter((x) => everyone || ids.has(x.user_id)).map((x) => ({ at: x.started_at, n: Number(x.cost_usd) || 0 })))} />
            </dl>
          </Box>

          <Box title="Where people stop" note={r.allTime ? "every account" : `the ${cohort.length} who joined`}>
            <div className="px-4 pb-4 pt-1">
              {steps.map((s) => (
                <div key={s.label} className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_2.5rem] items-center gap-2.5 py-1.5 text-[13px]">
                  <span className="truncate">{s.label}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
                    <span className="block h-full rounded-full bg-foreground" style={{ width: `${cohort.length ? (s.n / cohort.length) * 100 : 0}%` }} />
                  </span>
                  <span className="text-right font-medium tabular-nums">{s.n}</span>
                </div>
              ))}
              {drop.lost ? (
                <p className="mt-2 text-[12.5px] text-signal">
                  Biggest drop: {drop.at} ({drop.lost} {drop.lost === 1 ? "person" : "people"}).
                </p>
              ) : null}
            </div>
          </Box>

          <Box title="Sign-ups from AI assistants" note="this week">
            <div className="px-4 pb-4 pt-1">
              <p className="text-[13px] text-muted">
                <b className="text-foreground">{aiWeek.length.toLocaleString()}</b> this week · target {TARGET.toLocaleString()} a week
              </p>
              <div role="img" aria-label={`${aiWeek.length} of ${TARGET}`} className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
                <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (aiWeek.length / TARGET) * 100)}%` }} />
              </div>
              {aiBy.size ? (
                <p className="mt-2.5 text-[12.5px] text-muted">
                  {[...aiBy.entries()]
                    .sort((a, b) => b[1] - a[1])
                    .map(([s, n]) => `${s} ${n}`)
                    .join(" · ")}
                </p>
              ) : null}
            </div>
          </Box>

        </div>
      </div>
    </div>
  );
}
