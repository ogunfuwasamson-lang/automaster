import "server-only";
import * as z from "zod/v4";
import type { Handler } from "./index";
import { admin } from "@/lib/supabase/admin";
import { runStructured } from "@/lib/llm";
import { safeFetch } from "@/lib/net-guard";
import { aiDown } from "@/lib/ai-health";
import { awardsDone, enough, fromCatalogue, searchedLately } from "@/lib/award-search";
import { getProfile } from "@/lib/profile-store";
import { enqueue } from "@/lib/queue";
import { needsExpert, nextCheckAt, quoteOnPage, readable, robotsAllows, statusFor, textHash, verifiedChanges, type Proposal } from "@/lib/funding-check";

// the funding catalog's quarterly recheck (founder's call, 4 dec 2026). the catalog is collected from official sources
// by scripts/funding (each fact with the page's own words for it); this agent keeps it true afterwards. every day
// (api/worker) it rolls statuses over by date and queues the records due a look, a quarter after the last one or the day
// after a deadline. each recheck reads the record's source page, politely (robots.txt, its own user agent), and:
// - the page is unchanged (same text) or still states every fact on file: nothing else to do, and no model is used
// - the page changed: the cheap model (haiku) reads the amount, the next deadline and whether the award is still
//   offered, each with the page's words; a change is kept only when those words are on the page
// - a change that matters (money, dates, an ending) on a big award goes to the expert model (opus), whose reading wins
// - a page that's gone twice running ends the record (kept, marked discontinued, never matched again)
// it has its own allowance (lib/budget FUNDING_*), apart from the account it runs under.

const UA = "ivyward-funding-check (+https://tryivyward.com)";
const PER_DAY = Number(process.env.FUNDING_RECHECKS_PER_DAY ?? 2500);
const DAY = 86_400_000;
// a source re-collected each quarter (a whole board, lists read from PDFs: scripts/funding, "refresh": "collector") has
// no per-record check date; its records not re-collected for this long mean the refresh has failed
const STALE_DAYS = 120;
// a board's click counter counts the employer's views: never opened here (those sources are re-collected instead)
const COUNTER = /klick_?zaehler|click_?counter/i;

type Row = {
  id: string;
  name: string;
  sponsor: string | null;
  url: string | null;
  source_url: string | null;
  deadline: string | null;
  deadlines: { date: string; label?: string }[] | null;
  opens_on: string | null;
  rolling: boolean | null;
  amount_min: number | null;
  amount_max: number | null;
  currency: string | null;
  amount_usd: number | null;
  full_funding: boolean | null;
  status: string | null;
  evidence: Record<string, string> | null;
  content_hash: string | null;
  details: Record<string, unknown> | null;
};

const robotsCache = new Map<string, { text: string; at: number }>();
async function robotsFor(origin: string): Promise<string> {
  const hit = robotsCache.get(origin);
  if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.text;
  let text = "";
  try {
    const res = await safeFetch(`${origin}/robots.txt`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(10_000) });
    if (res?.ok) text = (await res.text()).slice(0, 200_000);
  } catch {
    /* no robots.txt to read: nothing is disallowed */
  }
  robotsCache.set(origin, { text, at: Date.now() });
  return text;
}

type Got = { kind: "ok"; body: string; type: string } | { kind: "gone"; status: number } | { kind: "blocked" } | { kind: "error"; status: number | null };

async function politeGet(url: string): Promise<Got> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { kind: "error", status: null };
  }
  if (!robotsAllows(await robotsFor(u.origin), url, UA)) return { kind: "blocked" };
  try {
    const res = await safeFetch(url, { headers: { "user-agent": UA, accept: "text/html,application/json;q=0.9,*/*;q=0.5" }, signal: AbortSignal.timeout(20_000) });
    if (!res) return { kind: "error", status: null };
    if (res.status === 404 || res.status === 410) return { kind: "gone", status: res.status };
    if (!res.ok) return { kind: "error", status: res.status };
    const type = res.headers.get("content-type") ?? "";
    if (!/html|json|text/i.test(type)) return { kind: "error", status: res.status }; // a PDF or a file: not read here
    return { kind: "ok", body: (await res.text()).slice(0, 1_500_000), type };
  } catch {
    return { kind: "error", status: null };
  }
}

