import "server-only";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { HANDLERS } from "@/agents";
import { nextMonthStartUTC } from "@/lib/pricing";
import { shortlistFinished } from "@/lib/kickoff";
import { alert } from "@/lib/alerts";
import { applicationOverCeiling, inBackground } from "@/lib/credit";
import { CEILING_REASON } from "@/lib/credit-rules";

export { enqueue } from "@/lib/queue";
export type { Job } from "@/lib/queue";
import type { Job } from "@/lib/queue";
import { runnerWaitWhy } from "@/lib/portal-progress";
import { MAIL_AGENT, REPORT_AGENT, pooled } from "@/lib/mail-batch";
import { aiDown } from "@/lib/ai-health";
import { FREE_WORK } from "@/lib/free-work";
import { releaseCheck } from "@/lib/wallet";
import { PAUSED } from "@/lib/requeue";


// claim and run due jobs. backoff on failure: 1m, 5m, 25m.
// "free": only the work no model does, which is also what the every-minute worker does while AI work is paused
export async function drain(worker: string, max = 5, only: "runner" | "whatsapp" | "mail" | "report" | "free" | null = null, parallel = 0) {
  const db = admin();
  const onlyAgent = only === "free" ? null : only;
  // while the AI is down only work that doesn't need it is taken from the general queue (lib/free-work). every button an
  // applicant presses starts a drain, and each one tried the oldest job, was refused, and sent it half an hour back: the
  // papers that had waited longest slowly lost their place (25 dec 2026). a test call that works (ensureAiWorks) opens
  // it again
  const free = only === "free" || (!onlyAgent && (await aiDown().catch(() => false)));
  // browser jobs only run where chromium is bundled (/api/runner/work). what closes first is taken first
  // (supabase/migrations/0061)
  const { data: jobs, error } = free ? await db.rpc("claim_free_jobs", { worker, max_jobs: max, tasks: FREE_WORK }) : await db.rpc("claim_jobs_for", { worker, max_jobs: max, only_agent: onlyAgent });
  if (error) throw new Error(`claim_jobs failed: ${error.message}`);

  // run claimed jobs in parallel so one slow agent call doesn't push the rest past the function timeout; a mail
  // drain's hundred go a few at a time (lib/mail-batch)
  const list = (jobs ?? []) as Job[];
  const run = (job: Job) => runOne(job, !onlyAgent);
  return parallel > 0 ? pooled(list, parallel, run) : Promise.all(list.map(run));
}

// a programme's check that won't finish: what it set aside goes back (lib/wallet)
const creditBack = async (job: Job) => {
  if (job.agent === "recon" && job.task === "research_program") await releaseCheck(job.user_id, job.id).catch(() => 0);
};

// the agents that work on one application (planning, essays, reviews, fee waivers, the portal)
const APPLICATION_AGENTS = new Set(["strategist", "writer", "redteam", "closer", "runner"]);

