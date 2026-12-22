import { NextResponse, after, type NextRequest } from "next/server";
import { drain } from "@/lib/jobs";
import { sendDue } from "@/lib/outbox";
import { scheduleDigests } from "@/lib/digest";
import { sweepWhatsApp } from "@/lib/whatsapp-server";
import { scheduleInbox } from "@/lib/inbox";
import { scheduleWeekly } from "@/lib/weekly";
import { refreshPrices } from "@/lib/fx";
import { fundingUrls, programmeUrls, publicUrls, schoolUrls, submitIndexNow } from "@/lib/indexnow";
import { sendMonthlyAlerts } from "@/lib/deadline-alerts";
import { sweepOrphans, sweepResumable } from "@/lib/requeue";
import { admin } from "@/lib/supabase/admin";
import { enqueue } from "@/lib/queue";
import { SITE } from "@/lib/site";
import { aiPausedUntil, ensureAiWorks } from "@/lib/ai-health";
import { autoPrepare, startShortlist } from "@/lib/kickoff";
import { markReadyForReview, nudgeReviews, nudgeWaiting } from "@/lib/review-ready";
import { sendPayNudges } from "@/lib/nudge";
import { warnIfCreditLow } from "@/lib/credit";
import { askToConnect, syncDueCalendars } from "@/lib/calendar-sync";
import { scheduleMoveDaily } from "@/lib/move-sweep";
import { cronAuthorized } from "@/lib/cron-auth";
import { kick } from "@/lib/kick";
import { sweepRetention } from "@/lib/retention";
import { renewWatches } from "@/lib/gmail-push";
import { extraDrains } from "@/lib/inbox-cadence";
import { dueKey, type Task } from "@/lib/worker-schedule";
import { caught } from "@/lib/caught";
import { rekey } from "@/lib/rekey";
import { MAIL_AGENT, REPORT_AGENT, mailDrainNeeded } from "@/lib/mail-batch";

export const runtime = "nodejs";
export const maxDuration = 300;