// what the models report: values, and the page's own words for each ("" when the page doesn't say)
const Reading = z.object({
  still_offered: z.boolean(),
  amount_min: z.number().nullable(),
  amount_max: z.number().nullable(),
  currency: z.string().nullable(),
  deadline: z.string().nullable(),
  evidence: z.object({ still_offered: z.string(), amount_min: z.string(), amount_max: z.string(), currency: z.string(), deadline: z.string() }),
  notes: z.string(),
});
type ReadingT = z.infer<typeof Reading>;

const toProposal = (o: ReadingT): Proposal => ({
  still_offered: o.still_offered,
  amount_min: o.amount_min,
  amount_max: o.amount_max,
  currency: o.currency ? o.currency.toUpperCase() : null,
  deadline: o.deadline,
  evidence: Object.fromEntries(Object.entries(o.evidence).filter(([, v]) => v.trim())),
});

const SYSTEM =
  "you recheck one funding opportunity (a scholarship, grant, loan, fee waiver or apprenticeship) against its official page for a catalog students rely on. report only what the page states. for every value, copy the exact words from the page that state it into evidence (word for word, a short phrase); empty string when the page doesn't state it, and then the value is null. amounts as plain numbers in the page's currency (ISO code). deadline: the next application deadline as YYYY-MM-DD, only when the page gives a full date (day, month and year); never guess a year. still_offered: false only when the page says the award has ended, closed for good, been discontinued or replaced; a deadline that has passed is not an ending.";

function brief(r: Row, today: string) {
  return `today: ${today}
on file:
- name: ${r.name}${r.sponsor ? `\n- offered by: ${r.sponsor}` : ""}
- amount: ${r.amount_min ?? "?"}${r.amount_max && r.amount_max !== r.amount_min ? `-${r.amount_max}` : ""} ${r.currency ?? ""}
- deadline: ${r.deadline ?? "none on file"}
- status: ${r.status ?? "unknown"}`;
}

async function reread(job: Parameters<Handler>[0], r: Row, text: string, tier: "cheap" | "expert", earlier?: ReadingT): Promise<ReadingT> {
  const today = new Date().toISOString().slice(0, 10);
  const { output } = await runStructured({
    userId: job.user_id,
    agent: "funding",
    jobId: job.id,
    tier,
    promptVersion: tier === "cheap" ? "funding-reread-v1" : "funding-expert-v1",
    system: SYSTEM,
    prompt: `${brief(r, today)}
${earlier ? `\na first reading said: ${JSON.stringify(earlier)}\nit changes something that matters on a big award: read the page yourself and give your own reading.\n` : ""}
the page now (text only):
${text.slice(0, 60_000)}`,
    schema: Reading,
    maxTokens: 1500,
    ...(tier === "expert" ? { think: "medium" as const } : {}),
    lessons: false,
  });
  return output;
}

