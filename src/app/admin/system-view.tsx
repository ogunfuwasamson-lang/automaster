import Link from "next/link";
import { admin } from "@/lib/supabase/admin";
import { runsSince } from "@/lib/runs";
import { creditPolicy } from "@/lib/credit";
import { history } from "@/lib/broadcast";
import { LessonsWaiting } from "@/components/learning/lessons-admin";
import { MoveSwitchPanel } from "./move-switches";
import { AiPause } from "./ai-pause";
import { every } from "./data";
import { href, type Range } from "./range";
import { $, Empty, ErrorList, Panel, Pill, Table, ago, groupErrors, health, k, lessonData, linkCls } from "./kit";
import { Box, HealthTiles, PageTitle, type Tile } from "./parts";
import { groupPassFailures, passName, type PassRow } from "@/lib/pass-failures";
import { REKEY_STATUS_KEY, rekeySummary, type RekeyStatus } from "@/lib/rekey";
import { answerReport } from "@/lib/answer-reports";

// agents and system (founder's redesign, 7 dec 2026): is everything running, what failed, what's queued, what the
// AI costs, the switches, and email and WhatsApp, on one screen; Failures and Switches hold the full lists.

const DAY = 86_400_000;
const td = "px-4 py-2.5 tabular-nums";

type Open = { agent: string; task: string; status: string; run_at: string };

// the queue by kind of job: how many wait, how many are due (their start time has passed), the oldest due, running
function byKind(open: Open[]) {
  const by = new Map<string, { queued: number; due: number; running: number; oldest: string | null }>();
  const now = new Date().toISOString();
  for (const j of open) {
    const key = `${j.agent}.${j.task}`;
    const row = by.get(key) ?? { queued: 0, due: 0, running: 0, oldest: null };
    if (j.status === "running") row.running++;
    else {
      row.queued++;
      if (j.run_at <= now) {
        row.due++;
        if (!row.oldest || j.run_at < row.oldest) row.oldest = j.run_at;
      }
    }
    by.set(key, row);
  }
  return [...by.entries()].sort((a, b) => b[1].due - a[1].due || b[1].running - a[1].running || b[1].queued - a[1].queued);
}

function QueueTable({ rows }: { rows: ReturnType<typeof byKind> }) {
  return (
    <Table head={["Job", "Waiting", "Due now", "Oldest due", "Running"]} min="30rem">
      {rows.length ? (
        rows.map(([key, row]) => (
          <tr key={key}>
            <td className="px-4 py-2.5 font-mono text-[12.5px]">{key}</td>
            <td className={td}>{row.queued}</td>
            <td className={`${td} ${row.due ? "font-medium text-signal" : ""}`}>{row.due}</td>
            <td className="whitespace-nowrap px-4 py-2.5 text-muted">{row.oldest ? ago(row.oldest) : "·"}</td>
            <td className={td}>{row.running}</td>
          </tr>
        ))
      ) : (
        <Empty cols={5}>The queue is empty.</Empty>
      )}
    </Table>
  );
}

