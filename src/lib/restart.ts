import "server-only";
import { every } from "@/lib/paging";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { STUCK_RUNNING_MS, jobStop, type StopJob, type StopKind } from "@/lib/stops";

// the admin's restart buttons (Stopped tab, each user's page, the banner): one function per kind of restart, each
// acting only on rows still stopped the way the button said, and each with a dry run for the confirm (how many, and
// about what it costs at recent prices). bulk restarts go out about 20 a minute, so a big one can't flood the
// database the way the backlog after the 2 dec AI pause did. never: an applicant's own pause, work for an account
// without credits (grant credits: lib/wallet releases it), a fee, a bot check.

export type RestartAction = "ai_resume" | "run_queue" | "release_stuck" | "run_now" | "retry" | "try_again" | "try_now" | "allow_more" | "raise_limit";
export type RestartInput = { action: RestartAction; ids?: string[]; applicationId?: string; userId?: string; usd?: number; dry?: boolean };
export type RestartResult = { ok: boolean; count: number; skipped?: number; estimateUsd?: number | null; note?: string; error?: string };

const PER_MINUTE = 20;
const MAX_IDS = 500;
const db = () => admin();

// one run_at per batch of PER_MINUTE: now, a minute on, two minutes on...
export function staggered(ids: string[], now = Date.now(), perMinute = PER_MINUTE): { at: string; ids: string[] }[] {
  const out: { at: string; ids: string[] }[] = [];
  for (let i = 0; i < ids.length; i += perMinute) out.push({ at: new Date(now + (i / perMinute) * 60_000).toISOString(), ids: ids.slice(i, i + perMinute) });
  return out;
}

// sets run_at in batches (see staggered), only on rows still in the status the button acted on
async function requeue(ids: string[], status: "queued" | "failed", extra: Record<string, unknown> = {}) {
  let n = 0;
  for (const b of staggered(ids)) {
    const { data, error } = await db().from("jobs").update({ run_at: b.at, locked_at: null, locked_by: null, ...extra }).in("id", b.ids).eq("status", status).select("id");
    if (error) throw new Error(error.message);
    n += data?.length ?? 0;
  }
  return n;
}

// what the restarted jobs cost lately: each agent's average per job over two weeks, times how many of each
async function estimate(jobAgents: string[]): Promise<number | null> {
  if (!jobAgents.length) return 0;
  const agents = [...new Set(jobAgents)];
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const data = await every<{ agent: string; job_id: string | null; cost_usd: number | null }>((a, b) => db().from("agent_runs").select("agent, job_id, cost_usd").in("agent", agents).gte("started_at", since).order("id").range(a, b)).catch(() => null);
  if (!data) return null;
  const per = new Map<string, { usd: number; jobs: Set<string> }>();
  for (const r of data) {
    const e = per.get(r.agent as string) ?? { usd: 0, jobs: new Set<string>() };
    e.usd += Number(r.cost_usd) || 0;
    if (r.job_id) e.jobs.add(r.job_id as string);
    per.set(r.agent as string, e);
  }
  let usd = 0;
  for (const a of jobAgents) {
    const e = per.get(a);
    if (e && e.jobs.size) usd += e.usd / e.jobs.size;
  }
  return Math.round(usd * 100) / 100;
}

async function jobsByIds(ids: string[], status: string): Promise<StopJob[]> {
  if (!ids.length) return [];
  const { data } = await db().from("jobs").select("id, user_id, agent, task, status, last_error, run_at, locked_at, attempts, max_attempts, created_at, application_id:payload->>applicationId").in("id", ids.slice(0, MAX_IDS)).eq("status", status);
  return (data ?? []) as unknown as StopJob[];
}
// what Run now may run: waits that aren't about money. no credits waits for a grant, the ceiling for Allow more, the
// monthly allowance for Raise limit (each would only park again)
const RUN_NOW: StopKind[] = ["retrying", "hold", "daily_limit", "ai_paused"];

async function applicantPaused(userId: string, applicationId: string): Promise<boolean> {
  const [{ data: a }, { data: cords }] = await Promise.all([
    db().from("applications").select("runner_state").eq("id", applicationId).maybeSingle(),
    db().from("ripcords").select("scope_kind, scope_value").eq("user_id", userId).eq("active", true),
  ]);
  if ((a?.runner_state as { paused?: boolean } | null)?.paused) return true;
  return (cords ?? []).some((c) => c.scope_kind === "all" || (c.scope_kind === "agent" && c.scope_value === "runner"));
}