export const funding: Record<string, Handler> = {
  // once a day (api/worker): statuses roll over by date, then the records due a look are queued, spread over the day
  "funding.sweep": async (job) => {
    const db = admin();
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const stamp = { updated_at: now.toISOString() };
    await db.from("funding_opportunities").update({ status: "closed", ...stamp }).eq("status", "open").lt("deadline", today).not("source_id", "is", null);
    await db.from("funding_opportunities").update({ status: "open", ...stamp }).eq("status", "upcoming").lte("opens_on", today).gte("deadline", today);
    // a re-collected source the quarterly refresh hasn't reached in four months: its offers may be long gone, so they
    // leave the matches (needs_review) until the next good refresh puts them back
    await db
      .from("funding_opportunities")
      .update({ review_state: "needs_review", ...stamp })
      .not("source_id", "is", null)
      .is("next_check_at", null)
      .neq("status", "discontinued")
      .eq("review_state", "auto_verified")
      .lt("checked_at", new Date(now.getTime() - STALE_DAYS * DAY).toISOString());
    // reading the pages again needs the AI: while it's stopped, today's are left for the day it's back
    if (await aiDown().catch(() => false)) return { due: 0, queued: 0, later: "the AI is stopped" };
    const due: string[] = [];
    for (let from = 0; due.length < PER_DAY; from += 1000) {
      const { data } = await db
        .from("funding_opportunities")
        .select("id")
        .not("source_id", "is", null)
        .neq("status", "discontinued")
        .lte("next_check_at", now.toISOString())
        .order("next_check_at", { ascending: true })
        .range(from, from + 999);
      due.push(...(data ?? []).map((d) => d.id as string));
      if (!data || data.length < 1000) break;
    }
    const picked = due.slice(0, PER_DAY);
    const gap = DAY / Math.max(1, picked.length);
    const jobs = picked.map((id, i) => ({
      user_id: job.user_id,
      agent: "funding",
      task: "recheck",
      payload: { id },
      run_at: new Date(now.getTime() + i * gap).toISOString(),
      idempotency_key: `funding-recheck:${id}:${today}`,
      parent_job_id: job.id,
    }));
    for (let i = 0; i < jobs.length; i += 500) {
      const { error } = await db.from("jobs").upsert(jobs.slice(i, i + 500), { onConflict: "idempotency_key", ignoreDuplicates: true });
      if (error) throw new Error(`queueing rechecks failed: ${error.message}`);
    }
    return { due: due.length, queued: jobs.length };
  },

  // one record, read again on its source page
  // one student's scholarships, from the catalogue and with no model. the web is searched only when it finds too little
  // (lib/award-search)
  "funding.awards": async (job) => {
    const found = await fromCatalogue(job.user_id, await getProfile(job.user_id));
    if (enough(found) || (await searchedLately(job.user_id))) return awardsDone(job.user_id, found);
    await enqueue({ userId: job.user_id, agent: "recon", task: "scholarships", idempotencyKey: `scholarships:${job.user_id}:${new Date().toISOString().slice(0, 10)}`, parentJobId: job.id });
    return { catalog: found.length, searching: true };
  },

  "funding.recheck": async (job) => {
    const db = admin();
    const id = String(job.payload.id ?? "");
    const { data } = await db
      .from("funding_opportunities")
      .select("id, name, sponsor, url, source_url, deadline, deadlines, opens_on, rolling, amount_min, amount_max, currency, amount_usd, full_funding, status, evidence, content_hash, details")
      .eq("id", id)
      .maybeSingle();
    const r = data as Row | null;
    if (!r) return { skipped: "no such record" };
    if (r.status === "discontinued") return { skipped: "discontinued" };
    const now = new Date();
    const details = { ...(r.details ?? {}) } as Record<string, unknown>;
    const save = async (fields: Record<string, unknown>, review?: { outcome: "ok" | "fixed" | "needs_review"; fields?: Record<string, unknown>; notes: string }) => {
      const { error } = await db.from("funding_opportunities").update({ ...fields, updated_at: now.toISOString() }).eq("id", r.id);
      if (error) throw new Error(`saving the recheck failed: ${error.message}`);
      if (review) await db.from("funding_reviews").insert({ opportunity_id: r.id, reviewer: "agent:funding", outcome: review.outcome, fields: review.fields ?? {}, notes: review.notes });
    };
    const pages = [r.source_url, r.url].filter((u): u is string => !!u);
    const target = pages.find((u) => !COUNTER.test(u));
    if (!target && pages.length) {
      await save({ next_check_at: null });
      return { skipped: "only a click counter on file: the source is re-collected instead" };
    }
    if (!target) {
      await save({ review_state: "needs_review", next_check_at: nextCheckAt(null, now) }, { outcome: "needs_review", notes: "no page on file to check" });
      return { needs_review: "no page" };
    }
    const got = await politeGet(target);
    if (got.kind === "blocked") {
      await save({ review_state: "needs_review", next_check_at: nextCheckAt(null, now), details: { ...details, recheck_blocked: true } }, { outcome: "needs_review", notes: `robots.txt doesn't let us read ${target}` });
      return { blocked: target };
    }
    if (got.kind === "gone") {
      const gone = Number(details.gone_count ?? 0) + 1;
      if (gone >= 2) {
        await save({ status: "discontinued", next_check_at: null, checked_at: now.toISOString(), details: { ...details, gone_count: gone } }, { outcome: "fixed", fields: { status: "discontinued" }, notes: `the page is gone (${got.status}), twice running` });
        return { discontinued: got.status };
      }
      await save({ next_check_at: new Date(now.getTime() + 14 * DAY).toISOString(), details: { ...details, gone_count: gone } });
      return { gone_once: got.status };
    }
    if (got.kind === "error") {
      const fails = Number(details.fail_count ?? 0) + 1;
      await save(
        { next_check_at: new Date(now.getTime() + (fails >= 3 ? 30 : 7) * DAY).toISOString(), details: { ...details, fail_count: fails }, ...(fails >= 4 ? { review_state: "needs_review" } : {}) },
        fails === 4 ? { outcome: "needs_review", notes: `the page couldn't be read four times running (last: ${got.status ?? "no answer"})` } : undefined,
      );
      return { failed: got.status, fails };
    }

    const text = readable(got.body, got.type);
    const hash = textHash(text);
    const calm = { checked_at: now.toISOString(), content_hash: hash, details: { ...details, gone_count: 0, fail_count: 0 } };
    const evidence = { ...(r.evidence ?? {}) };
    const quotes = Object.values(evidence).filter((q) => typeof q === "string" && q.trim());
    // nothing changed, or the page still states every fact on file: no model needed
    if (r.content_hash === hash || (quotes.length > 0 && quotes.every((q) => quoteOnPage(q, text)))) {
      await save({ ...calm, verified_at: now.toISOString(), status: statusFor(r, now), next_check_at: nextCheckAt(r.deadline, now) });
      return { unchanged: r.content_hash === hash, still_stated: true };
    }

    // the page changed: read it again, keep only what the page's own words support
    let reading = await reread(job, r, text, "cheap");
    let changes = verifiedChanges(r, toProposal(reading), text);
    let expert = false;
    if (needsExpert(r, changes)) {
      reading = await reread(job, r, text, "expert", reading);
      changes = verifiedChanges(r, toProposal(reading), text);
      expert = true;
    }
    const p = toProposal(reading);
    const fields: Record<string, unknown> = { ...calm, verified_at: now.toISOString() };
    for (const [k, v] of Object.entries(changes)) {
      if (k === "still_offered") continue;
      fields[k] = v;
      const quote = p.evidence[k] ?? (k === "currency" ? (p.evidence.amount_max ?? p.evidence.amount_min) : undefined);
      if (quote) evidence[k === "amount_min" || k === "amount_max" || k === "currency" ? "amount" : k] = quote;
    }
    if (typeof changes.deadline === "string") {
      const date = changes.deadline;
      const label = p.evidence.deadline ?? "";
      fields.deadlines = [...(r.deadlines ?? []).filter((d) => d.date !== date), { date, label }].sort((a, b) => a.date.localeCompare(b.date));
    }
    // the dollar estimate follows a new amount in the same currency
    const newMax = (changes.amount_max ?? changes.amount_min) as number | undefined;
    const oldMax = r.amount_max ?? r.amount_min;
    if (newMax && oldMax && r.amount_usd && !changes.currency) fields.amount_usd = Math.round((r.amount_usd * newMax) / oldMax);
    if (changes.currency) fields.amount_usd = null;
    fields.evidence = evidence;
    if (changes.still_offered === false) {
      fields.status = "discontinued";
      fields.next_check_at = null;
    } else {
      fields.status = statusFor({ ...r, ...(changes.deadline ? { deadline: changes.deadline as string } : {}) }, now);
      fields.next_check_at = nextCheckAt((changes.deadline as string | undefined) ?? r.deadline, now);
    }
    // facts on file no longer on the page, and nothing the page says to put in their place: a person should look
    const unconfirmed = Object.keys(changes).length === 0;
    fields.review_state = unconfirmed ? "needs_review" : "auto_verified";
    await save(fields, {
      outcome: unconfirmed ? "needs_review" : "fixed",
      fields: changes,
      notes: `${expert ? "checked by the expert model" : "read by the cheap model"}${reading.notes ? `: ${reading.notes.slice(0, 500)}` : ""}`,
    });
    return { changed: Object.keys(changes), expert, needs_review: unconfirmed };
  },
};