export async function SystemHome({ range: r, everyone }: { range: Range; everyone: boolean }) {
  const db = admin();
  const dayAgo = new Date(Date.now() - DAY).toISOString();
  const since = new Date(new Date(Date.now() - 13 * DAY).toISOString().slice(0, 10) + "T00:00:00.000Z").toISOString();
  const { moveSwitches } = await import("@/lib/move-switches");
  const [h, tripped, failed, open, lessons, runs, policy, switches, mailFails, wa, waSent, past, passRows, rekeyRow, reported] = await Promise.all([
    health(),
    db.from("billing_settings").select("value").eq("key", "ai_tripped_at").maybeSingle(),
    every<{ agent: string; task: string; last_error: string | null; finished_at: string }>((a, b) => db.from("jobs").select("agent, task, last_error, finished_at").eq("status", "failed").gte("finished_at", dayAgo).order("finished_at", { ascending: false }).range(a, b), 5_000),
    every<Open>((a, b) => db.from("jobs").select("agent, task, status, run_at").in("status", ["queued", "running"]).order("id").range(a, b)),
    lessonData().then((x) => x.proposed),
    runsSince<{ agent: string; model: string | null; cost_usd: number | null; started_at: string }>("agent, model, cost_usd, started_at", since),
    creditPolicy(true).catch(() => null),
    moveSwitches(true).catch(() => null),
    db.from("events").select("id", { count: "exact", head: true }).eq("action", "mail.connect_failed").gte("created_at", dayAgo),
    db.from("whatsapp_contacts").select("user_id", { count: "exact", head: true }).eq("status", "active"),
    db.from("events").select("id", { count: "exact", head: true }).eq("action", "whatsapp.sent").gte("created_at", new Date(Date.now() - 7 * DAY).toISOString()),
    history(1).catch(() => []),
    // scheduled passes that failed (lib/caught, review R6): one row per pass and hour, so a day is a few dozen at most
    db.from("task_failures").select("task, hour, count, last_message, last_at").gte("hour", dayAgo).order("hour", { ascending: false }).limit(1000),
    // the re-key pass's last count (lib/rekey, review S8)
    db.from("billing_settings").select("value").eq("key", REKEY_STATUS_KEY).maybeSingle(),
    // answers people said were offensive, unsafe or wrong, on the website and in the apps
    db.from("events").select("id, created_at, user_id, context").eq("action", "answer.reported").gte("created_at", new Date(Date.now() - 90 * DAY).toISOString()).order("created_at", { ascending: false }).limit(20),
  ]);
  const go = (view: string) => href(view, r, everyone);
  const passes = groupPassFailures((passRows.data ?? []) as PassRow[]);
  const keys = rekeySummary(((): RekeyStatus | null => {
    try {
      return rekeyRow.data?.value ? (JSON.parse(rekeyRow.data.value as string) as RekeyStatus) : null;
    } catch {
      return null;
    }
  })());
  const workerStale = !h.lastLock || Date.now() - Date.parse(h.lastLock) > 20 * 60_000;
  const trippedAt = (tripped.data?.value as string | undefined) || null;
  const queue = byKind(open);
  const due = queue.reduce((s, [, x]) => s + x.due, 0);
  const waitingLater = queue.reduce((s, [, x]) => s + x.queued, 0) - due;
  const causes = groupErrors(failed.map((j) => ({ agent: `${j.agent}.${j.task}`, error: j.last_error, started_at: j.finished_at })));

  // spend: today, the last 14 days, and today's by agent
  const todayKey = new Date().toISOString().slice(0, 10);
  const perDay = new Map<string, number>();
  const perAgent = new Map<string, { cost: number; models: Set<string> }>();
  for (const x of runs) {
    const c = Number(x.cost_usd) || 0;
    const dkey = x.started_at.slice(0, 10);
    perDay.set(dkey, (perDay.get(dkey) ?? 0) + c);
    if (dkey === todayKey) {
      const a = perAgent.get(x.agent) ?? { cost: 0, models: new Set<string>() };
      a.cost += c;
      if (x.model) a.models.add(x.model.replace(/^claude-/, "").replace(/-\d.*$/, ""));
      perAgent.set(x.agent, a);
    }
  }
  const days = Array.from({ length: 14 }, (_, i) => new Date(Date.parse(since) + i * DAY).toISOString().slice(0, 10));
  const top = Math.max(0.01, ...days.map((dd) => perDay.get(dd) ?? 0));
  const spentToday = perDay.get(todayKey) ?? 0;
  const spent14 = days.reduce((s, dd) => s + (perDay.get(dd) ?? 0), 0);
  const limit = policy?.dailyLimitUsd ?? 0;
  const agents = [...perAgent.entries()].sort((a, b) => b[1].cost - a[1].cost);

  const problems = [
    h.credit ? "Anthropic credit is empty" : h.pausedUntil ? "AI calls are paused" : null,
    workerStale && h.queued ? "the job worker has stopped" : null,
    mailFails.count ? "Gmail connections are failing" : null,
    failed.length ? `${failed.length} job${failed.length === 1 ? "" : "s"} failed today` : null,
    passes.length ? `${passes.length === 1 ? "a scheduled pass" : `${passes.length} scheduled passes`} failed today` : null,
  ].filter(Boolean) as string[];
  const tiles: Tile[] = [
    { label: "AI provider", value: h.credit ? `Out of credit since ${ago(h.lastOk)}` : h.pausedUntil ? "Paused" : h.lastOk ? `Working · last answer ${ago(h.lastOk)}` : "Working · no calls yet", tone: h.credit || h.pausedUntil ? "stop" : "go" },
    { label: "Circuit breaker", value: h.pausedUntil ? `Open until ${new Date(h.pausedUntil).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC` : trippedAt ? `Closed · last tripped ${ago(trippedAt)}` : "Closed · never tripped", tone: h.pausedUntil ? "stop" : "go" },
    { label: "Job worker", value: h.lastLock ? `Picked up a job ${ago(h.lastLock)}` : "Never picked up a job", tone: workerStale && h.queued ? "stop" : workerStale ? "signal" : "go" },
    { label: "Queue", value: due ? `${due} due · oldest ${ago(h.oldestQueued).replace(" ago", "")}` : `Nothing due${waitingLater > 0 ? ` · ${k(waitingLater)} later` : ""}`, tone: workerStale && due ? "stop" : "go" },
    { label: "Gmail", value: mailFails.count ? `${mailFails.count} failed connection${mailFails.count === 1 ? "" : "s"} today` : `${h.gmail} connected`, tone: mailFails.count ? "stop" : h.gmail ? "go" : "signal" },
    { label: "WhatsApp", value: wa.error ? "Not set up" : `${wa.count ?? 0} linked · ${waSent.count ?? 0} sent this week`, tone: wa.error ? undefined : "go" },
    { label: "Encryption", value: keys.text, tone: keys.tone, title: keys.detail },
  ];

  return (
    <div className="space-y-6">
      <PageTitle title="Agents and system" sub={problems.length ? `${problems.length === 1 ? "One problem needs" : `${problems.length} problems need`} you: ${problems.join(", ")}.` : "Running. Nothing needs you."}>
        <AiPause pausedUntil={h.pausedUntil} />
      </PageTitle>

      <HealthTiles items={tiles} />

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_36rem] flex-col gap-6">
          <Box title="Failures, by cause" note="last 24 hours" action={<Link href={go("failures")} className={linkCls}>All failures</Link>}>
            <ul className="pb-1">
              {causes.length ? (
                causes.slice(0, 6).map((g) => (
                  <li key={g.sig} className="flex items-start gap-3 border-t border-line/70 px-4 py-3">
                    <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-stop" />
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[14px] font-semibold">{(g.sample.split("\n")[0] || "No error text").slice(0, 140)}</p>
                      <p className="mt-0.5 text-[12.5px] text-muted">
                        {[...g.agents].join(", ")} · {g.n}× · last {ago(g.last)}
                      </p>
                    </div>
                  </li>
                ))
              ) : (
                <li className="border-t border-line/70 px-4 py-3 text-[13.5px] text-muted">No job failed in the last 24 hours.</li>
              )}
            </ul>
          </Box>

          <Box title="Scheduled passes that failed" note="last 24 hours · digests, sweeps, reminders" action={<Link href={go("failures")} className={linkCls}>All failures</Link>}>
            <ul className="pb-1">
              {passes.length ? (
                passes.slice(0, 6).map((p) => (
                  <li key={p.task} className="flex items-start gap-3 border-t border-line/70 px-4 py-3">
                    <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-stop" />
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[14px] font-semibold">{passName(p.task)}</p>
                      <p className="mt-0.5 break-words text-[12.5px] text-muted">
                        {p.n}× · last {ago(p.last)}
                        {p.message ? ` · ${p.message.split("\n")[0].slice(0, 160)}` : ""}
                      </p>
                    </div>
                  </li>
                ))
              ) : (
                <li className="border-t border-line/70 px-4 py-3 text-[13.5px] text-muted">No scheduled pass failed in the last 24 hours.</li>
              )}
            </ul>
          </Box>

          <Box title="Job queue" note={`${due} due now · ${k(Math.max(0, waitingLater))} later`}>
            <div className="border-t border-line/70">
              <QueueTable rows={queue.slice(0, 12)} />
            </div>
          </Box>

          <Box title="Lessons waiting for you" note="application form notes apply at once; these wait for approval" action={<Link href={go("learning")} className={linkCls}>All lessons</Link>}>
            <div className="border-t border-line/70">{lessons.length ? <LessonsWaiting proposed={lessons.slice(0, 3)} /> : <p className="px-4 py-3 text-[13.5px] text-muted">Nothing waiting.</p>}</div>
          </Box>

          <Box title="Answers people reported" note="last 90 days, newest first">
            <ul className="max-h-[28rem] overflow-y-auto border-t border-line/70">
              {(reported.data ?? []).length ? (
                (reported.data ?? []).map(answerReport).map((x) => (
                  <li key={x.id} className="border-b border-line/70 px-4 py-3 text-[13.5px] last:border-b-0">
                    <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="font-medium">{x.why}</span>
                      <span className="text-[12px] text-muted">
                        {x.where} · {ago(x.at)} · <Link href={href("user", r, everyone, { id: x.person })} className={linkCls}>Their page</Link>
                      </span>
                    </p>
                    {x.note && <p className="mt-1">They say: {x.note}</p>}
                    {x.text && <p className="mt-1 whitespace-pre-wrap text-muted">{x.text}</p>}
                  </li>
                ))
              ) : (
                <li className="px-4 py-3 text-[13.5px] text-muted">None.</li>
              )}
            </ul>
          </Box>
        </div>

        <div className="flex min-w-0 flex-[1_1_22rem] flex-col gap-6">
          <Box title="AI spend" action={<Link href={go("costs")} className={linkCls}>AI costs</Link>}>
            <div className="px-4 pb-4 pt-1">
              <p className="font-serif text-[30px] leading-none tabular-nums">
                {$(spentToday)} <span className="font-sans text-[13px] text-muted">{limit ? `today, of the ${$(limit)} alert` : "today"}</span>
              </p>
              <div role="img" aria-label={`AI spend, last 14 days: ${$(spent14)}`} className="mb-1 mt-3 flex h-14 items-end gap-1">
                {days.map((dd) => {
                  const v = perDay.get(dd) ?? 0;
                  return <span key={dd} title={`${dd}: ${$(v)}`} className={`flex-1 rounded-sm ${dd === todayKey ? "bg-foreground" : v ? "bg-neutral-300 dark:bg-neutral-700" : "bg-neutral-200 dark:bg-neutral-800"}`} style={{ height: `${v ? Math.max(8, (v / top) * 100) : 6}%` }} />;
                })}
              </div>
              <p className="text-[12.5px] text-muted">Last 14 days: {$(spent14)}</p>
              <ul className="mt-3">
                {agents.length ? (
                  agents.slice(0, 6).map(([name, a]) => (
                    <li key={name} className="grid grid-cols-[minmax(0,1fr)_4.5rem] gap-2 border-t border-line/70 py-2 text-[13.5px]">
                      <span className="min-w-0">
                        <span className="block capitalize">{name}</span>
                        <span className="block truncate text-[12px] text-muted">{[...a.models].join(", ") || "·"}</span>
                      </span>
                      <span className="text-right font-medium tabular-nums">{$(a.cost)}</span>
                    </li>
                  ))
                ) : (
                  <li className="border-t border-line/70 py-2 text-[13px] text-muted">No calls today yet.</li>
                )}
              </ul>
            </div>
          </Box>

          <Box title="Switches" note="off stops new work of that kind" action={<Link href={go("switches")} className={linkCls}>All</Link>}>
            <div className="border-t border-line/70">{switches ? <MoveSwitchPanel initial={switches} /> : <p className="px-4 py-3 text-[13px] text-muted">Couldn&apos;t read the switches.</p>}</div>
          </Box>

          <Box title="Email and WhatsApp" action={<Link href={go("email")} className={linkCls}>Open</Link>}>
            <dl className="px-4 pb-3 pt-1 text-[13.5px]">
              {[
                ["Gmail connections", `${h.gmail} working`, ""],
                ["Gmail failures today", String(mailFails.count ?? 0), mailFails.count ? "text-stop" : ""],
                ["WhatsApp linked", wa.error ? "not set up" : String(wa.count ?? 0), ""],
                ["WhatsApp sent this week", String(waSent.count ?? 0), ""],
                ["Last email to a group", past[0] ? `${past[0].sent} sent ${ago(past[0].at)}` : "none yet", ""],
              ].map(([label, value, cls]) => (
                <div key={label} className="flex justify-between gap-3 border-t border-line/70 py-2">
                  <dt className="text-muted">{label}</dt>
                  <dd className={`text-right font-medium ${cls}`}>{value}</dd>
                </div>
              ))}
            </dl>
          </Box>
        </div>
      </div>
    </div>
  );
}

