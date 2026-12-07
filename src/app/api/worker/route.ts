import { NextResponse, after, type NextRequest } from "next/server";
import { drain } from "@/lib/jobs";
import { sendDue } from "@/lib/outbox";
import { scheduleDigests } from "@/lib/digest";
import { sweepWhatsApp } from "@/lib/whatsapp-server";
import { scheduleInbox } from "@/lib/inbox";
import { scheduleWeekly } from "@/lib/weekly";
import { refreshPrices } from "@/lib/fx";
import { programmeUrls, publicUrls, schoolUrls, submitIndexNow } from "@/lib/indexnow";
import { sendMonthlyAlerts } from "@/lib/deadline-alerts";
import { sweepOrphans, sweepResumable } from "@/lib/requeue";
import { admin } from "@/lib/supabase/admin";
import { enqueue } from "@/lib/queue";
import { appUrl } from "@/lib/gmail";
import { SITE } from "@/lib/site";
import { aiPausedUntil, ensureAiWorks } from "@/lib/ai-health";
import { autoPrepare, startShortlist } from "@/lib/kickoff";
import { markReadyForReview, nudgeReviews, nudgeWaiting } from "@/lib/review-ready";
import { sendPayNudges } from "@/lib/nudge";
import { warnIfCreditLow } from "@/lib/credit";
import { askToConnect, syncDueCalendars } from "@/lib/calendar-sync";
import { scheduleMoveDaily } from "@/lib/move-sweep";
import { cronAuthorized } from "@/lib/cron-auth";
import { extraDrains } from "@/lib/inbox-cadence";

export const runtime = "nodejs";
export const maxDuration = 300;

// hit by supabase pg_cron every minute (see README) and by the vercel daily cron as a backstop.
async function handle(req: NextRequest) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // every recurring check runs every 5 minutes: inbox, digests (sent once a day; idempotency keys stop
  // duplicates) and the sweep that restarts applications a profile change could unblock
  const now = new Date();
  const tick = now.getUTCMinutes() % 5 === 0;
  const digests = tick ? await scheduleDigests().catch(() => 0) : 0;
  if (tick) await scheduleInbox(now).catch(() => 0);
  if (tick) await scheduleWeekly().catch(() => 0);
  // once a day: african prices follow the exchange rate (refreshes when 25+ days old)
  if (tick && new Date().getUTCHours() === 3 && new Date().getUTCMinutes() < 5) await refreshPrices().catch(() => null);
  if (tick) await sweepResumable().catch(() => 0);
  if (tick) await sweepOrphans().catch(() => 0);
  // once a day: tell search engines about library pages that are new or re-checked since yesterday
  // the school directory's first announcement to IndexNow: once, then only new or re-checked pages daily
  if (tick) await announceSchoolsOnce().catch(() => null);
  // once: applicants whose shortlist finished before auto-prepare existed get their nearest deadlines started too
  if (tick) await autoPrepareBackfillOnce().catch(() => null);
  // once: the free tier now covers accounts made before it (founder, 21 nov 2026): tell the locked ones how to unlock
  if (tick) await freeTierNoticeOnce().catch(() => null);
  // applications waiting on the applicant's sign-off with a deadline inside a week: remind them (once per step)
  if (tick) await nudgeReviews().catch(() => 0);
  // once an hour is plenty: the notice key lets it through once a week per applicant
  if (tick && new Date().getUTCMinutes() === 7) await nudgeWaiting().catch(() => 0);
  // once an hour: WhatsApp updates, one message when something needs an applicant who has gone quiet (lib/whatsapp-server)
  if (tick && new Date().getUTCMinutes() === 20) await sweepWhatsApp().catch(() => null);
  // once an hour: engaged applicants who haven't paid get the next email in their sequence at 10am their time
  if (tick && new Date().getUTCMinutes() < 5) await sendPayNudges().catch(() => 0);
  // twice an hour: warn the operator before the AI credit runs out
  if (tick && new Date().getUTCMinutes() % 30 === 11) await warnIfCreditLow().catch(() => false);
  // once: people the old flow left behind (essays finished but never handed over; setup left before the shortlist)
  if (tick) await handoffBackfillOnce().catch(() => null);
  // once: the shortlist for applicants whose setup named no field (their degree's subject is searched instead)
  if (tick) await shortlistBackfillOnce().catch(() => null);
  if (tick && new Date().getUTCHours() === 4 && new Date().getUTCMinutes() < 5) {
    const since = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    await submitIndexNow(publicUrls(since)).catch(() => null);
    await submitIndexNow(await schoolUrls(since).catch(() => [])).catch(() => null);
    await submitIndexNow(await programmeUrls().catch(() => [])).catch(() => null);
  }
  // scholarship deadline alerts: the 1st of each month from 08:00 UTC, in batches until everyone has theirs
  if (tick && new Date().getUTCDate() === 1 && new Date().getUTCHours() >= 8) await sendMonthlyAlerts(60).catch(() => null);
  // once a day (07:00 UTC): the planner's pass for everyone near or after an admission: decisions that are due,
  // replies to offers, the move's reminders and the work whose time has come (agents/planner daily)
  if (tick && new Date().getUTCHours() === 7 && new Date().getUTCMinutes() < 5) await scheduleMoveDaily().catch(() => 0);
  // the nightly learning pass (02:00 UTC), run under a staff account
  if (tick && new Date().getUTCHours() === 2 && new Date().getUTCMinutes() < 5) await scheduleLearning().catch(() => null);
  // the checked programme list grows by about 100 programmes a day until the founder's target (agents/library)
  if (tick && new Date().getUTCHours() === 3 && new Date().getUTCMinutes() < 5) await scheduleLibrary().catch(() => null);
  // the funding catalog: statuses roll over by date, and the records due their quarterly look are queued for the day
  if (tick && new Date().getUTCHours() === 5 && new Date().getUTCMinutes() < 5) await scheduleFundingRecheck().catch(() => null);
  if (tick && new Date().getUTCHours() === 6 && new Date().getUTCMinutes() < 5) await thousandUsersOnce().catch(() => null);
  // google calendars: each connected applicant's deadlines and school events, once an hour (a twelfth each tick).
  // no AI involved, so this keeps going while agent work is paused. runs after the response.
  if (tick) after(() => syncDueCalendars().then(() => undefined, (e) => console.error("calendar sync pass failed", e)));
  // once an hour: applicants with deadlines and no calendar get the one-time ask, at 9am their time
  if (tick && new Date().getUTCMinutes() === 20) await askToConnect().catch(() => 0);
  // the AI provider refused calls for an account reason (credit, key): hold the queue instead of failing it
  // (a pause that ran out is checked with one small call before any job starts)
  await ensureAiWorks().catch(() => null);
  const pausedUntil = await aiPausedUntil().catch(() => 0);
  if (pausedUntil > Date.now()) {
    const mail = await sendDue().catch(() => []);
    return NextResponse.json({ ran: 0, aiPausedUntil: new Date(pausedUntil).toISOString(), mail: mail.length, digests });
  }
  const [results, mail] = await Promise.all([drain(`vercel-${process.env.VERCEL_REGION ?? "local"}`, 5), sendDue().catch(() => [])]);
  // more due than one drain takes (inbox checks, a busy morning): a few more drains in parallel, each its own function
  // (api/worker/drain), up to WORKER_FANOUT (review R4, dec 2026)
  const { count: due } = await admin().from("jobs").select("id", { count: "exact", head: true }).neq("agent", "runner").eq("status", "queued").lte("run_at", new Date().toISOString());
  const extra = extraDrains(due ?? 0, Number(process.env.WORKER_FANOUT ?? 4));
  if (extra) {
    after(() =>
      Promise.all(
        Array.from({ length: extra }, () =>
          fetch(`${appUrl()}/api/worker/drain`, { method: "POST", headers: { authorization: `Bearer ${process.env.CRON_SECRET}` }, signal: AbortSignal.timeout(8000) }).catch(() => null), // fire and forget
        ),
      ).then(() => undefined),
    );
  }
  // portal work runs in its own function (it ships chromium). poke it when some is due: up to 3 in parallel.
  const { count } = await admin().from("jobs").select("id", { count: "exact", head: true }).eq("agent", "runner").eq("status", "queued").lte("run_at", new Date().toISOString());
  if (count) {
    after(() =>
      Promise.all(
        Array.from({ length: Math.min(count, 3) }, () =>
          fetch(`${appUrl()}/api/runner/work`, { method: "POST", headers: { authorization: `Bearer ${process.env.CRON_SECRET}` }, signal: AbortSignal.timeout(8000) }).catch(() => null), // fire and forget
        ),
      ).then(() => undefined),
    );
  }
  return NextResponse.json({ ran: results.length, results, mail: mail.length, digests, runner: count ?? 0, drains: extra });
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
  for (const u of [...new Set((rows ?? []).map((r) => r.user_id as string))]) await autoPrepare(u).catch(() => 0);
}