async function runOne(job: Job, general: boolean): Promise<{ id: string; ok: boolean; error?: string }> {
  const db = admin();
  const handler = HANDLERS[`${job.agent}.${job.task}`];
  try {
    if (!handler) throw new Error(`no handler for ${job.agent}.${job.task}`);
    // the stop button: a pulled "all" or per-agent ripcord holds agent work (the digest still runs)
    if (job.agent !== "system" && job.agent !== MAIL_AGENT && job.agent !== REPORT_AGENT) {
      const { data: cords } = await db.from("ripcords").select("scope_kind, scope_value").eq("user_id", job.user_id).eq("active", true);
      if ((cords ?? []).some((c) => c.scope_kind === "all" || (c.scope_kind === "agent" && c.scope_value === job.agent))) {
        await db.from("jobs").update({ status: "cancelled", last_error: PAUSED, finished_at: new Date().toISOString() }).eq("id", job.id);
        await creditBack(job);
        return { id: job.id, ok: false, error: "paused" };
      }
    }
    // one application's AI has a ceiling (lib/credit-rules): past it, its work waits for the operator to look. what asks no
    // model goes on
    const appId = (job.payload as { applicationId?: string } | null)?.applicationId;
    if (appId && APPLICATION_AGENTS.has(job.agent) && !(FREE_WORK as readonly string[]).includes(`${job.agent}.${job.task}`) && (await applicationOverCeiling(job.user_id, appId).catch(() => false))) {
      await db
        .from("jobs")
        .update({ status: "queued", attempts: Math.max(0, job.attempts - 1), last_error: `budget: ${CEILING_REASON}`, run_at: new Date(Date.now() + 30 * 86_400_000).toISOString(), locked_at: null, locked_by: null })
        .eq("id", job.id);
      await noteRunnerWait(job, CEILING_REASON, null).catch(() => {});
      return { id: job.id, ok: false, error: "application ceiling" };
    }
    const result = await inBackground(() => handler(job));
    await db
      .from("jobs")
      .update({ status: "done", result: result ?? null, finished_at: new Date().toISOString(), last_error: null })
      .eq("id", job.id);
    if (job.agent === "recon" && job.task !== "scholarships") await shortlistFinished(job.user_id).catch(() => {});
    return { id: job.id, ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // the user's monthly ai budget is used up: park until the month resets (or their plan changes)
    if (msg.startsWith("budget:")) {
      await db
        .from("jobs")
        .update({
          status: "queued",
          attempts: Math.max(0, job.attempts - 1),
          last_error: msg,
          run_at: nextMonthStartUTC(),
          locked_at: null,
          locked_by: null,
        })
        .eq("id", job.id);
      await noteRunnerWait(job, msg, nextMonthStartUTC()).catch(() => {});
      return { id: job.id, ok: false, error: msg };
    }
    // held by the credit rules (a busy day, an applicant who's away): not the job's fault. wait without spending an
    // attempt; the hold says until when
    if (msg.startsWith("hold:")) {
      const until = (e as { until?: string })?.until;
      await db
        .from("jobs")
        .update({
          status: "queued",
          attempts: Math.max(0, job.attempts - 1),
          last_error: msg,
          run_at: until && Date.parse(until) > Date.now() ? until : new Date(Date.now() + 6 * 3600_000).toISOString(),
          locked_at: null,
          locked_by: null,
        })
        .eq("id", job.id);
      await noteRunnerWait(job, msg, until && Date.parse(until) > Date.now() ? until : new Date(Date.now() + 6 * 3600_000).toISOString()).catch(() => {});
      return { id: job.id, ok: false, error: msg };
    }
    // out of api credit: not the job's fault, and no attempt spent. in the general queue it keeps its place, since
    // nothing more is taken from there until the AI answers again. a queue of its own (WhatsApp) goes on, so there it
    // waits half an hour rather than hold up the ones behind it
    if (isBillingError(msg)) {
      const keeps = general && (await aiDown().catch(() => false));
      await db
        .from("jobs")
        .update({
          status: "queued",
          attempts: Math.max(0, job.attempts - 1),
          last_error: msg,
          ...(keeps ? {} : { run_at: new Date(Date.now() + 30 * 60_000).toISOString() }),
          locked_at: null,
          locked_by: null,
        })
        .eq("id", job.id);
      return { id: job.id, ok: false, error: "billing: waiting for api credit" };
    }
    const dead = job.attempts >= job.max_attempts;
    if (dead) await creditBack(job);
    await db
      .from("jobs")
      .update({
        status: dead ? "failed" : "queued",
        last_error: msg,
        run_at: new Date(Date.now() + 60_000 * 5 ** (job.attempts - 1)).toISOString(),
        locked_at: null,
        locked_by: null,
        finished_at: dead ? new Date().toISOString() : null,
      })
      .eq("id", job.id);
    if (dead) {
      await logEvent({
        userId: job.user_id,
        actor: "system",
        action: "job.failed",
        context: { jobId: job.id, agent: job.agent, task: job.task, error: msg },
      });
      if (job.agent === "recon" && job.task !== "scholarships") await shortlistFinished(job.user_id).catch(() => {});
      await alert(`job:${job.agent}.${job.task}:${msg.slice(0, 50)}`, `${job.agent}.${job.task} failed for good`, { user: job.user_id, job: job.id, attempts: job.attempts, error: msg }).catch(() => false);
    }
    return { id: job.id, ok: false, error: msg };
  }
}

export function isBillingError(msg: string): boolean {
  return /credit balance is too low|billing|insufficient.?credit|payment required|AI is paused until/i.test(msg);
}

// a portal job parked by the credit rules says so on its application. five applications showed "finding the
// application portal" for days in nov 2026 while their jobs waited for credits or for the month to turn. never
// written over a stop the applicant has to act on, or a pause
export async function noteRunnerWait(job: Pick<Job, "agent" | "user_id" | "payload">, msg: string, until: string | null): Promise<void> {
  if (job.agent !== "runner") return;
  const appId = (job.payload as { applicationId?: string } | null)?.applicationId;
  if (!appId) return;
  const db = admin();
  const { data: a } = await db.from("applications").select("runner_status, runner_state").eq("id", appId).eq("user_id", job.user_id).maybeSingle();
  if (!a || !(a.runner_status == null || a.runner_status === "running" || a.runner_status === "ready")) return;
  const st = (a.runner_state ?? {}) as Record<string, unknown>;
  if (st.paused) return;
  const why = runnerWaitWhy(msg);
  if (why.credits) {
    await db.from("applications").update({ runner_status: "needs_you", runner_note: why.text, runner_state: { ...st, reason: "credits", wait: null } }).eq("id", appId);
    return;
  }
  await db.from("applications").update({ runner_status: "ready", runner_note: `waiting: ${why.text}`, runner_state: { ...st, wait: { until, why: why.text } } }).eq("id", appId);
}