// every failed job and AI call in the period, grouped by cause
export async function FailuresView({ range: r }: { range: Range }) {
  const db = admin();
  const [failedRuns, failedJobs, passRows] = await Promise.all([
    every<{ agent: string; error: string | null; started_at: string }>((a, b) => db.from("agent_runs").select("agent, error, started_at").eq("status", "failed").gte("started_at", r.from).lte("started_at", r.to).order("started_at", { ascending: false }).range(a, b), 20_000),
    every<{ agent: string; task: string; last_error: string | null; finished_at: string }>((a, b) => db.from("jobs").select("agent, task, last_error, finished_at").eq("status", "failed").gte("finished_at", r.from).lte("finished_at", r.to).order("finished_at", { ascending: false }).range(a, b), 5_000),
    // failed scheduled passes (lib/caught, review R6); before migration 0045 the table is missing: none to show
    every<PassRow>((a, b) => db.from("task_failures").select("task, hour, count, last_message, last_at").gte("hour", r.from).lte("hour", r.to).order("hour", { ascending: false }).order("task").range(a, b)).catch(() => [] as PassRow[]),
  ]);
  const jobErrors = groupErrors(failedJobs.map((j) => ({ agent: `${j.agent}.${j.task}`, error: j.last_error, started_at: j.finished_at })));
  const passes = groupPassFailures(passRows).map((p) => ({ sig: p.task, sample: p.message, agents: new Set([passName(p.task)]), n: p.n, last: p.last }));
  const passTotal = passes.reduce((s, p) => s + p.n, 0);
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Panel title={`Failed jobs (${k(failedJobs.length)})`} note={`In ${r.label}, grouped by cause, newest first.`} scroll="xl">
        <ErrorList groups={jobErrors} />
      </Panel>
      <Panel title={`Failed AI calls (${k(failedRuns.length)})`} note={`In ${r.label}, grouped by cause, newest first.`} scroll="xl">
        <ErrorList groups={groupErrors(failedRuns)} />
      </Panel>
      <Panel title={`Failed scheduled passes (${k(passTotal)})`} note={`In ${r.label}: the worker's digests, sweeps and reminders, by pass, with the last error.`} scroll="xl">
        <ErrorList groups={passes} />
      </Panel>
    </div>
  );
}