// hit by supabase pg_cron every minute (see README) and by the vercel daily cron as a backstop.
async function handle(req: NextRequest) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // one clock reading for the whole run: a slow step no longer pushes the later ones out of their minute (review R2)
  const now = new Date();
  // every recurring check runs every 5 minutes: inbox, digests (sent once a day; idempotency keys stop
  // duplicates) and the sweep that restarts applications a profile change could unblock
  const tick = now.getUTCMinutes() % 5 === 0;
  // the hourly and daily tasks (lib/worker-schedule): each runs on the first call at or after its time in its period
  // a failure in any pass below is logged by name and counted (lib/caught, review R6); the others still run
  const due = await scheduled(now).catch(caught("schedule", (() => Promise.resolve(false)) as (task: Task) => Promise<boolean>));
  const digests = tick ? await scheduleDigests().catch(caught("digests", 0)) : 0;
  if (tick) await scheduleInbox(now).catch(caught("inbox", 0));
  if (tick) await scheduleWeekly().catch(caught("weekly", 0));
  if (await due("prices")) await refreshPrices().catch(caught("prices", null));
  if (tick) await sweepResumable().catch(caught("resumable", 0));
  if (tick) await sweepOrphans().catch(caught("orphans", 0));
  // the school directory's first announcement to IndexNow: once, then only new or re-checked pages daily
  if (tick) await announceSchoolsOnce().catch(caught("announceSchools", null));
  // once: applicants whose shortlist finished before auto-prepare existed get their nearest deadlines started too
  if (tick) await autoPrepareBackfillOnce().catch(caught("autoPrepareBackfill", null));
  // once: the free tier now covers accounts made before it (founder, 21 nov 2026): tell the locked ones how to unlock
  if (tick) await freeTierNoticeOnce().catch(caught("freeTierNotice", null));
  // applications waiting on the applicant's sign-off with a deadline inside a week: remind them (once per step)
  if (tick) await nudgeReviews().catch(caught("nudgeReviews", 0));
  if (await due("nudgeWaiting")) await nudgeWaiting().catch(caught("nudgeWaiting", 0));
  // one message when something needs an applicant who has gone quiet (lib/whatsapp-server)
  if (await due("whatsapp")) await sweepWhatsApp().catch(caught("whatsapp", null));
  if (await due("payNudges")) await sendPayNudges().catch(caught("payNudges", 0));
  if (await due("creditWarning")) await warnIfCreditLow().catch(caught("creditWarning", false));
  // creator pilot pay (lib/creators): award first packs, the bonus, and release what has cleared its hold
  if (await due("creatorPilot")) await creatorPilotTick().catch(caught("creatorPilot", null));
  // once: people the old flow left behind (essays finished but never handed over; setup left before the shortlist)
  if (tick) await handoffBackfillOnce().catch(caught("handoffBackfill", null));
  // once: the shortlist for applicants whose setup named no field (their degree's subject is searched instead)
  if (tick) await shortlistBackfillOnce().catch(caught("shortlistBackfill", null));
  if (await due("indexnow")) {
    const since = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
    const none: string[] = [];
    await submitIndexNow(publicUrls(since)).catch(caught("indexnow", null));
    await submitIndexNow(await schoolUrls(since).catch(caught("indexnow", none))).catch(caught("indexnow", null));
    await submitIndexNow(await programmeUrls().catch(caught("indexnow", none))).catch(caught("indexnow", null));
    await submitIndexNow(await fundingUrls(since).catch(caught("indexnow", none))).catch(caught("indexnow", null));
  }
  // scholarship deadline alerts: the 1st of each month from 08:00 UTC, in batches until everyone has theirs
  if (tick && now.getUTCDate() === 1 && now.getUTCHours() >= 8) await sendMonthlyAlerts(60).catch(caught("monthlyAlerts", null));
  // the planner's pass for everyone near or after an admission: decisions that are due, replies to offers, the
  // move's reminders and the work whose time has come (agents/planner daily)
  if (await due("moveDaily")) await scheduleMoveDaily().catch(caught("moveDaily", 0));
  if (await due("learning")) await scheduleLearning(now).catch(caught("learning", null));
  if (await due("library")) await scheduleLibrary(now).catch(caught("library", null));
  if (await due("fundingRecheck")) await scheduleFundingRecheck(now).catch(caught("fundingRecheck", null));
  if (await due("thousandUsers")) await thousandUsersOnce().catch(caught("thousandUsers", null));
  if (await due("retention")) await sweepRetention(now).catch(caught("retention", null));
  if (await due("gmailWatch")) await renewWatches(now).catch(caught("gmailWatch", null));
  if (await due("rekey")) await rekey(300, now).catch(caught("rekey", null));
  // google calendars: each connected applicant's deadlines and school events, once an hour (a twelfth each tick).
  // no AI involved, so this keeps going while agent work is paused. runs after the response.
  if (tick) after(() => syncDueCalendars().then(() => undefined, caught("calendarSync", undefined)));
  // applicants with deadlines and no calendar get the one-time ask, at 9am their time
  if (await due("calendarAsk")) await askToConnect().catch(caught("calendarAsk", 0));
  // the morning digests and reminders have their own drain: a hundred a minute (lib/mail-batch, review Capacity). no
  // AI writes them, so they go before the AI check below and keep going while agent work is paused
  const mailDue = await kickDrain(MAIL_AGENT).catch(caught("mailDrain", 0));
  // the AI provider refused calls for an account reason (credit, key): hold the queue instead of failing it
  // (a pause that ran out is checked with one small call before any job starts)
  await ensureAiWorks().catch(caught("aiCheck", null));
  const pausedUntil = await aiPausedUntil().catch(caught("aiCheck", 0));
  if (pausedUntil > Date.now()) {
    const mail = await sendDue().catch(caught("outbox", [] as unknown[]));
    return NextResponse.json({ ran: 0, aiPausedUntil: new Date(pausedUntil).toISOString(), mail: mail.length, digests, mailDue });
  }
  const [results, mail] = await Promise.all([drain(`vercel-${process.env.VERCEL_REGION ?? "local"}`, 5), sendDue().catch(caught("outbox", [] as unknown[]))]);
  // more due than one drain takes (inbox checks, a busy morning): a few more drains in parallel, each its own function
  // (api/worker/drain), up to WORKER_FANOUT (review R4, dec 2026)
  const { count: backlog } = await admin().from("jobs").select("id", { count: "exact", head: true }).not("agent", "in", `(runner,${MAIL_AGENT},${REPORT_AGENT})`).eq("status", "queued").lte("run_at", new Date().toISOString());
  const extra = extraDrains(backlog ?? 0, Number(process.env.WORKER_FANOUT ?? 4));
  if (extra) after(() => Promise.all(Array.from({ length: extra }, () => kick("/api/worker/drain"))).then(() => undefined));
  // the Monday reports: a drain of their own too, but written by a model, so only while AI works
  await kickDrain(REPORT_AGENT).catch(caught("reportDrain", 0));
  // portal work runs in its own function (it ships chromium). poke it when some is due: up to 3 in parallel.
  const { count } = await admin().from("jobs").select("id", { count: "exact", head: true }).eq("agent", "runner").eq("status", "queued").lte("run_at", new Date().toISOString());
  if (count) {
    after(() => Promise.all(Array.from({ length: Math.min(count, 3) }, () => kick("/api/runner/work"))).then(() => undefined));
  }
  return NextResponse.json({ ran: results.length, results, mail: mail.length, digests, runner: count ?? 0, drains: extra, mailDue });
}