async function logFor(by: string, action: RestartAction, perUser: Map<string, number>, context: Record<string, unknown> = {}) {
  if (!perUser.size) perUser.set(by, 0);
  for (const [userId, count] of perUser) await logEvent({ userId, actor: "user", action: "staff.restarted", context: { by, action, count, ...context } }).catch(() => "");
}
const countBy = (rows: { user_id: string }[]) => rows.reduce((m, r) => m.set(r.user_id, (m.get(r.user_id) ?? 0) + 1), new Map<string, number>());

export async function restart(by: string, inp: RestartInput, kick: () => void): Promise<RestartResult> {
  const ids = [...new Set(inp.ids ?? [])].slice(0, MAX_IDS);
  switch (inp.action) {
    // the AI pause: one test call now; when it answers, the pause lifts and the work it parked goes again
    case "ai_resume": {
      const { data: parked } = await db().from("jobs").select("id, user_id, agent").eq("status", "queued").gt("run_at", new Date().toISOString()).or('last_error.ilike."*AI is paused until*",last_error.ilike."*credit balance is too low*",last_error.ilike."*insufficient*credit*"').limit(MAX_IDS);
      if (inp.dry) return { ok: true, count: parked?.length ?? 0, estimateUsd: await estimate((parked ?? []).map((j) => j.agent as string)), note: "A test call first (a fraction of a cent). If Anthropic still refuses, nothing changes." };
      const { resumeAiNow } = await import("@/lib/ai-health");
      const r = await resumeAiNow();
      if (!r.ok) return { ok: false, count: 0, error: `Anthropic still refuses: ${r.error}` };
      const n = await requeue((parked ?? []).map((j) => j.id as string), "queued");
      await logFor(by, "ai_resume", new Map([[by, n]]));
      kick();
      return { ok: true, count: n, note: "The AI pause is lifted." };
    }
    // the worker hasn't picked anything up: run a round now
    case "run_queue": {
      if (inp.dry) return { ok: true, count: 0, note: "Runs one round of the queue now, the same as the worker's schedule." };
      await logFor(by, "run_queue", new Map([[by, 0]]));
      kick();
      return { ok: true, count: 0, note: "A round of the queue is running." };
    }
    // running, out of retries, its worker gone: one more try
    case "release_stuck": {
      const cutoff = new Date(Date.now() - STUCK_RUNNING_MS).toISOString();
      const { data } = await db().from("jobs").select("id, user_id, agent, attempts, max_attempts").eq("status", "running").lt("locked_at", cutoff).limit(MAX_IDS);
      const stuck = (data ?? []).filter((j) => (j.attempts as number) >= (j.max_attempts as number) && (!ids.length || ids.includes(j.id as string)));
      if (inp.dry) return { ok: true, count: stuck.length, estimateUsd: await estimate(stuck.map((j) => j.agent as string)) };
      let n = 0;
      for (const j of stuck) {
        const { data: done } = await db().from("jobs").update({ status: "queued", attempts: Math.max(0, (j.max_attempts as number) - 1), run_at: new Date().toISOString(), locked_at: null, locked_by: null }).eq("id", j.id).eq("status", "running").select("id");
        n += done?.length ?? 0;
      }
      await logFor(by, "release_stuck", countBy(stuck as { user_id: string }[]));
      kick();
      return { ok: true, count: n };
    }
    // parked or waiting jobs: now. work an account has no credits for isn't run this way (grant credits)
    case "run_now": {
      const rows = (await jobsByIds(ids, "queued")).filter((j) => RUN_NOW.includes(jobStop(j) as StopKind));
      const skipped = ids.length - rows.length;
      if (inp.dry) return { ok: true, count: rows.length, skipped, estimateUsd: await estimate(rows.map((j) => j.agent)), note: skipped ? `${skipped} can't run this way (no credits, or no longer waiting).` : undefined };
      const n = await requeue(rows.map((j) => j.id), "queued");
      await logFor(by, "run_now", countBy(rows));
      kick();
      return { ok: true, count: n, skipped };
    }
    // failed jobs: once more, from the start
    case "retry": {
      const rows = await jobsByIds(ids, "failed");
      if (inp.dry) return { ok: true, count: rows.length, skipped: ids.length - rows.length, estimateUsd: await estimate(rows.map((j) => j.agent)) };
      const n = await requeue(rows.map((j) => j.id), "failed", { status: "queued", attempts: 0, finished_at: null });
      await logFor(by, "retry", countBy(rows));
      kick();
      return { ok: true, count: n };
    }
    // an application stopped on our side (or resting, or at a bot wall): Try again, as from its Operator panel. never
    // one the applicant paused
    case "try_again":
    case "try_now": {
      const { data } = await db().from("applications").select("id, user_id, runner_mode").in("id", ids);
      const apps = data ?? [];
      const ok: { id: string; user_id: string }[] = [];
      let skipped = ids.length - apps.length;
      for (const a of apps) {
        if (await applicantPaused(a.user_id as string, a.id as string)) skipped++;
        else ok.push({ id: a.id as string, user_id: a.user_id as string });
      }
      if (inp.dry) return { ok: true, count: ok.length, skipped, estimateUsd: await estimate(ok.map(() => "runner")), note: skipped ? `${skipped} skipped: paused by the applicant, or gone.` : undefined };
      const { queueRunner } = await import("@/agents/runner");
      let n = 0;
      for (const a of ok) {
        if (inp.action === "try_now") {
          // a wait on the site: bring its own queued run forward; if there isn't one, Try again
          const { data: moved } = await db().from("jobs").update({ run_at: new Date().toISOString() }).eq("agent", "runner").eq("status", "queued").eq("payload->>applicationId", a.id).select("id");
          if (moved?.length) {
            n++;
            continue;
          }
        }
        await queueRunner(a.user_id, a.id);
        n++;
      }
      await logFor(by, inp.action, countBy(ok));
      kick();
      return { ok: true, count: n, skipped };
    }
    // one application past its AI ceiling: allow some more, and carry on
    case "allow_more": {
      const usd = Math.min(20, Math.max(1, Number(inp.usd) || 0));
      if (!inp.applicationId) return { ok: false, count: 0, error: "Which application?" };
      const { data: parked } = await db().from("jobs").select("id, user_id, agent").eq("status", "queued").eq("payload->>applicationId", inp.applicationId).ilike("last_error", "budget: this application is waiting%");
      if (inp.dry) return { ok: true, count: parked?.length ?? 0, estimateUsd: usd, note: `Allows up to $${usd} more AI on this application.` };
      const { allowMoreForApplication } = await import("@/lib/credit");
      const total = await allowMoreForApplication(inp.applicationId, usd);
      const n = await requeue((parked ?? []).map((j) => j.id as string), "queued");
      await logFor(by, "allow_more", countBy((parked ?? []) as { user_id: string }[]), { application: inp.applicationId, usd, total_extra_usd: total });
      kick();
      return { ok: true, count: n, note: `$${total} extra allowed on this application in all.` };
    }
    // an account's monthly allowance: its own limit, then its parked work goes again
    case "raise_limit": {
      const usd = Math.min(200, Math.max(5, Math.round(Number(inp.usd) || 0)));
      if (!inp.userId) return { ok: false, count: 0, error: "Which account?" };
      const { data: parked } = await db().from("jobs").select("id, user_id, agent, last_error").eq("user_id", inp.userId).eq("status", "queued").gt("run_at", new Date().toISOString()).or(`last_error.ilike."budget: monthly*",last_error.ilike."budget: this month's programme research*"`);
      if (inp.dry) return { ok: true, count: parked?.length ?? 0, estimateUsd: await estimate((parked ?? []).map((j) => j.agent as string)), note: `Sets this account's own monthly AI limit to $${usd}. It stays until you change it.` };
      const { error } = await db().from("profiles").update({ monthly_budget_usd: usd }).eq("id", inp.userId);
      if (error) return { ok: false, count: 0, error: error.message };
      const { forgetTier } = await import("@/lib/credit");
      forgetTier(inp.userId);
      const n = await requeue((parked ?? []).map((j) => j.id as string), "queued");
      await logFor(by, "raise_limit", new Map([[inp.userId, n]]), { usd });
      kick();
      return { ok: true, count: n, note: `Monthly limit set to $${usd}.` };
    }
  }
}