// what the operator can turn off: every AI call, each part of the work after an admission, and the Monid wallet
export async function SwitchesView() {
  const { moveSwitches } = await import("@/lib/move-switches");
  const { walletBalance, monidReady } = await import("@/lib/monid");
  const [h, switches, wallet] = await Promise.all([health(), moveSwitches(true).catch(() => null), walletBalance().catch(() => null)]);
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <div className="grid content-start gap-6">
        <Panel title="All AI calls" note="Pausing stops every agent's model calls; queued work waits and carries on after. The circuit breaker uses the same pause when the provider refuses calls.">
          <div className="space-y-2 px-4 py-4 text-[13.5px]">
            <p>
              {h.credit ? <Pill tone="stop">Out of credit</Pill> : h.pausedUntil ? <Pill tone="stop">Paused</Pill> : <Pill tone="go">Running</Pill>} <span className="text-muted">Last answer {ago(h.lastOk)}.</span>
            </p>
            <AiPause pausedUntil={h.pausedUntil} />
          </div>
        </Panel>
        <Panel title="Monid (travel and city data)" note="Flights, stays, cars, events and places. Paid per call from the Monid wallet.">
          <div className="space-y-1 px-4 py-3 text-[13px]">
            {!monidReady() ? (
              <p className="text-muted">MONID_API_KEY isn&apos;t set: applicants get search links instead of live prices. Create a key at app.monid.ai (Access, API keys) and add it to the environment.</p>
            ) : wallet ? (
              <p>
                Balance <span className="font-semibold tabular-nums">${wallet.balance.toFixed(2)}</span>
                {wallet.held ? <span className="text-muted"> · ${wallet.held.toFixed(2)} held for runs in progress</span> : null}
                {wallet.balance < 2 ? <span className="block text-signal">Low: top up at app.monid.ai so searches don&apos;t stop.</span> : null}
              </p>
            ) : (
              <p className="text-signal">The key is set but Monid didn&apos;t answer: check the key and its scopes.</p>
            )}
          </div>
        </Panel>
      </div>
      <Panel title="After an admission" note="Each part of the move's work. Off stops new work of that kind; nothing already sent is undone.">
        {switches ? <MoveSwitchPanel initial={switches} /> : <p className="px-4 py-3 text-[13px] text-muted">Couldn&apos;t read the switches.</p>}
      </Panel>
    </div>
  );
}