// start a queue's own drain when some of it is due and less than a batch is already being sent. returns how many are due
async function kickDrain(agent: typeof MAIL_AGENT | typeof REPORT_AGENT): Promise<number> {
  const jobs = () => admin().from("jobs").select("id", { count: "exact", head: true }).eq("agent", agent);
  const [{ count: due }, { count: sending }] = await Promise.all([
    jobs().eq("status", "queued").lte("run_at", new Date().toISOString()),
    jobs().eq("status", "running").gt("locked_at", new Date(Date.now() - 10 * 60_000).toISOString()),
  ]);
  if (mailDrainNeeded(due ?? 0, sending ?? 0)) after(() => kick(`/api/worker/drain?only=${agent}`).then(() => undefined));
  return due ?? 0;
}

// each scheduled task's last period, read once a run. A task runs when its period's key is newer than the stored one,
// and claims the period first in one update, so a second worker call in the same minute finds it taken
async function scheduled(now: Date): Promise<(task: Task) => Promise<boolean>> {
  const db = admin();
  const { data, error } = await db.from("billing_settings").select("key, value").like("key", "cron:%");
  if (error) throw new Error(error.message);
  const last = new Map((data ?? []).map((r) => [r.key as string, r.value as string]));
  return async (task) => {
    const key = `cron:${task}`;
    const want = dueKey(task, now, last.get(key));
    if (!want) return false;
    if (!last.has(key)) {
      const { error: taken } = await db.from("billing_settings").insert({ key, value: want });
      if (!taken) return true;
    }
    const { data: won } = await db.from("billing_settings").update({ value: want }).eq("key", key).lt("value", want).select("key");
    return (won?.length ?? 0) > 0;
  };
}

async function announceSchoolsOnce() {
  const db = admin();
  const KEY = "indexnow_schools_v1";
  const { data } = await db.from("billing_settings").select("value").eq("key", KEY).maybeSingle();
  if (data?.value) return;
  await db.from("billing_settings").upsert({ key: KEY, value: new Date().toISOString() });
  const urls = await schoolUrls("2000-01-01");
  const hubs = ["/schools", "/schools/us", "/schools/uk"].map((p) => `${SITE.url}${p}`);
  await submitIndexNow([...hubs, ...urls]);
}

async function autoPrepareBackfillOnce() {
  const db = admin();
  const KEY = "autoprepare_backfill_v1";
  const { data } = await db.from("billing_settings").select("value").eq("key", KEY).maybeSingle();
  if (data?.value) return;
  await db.from("billing_settings").upsert({ key: KEY, value: new Date().toISOString() });
  const { data: rows } = await db.from("applications").select("user_id").eq("status", "shortlisted").limit(2000);
  for (const u of [...new Set((rows ?? []).map((r) => r.user_id as string))]) await autoPrepare(u).catch(caught("autoPrepareBackfill", 0));
}

async function freeTierNoticeOnce() {
  const db = admin();
  const KEY = "free_tier_notice_v1";
  const { data } = await db.from("billing_settings").select("value").eq("key", KEY).maybeSingle();
  if (data?.value) return;
  await db.from("billing_settings").upsert({ key: KEY, value: new Date().toISOString() });
  const { isLocked, unlockNotice } = await import("@/lib/free-tier");
  const { data: people } = await db.from("profiles").select("id").limit(5000);
  for (const p of people ?? []) if (await isLocked(p.id as string).catch(caught("freeTierNotice", false))) await unlockNotice(p.id as string).catch(caught("freeTierNotice", undefined));
}