async function freeTierNoticeOnce() {
  const db = admin();
  const KEY = "free_tier_notice_v1";
  const { data } = await db.from("billing_settings").select("value").eq("key", KEY).maybeSingle();
  if (data?.value) return;
  await db.from("billing_settings").upsert({ key: KEY, value: new Date().toISOString() });
  const { isLocked, unlockNotice } = await import("@/lib/free-tier");
  const { data: people } = await db.from("profiles").select("id").limit(5000);
  for (const p of people ?? []) if (await isLocked(p.id as string).catch(() => false)) await unlockNotice(p.id as string).catch(() => {});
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
    const moved = await markReadyForReview(a.user_id as string, a.id as string, { email: !emailed.has(a.user_id as string) }).catch(() => false);
    if (moved) emailed.add(a.user_id as string);
  }
  // signed up in the last two weeks, said what and where, and never got a shortlist: start it (the "shortlist is
  // ready" email brings them back)
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const { data: people } = await db.from("profiles").select("id").gte("created_at", since).limit(500);
  for (const p of people ?? []) await startShortlist(p.id as string, "backfill").catch(() => false);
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
  for (const p of people ?? []) await startShortlist(p.id as string, "backfill-fields").catch(() => false);
}

async function scheduleLearning() {
  const { data: owner } = await admin().from("profiles").select("id").eq("is_admin", true).order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (!owner) return;
  await enqueue({ userId: owner.id, agent: "learning", task: "nightly", idempotencyKey: `learn:${new Date().toISOString().slice(0, 10)}` });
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

async function scheduleFundingRecheck() {
  const { data: owner } = await admin().from("profiles").select("id").eq("is_admin", true).order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (!owner) return;
  await enqueue({ userId: owner.id, agent: "funding", task: "sweep", idempotencyKey: `funding-sweep:${new Date().toISOString().slice(0, 10)}` });
}

async function scheduleLibrary() {
  const { data: owner } = await admin().from("profiles").select("id").eq("is_admin", true).order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (!owner) return;
  await enqueue({ userId: owner.id, agent: "library", task: "seed_day", idempotencyKey: `library-seed:${new Date().toISOString().slice(0, 10)}` });
}

export const GET = handle;
export const POST = handle;