async function handoffBackfillOnce() {
  const db = admin();
  const KEY = "handoff_backfill_v1";
  const { data } = await db.from("billing_settings").select("value").eq("key", KEY).maybeSingle();
  if (data?.value) return;
  await db.from("billing_settings").upsert({ key: KEY, value: new Date().toISOString() });
  // essays that were ready all along: mark them, with one email per applicant (not one per application)
  const { data: apps } = await db.from("applications").select("id, user_id").eq("status", "preparing").order("target_deadline", { ascending: true, nullsFirst: false }).limit(1000);
  const emailed = new Set<string>();
  for (const a of apps ?? []) {
    const moved = await markReadyForReview(a.user_id as string, a.id as string, { email: !emailed.has(a.user_id as string) }).catch(caught("handoffBackfill", false));
    if (moved) emailed.add(a.user_id as string);
  }
  // signed up in the last two weeks, said what and where, and never got a shortlist: start it (the "shortlist is
  // ready" email brings them back)
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const { data: people } = await db.from("profiles").select("id").gte("created_at", since).limit(500);
  for (const p of people ?? []) await startShortlist(p.id as string, "backfill").catch(caught("shortlistBackfill", false));
}

// once (dec 2026): applicants who chose a level and regions and uploaded their documents but never named a field got
// no shortlist (the library and the first search both waited for a field). the search now uses their degree's
// subject (lib/profile searchFields): start it for everyone that left behind in the last two weeks
async function shortlistBackfillOnce() {
  const db = admin();
  const KEY = "shortlist_backfill_v2";
  const { data } = await db.from("billing_settings").select("value").eq("key", KEY).maybeSingle();
  if (data?.value) return;
  await db.from("billing_settings").upsert({ key: KEY, value: new Date().toISOString() });
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const { data: people } = await db.from("profiles").select("id").gte("created_at", since).not("profile->goals->>study_level", "is", null).limit(1000);
  for (const p of people ?? []) await startShortlist(p.id as string, "backfill-fields").catch(caught("shortlistBackfill", false));
}

async function scheduleLearning(now = new Date()) {
  const { data: owner } = await admin().from("profiles").select("id").eq("is_admin", true).order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (!owner) return;
  await enqueue({ userId: owner.id, agent: "learning", task: "nightly", idempotencyKey: `learn:${now.toISOString().slice(0, 10)}` });
}

// the founder approved a second Agent37 machine for the form-filling agent (about $5-9 a month) once Ivyward has
// 1,000 users (25 nov 2026): the operator hears once when that happens
async function thousandUsersOnce() {
  const db = admin();
  const KEY = "users-1000";
  const { data: sent } = await db.from("ops_alerts").select("key").eq("key", KEY).maybeSingle();
  if (sent) return;
  const { count } = await db.from("profiles").select("id", { count: "exact", head: true });
  if ((count ?? 0) < 1000) return;
  const { alert } = await import("@/lib/alerts");
  await alert(KEY, "Ivyward has 1,000 users: time for the second Agent37 machine", {
    users: count,
    approved: "25 nov 2026, for when Ivyward reaches 1,000 users",
    what: "move the form-filling agent (api/runner/work) to its own Agent37 instance: 2 vCPU/4 GB about $4.76 a month, 4 vCPU/8 GB about $9.16",
  });
}

async function scheduleFundingRecheck(now = new Date()) {
  const { data: owner } = await admin().from("profiles").select("id").eq("is_admin", true).order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (!owner) return;
  await enqueue({ userId: owner.id, agent: "funding", task: "sweep", idempotencyKey: `funding-sweep:${now.toISOString().slice(0, 10)}` });
}

async function scheduleLibrary(now = new Date()) {
  const { data: owner } = await admin().from("profiles").select("id").eq("is_admin", true).order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (!owner) return;
  await enqueue({ userId: owner.id, agent: "library", task: "seed_day", idempotencyKey: `library-seed:${now.toISOString().slice(0, 10)}` });
}

export const GET = handle;
export const POST = handle;

// creator pilot pay, once an hour (supabase/migrations/0049 creator_pilot_tick): first-pack awards, the bonus, and
// releasing pay past its hold. a database error is thrown so lib/caught logs and counts it
async function creatorPilotTick() {
  const { error } = await admin().rpc("creator_pilot_tick");
  if (error) throw new Error(error.message);
}
