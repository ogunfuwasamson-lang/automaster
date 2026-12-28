import "server-only";
import { admin } from "@/lib/supabase/admin";
import { enqueue } from "@/lib/queue";
import { logEvent } from "@/lib/events";
import { chunks, every } from "@/lib/paging";

// reasons a submission stops that the applicant fixes in Ivyward itself (a missing profile detail, an
// unanswered question, a missing document). when their profile or documents change, the agents pick these
// up again on their own: nobody should have to press "try again" after filling in what was asked.
// "stuck" (the agents couldn't find their way on a page) is not one of them: no profile change moves a page the
// agents can't navigate, and restarting those on every profile save looped one portal 475 times in nine days
const FIXABLE_IN_APP = new Set(["question", "missing"]);
// automatic restarts per application per day, whatever triggers them
export const AUTO_RESUMES_PER_DAY = 3;

export function autoResumeAllowed(st: { autoResumes?: { day: string; n: number } }, now = new Date()): boolean {
  const day = now.toISOString().slice(0, 10);
  return !st.autoResumes || st.autoResumes.day !== day || st.autoResumes.n < AUTO_RESUMES_PER_DAY;
}
export function countAutoResume(st: { autoResumes?: { day: string; n: number } }, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  return { day, n: st.autoResumes?.day === day ? st.autoResumes.n + 1 : 1 };
}

export async function resumeAfterProfileChange(userId: string, what: string): Promise<number> {
  const db = admin();
  const { data } = await db
    .from("applications")
    .select("id, runner_status, runner_state, runner_note, runner_updated_at")
    .eq("user_id", userId)
    .eq("status", "packet_approved")
    .in("runner_status", ["needs_you", "failed"]);
  let n = 0;
  for (const a of data ?? []) {
    const st = (a.runner_state ?? {}) as { reason?: string; missing?: string[]; last_url?: string; autoResumes?: { day: string; n: number } };
    const fixable = FIXABLE_IN_APP.has(st.reason ?? "") || (st.missing?.length ?? 0) > 0 || /in profile|your profile|upload it|add your|doesn't cover/i.test(a.runner_note ?? "");
    if (!fixable || !autoResumeAllowed(st)) continue;
    // keep where the portal was and the session cookies; forget what was missing so it's checked fresh
    await db
      .from("applications")
      .update({
        runner_status: "ready",
        runner_note: "picking up your profile update",
        runner_state: { ...st, missing: [], questions: [], samePageCount: 0, reason: null, rechecks: 0, autoResumes: countAutoResume(st) },
        runner_updated_at: new Date().toISOString(),
      })
      .eq("id", a.id);
    await enqueue({ userId, agent: "runner", task: "run", payload: { applicationId: a.id } });
    await logEvent({ userId, actor: "system", action: "runner.resumed", applicationId: a.id, context: { after: what } });
    n++;
  }
  return n;
}

// the safety net, run by the worker: a stopped submission that profile changes could fix, where the profile or
// documents changed after it stopped, is picked up again even if no save path called resumeAfterProfileChange.
export async function sweepResumable(): Promise<number> {
  const db = admin();
  const { data: apps } = await db
    .from("applications")
    .select("id, user_id, runner_state, runner_note, runner_updated_at")
    .eq("status", "packet_approved")
    .eq("runner_status", "needs_you")
    .limit(500);
  const users = [...new Set((apps ?? []).map((a) => a.user_id as string))];
  if (!users.length) return 0;
  // 200 people a request (up to 500 ids in one address could fail), every document (not the first 1,000)
  const changed = new Map<string, string>();
  for (const ids of chunks(users)) {
    const [profs, docs] = await Promise.all([
      every<{ id: string; updated_at: string }>((a, b) => db.from("profiles").select("id, updated_at").in("id", ids).order("id").range(a, b)),
      every<{ id: string; user_id: string; created_at: string }>((a, b) => db.from("documents").select("id, user_id, created_at").in("user_id", ids).order("id").range(a, b)),
    ]);
    for (const p of profs) changed.set(p.id, p.updated_at);
    for (const d of docs) if ((changed.get(d.user_id) ?? "") < d.created_at) changed.set(d.user_id, d.created_at);
  }
  let n = 0;
  for (const u of users) {
    const stale = (apps ?? []).some((a) => a.user_id === u && (changed.get(u) ?? "") > (a.runner_updated_at ?? ""));
    if (stale) n += await resumeAfterProfileChange(u, "sweep");
  }
  return n;
}

// the other safety net: an application marked ready (or running) for the cloud runner with no runner job behind it. this
// happens when the job was cancelled while the agents were paused ("Pause all") and nothing queued it again, or when a
// job was cleared or lost between two runs: a signed application sat on "working on it" from 19 dec 2026 with nothing
// working. a run is never quiet for half an hour. skipped while that applicant's agents are still paused.
export async function sweepOrphans(): Promise<number> {
  const db = admin();
  const quiet = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  const { data: found } = await db
    .from("applications")
    .select("id, user_id, runner_status, runner_updated_at")
    .eq("status", "packet_approved")
    .in("runner_status", ["ready", "running"])
    .eq("runner_mode", "cloud")
    .lt("runner_updated_at", quiet(10))
    .limit(200);
  const apps = (found ?? []).filter((a) => a.runner_status === "ready" || (a.runner_updated_at as string) < quiet(30));
  if (!apps.length) return 0;
  const users = [...new Set(apps.map((a) => a.user_id as string))];
  const [{ data: cords }, open] = await Promise.all([
    db.from("ripcords").select("user_id, scope_kind, scope_value").in("user_id", users).eq("active", true),
    every<{ id: string; payload: unknown }>((a, b) => db.from("jobs").select("id, payload").eq("agent", "runner").in("status", ["queued", "running"]).in("user_id", users).order("id").range(a, b)),
  ]);
  // someone driving it in the live browser has it, not a job
  const { data: driving } = await db.from("live_sessions").select("application_id").in("application_id", apps.map((a) => a.id as string)).neq("status", "ended").gte("updated_at", quiet(5));
  const live = new Set((driving ?? []).map((l) => l.application_id as string));
  const paused = new Set((cords ?? []).filter((c) => c.scope_kind === "all" || (c.scope_kind === "agent" && c.scope_value === "runner")).map((c) => c.user_id as string));
  const busy = new Set(open.map((j) => (j.payload as { applicationId?: string })?.applicationId).filter(Boolean));
  let n = 0;
  for (const a of apps) {
    if (paused.has(a.user_id) || busy.has(a.id) || live.has(a.id)) continue;
    // stamped, so a run that ends straight away isn't queued again every minute
    await db.from("applications").update({ runner_updated_at: new Date().toISOString() }).eq("id", a.id);
    await enqueue({ userId: a.user_id, agent: "runner", task: "run", payload: { applicationId: a.id } });
    await logEvent({ userId: a.user_id, actor: "system", action: "runner.requeued", applicationId: a.id, context: { why: `${a.runner_status} with no job` } });
    n++;
  }
  return n;
}

// the note on every job a pause took out of the queue, so "Resume" can tell them from the ones cancelled for good
export const PAUSED = "paused by you";

// "Pause all": the work that's waiting stops now, not only what comes next. the morning digest still goes
export async function holdWork(userId: string): Promise<void> {
  const { error } = await admin()
    .from("jobs")
    .update({ status: "cancelled", last_error: PAUSED, finished_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("status", "queued")
    .neq("task", "digest");
  if (error) throw new Error(error.message);
}

type Held = { id: string; agent: string; task: string; payload: unknown; run_at: string };
// two jobs for the same work that are both due would only do it twice; set for later, each keeps its own time
const same = (j: Held) => `${j.agent}.${j.task}:${JSON.stringify(j.payload)}${Date.parse(j.run_at) > Date.now() ? `@${j.run_at}` : ""}`;

// "Resume" after "Pause all": the jobs the pause took out go back where they were in line, however long they had waited
// (portal runs are covered by sweepOrphans). it used to look only at jobs made in the two days before the pause, so
// pausing for eight seconds lost four papers that had waited longer than that (27 dec 2026).
// `pausedAt`: when the earliest of the pauses being released began
export async function requeueAfterPause(userId: string, pausedAt: string): Promise<number> {
  const db = admin();
  const cancelled = () => db.from("jobs").select("id, agent, task, payload, run_at").eq("user_id", userId).eq("status", "cancelled").neq("agent", "runner").neq("task", "digest");
  const [held, old, open] = await Promise.all([
    cancelled().eq("last_error", PAUSED).gte("finished_at", pausedAt).order("run_at").limit(1000),
    // a pause from before the note was written (28 dec 2026): what was made shortly before it, as then
    cancelled().is("last_error", null).is("finished_at", null).gte("created_at", new Date(Date.parse(pausedAt) - 2 * 86_400_000).toISOString()).order("run_at").limit(200),
    db.from("jobs").select("id, agent, task, payload, run_at").eq("user_id", userId).in("status", ["queued", "running"]).limit(1000),
  ]);
  const failed = held.error ?? old.error ?? open.error;
  if (failed) throw new Error(failed.message);
  // the same work once: asked for again while paused, or come due every day of a long pause
  const seen = new Set(((open.data ?? []) as Held[]).map(same));
  const back: string[] = [];
  for (const j of [...(held.data ?? []), ...(old.data ?? [])] as Held[]) {
    if (seen.has(same(j))) continue;
    seen.add(same(j));
    back.push(j.id);
  }
  for (const ids of chunks(back)) {
    const { error } = await db.from("jobs").update({ status: "queued", attempts: 0, last_error: null, finished_at: null, locked_at: null, locked_by: null }).in("id", ids);
    if (error) throw new Error(error.message);
  }
  return back.length;
}

// gmail just got connected: the submissions waiting on an email (a verification code, a sign-up PIN, a password
// reset) can go on by themselves now. picked up once, whatever the daily restart count.
export async function resumeAfterMailConnected(userId: string): Promise<number> {
  const db = admin();
  const { data } = await db
    .from("applications")
    .select("id, runner_state, runner_note, runner_mode")
    .eq("user_id", userId)
    .eq("status", "packet_approved")
    .in("runner_status", ["needs_you", "failed"]);
  let n = 0;
  for (const a of data ?? []) {
    const st = (a.runner_state ?? {}) as Record<string, unknown> & { reason?: string };
    const waiting = ["verification", "login", "account"].includes(st.reason ?? "") || /gmail|verification|password|email/i.test(a.runner_note ?? "");
    // a form on their phone carries on there, and asks for its code itself (lib/phone)
    if (!waiting || a.runner_mode === "phone") continue;
    await db
      .from("applications")
      .update({ runner_status: "ready", runner_mode: "cloud", runner_note: "the school's email is in: carrying on", runner_state: { ...st, reason: null, samePageCount: 0, stuckRepeats: 0, reset: undefined, lookedForReset: false }, runner_updated_at: new Date().toISOString() })
      .eq("id", a.id);
    await enqueue({ userId, agent: "runner", task: "run", payload: { applicationId: a.id } });
    await logEvent({ userId, actor: "system", action: "runner.resumed", applicationId: a.id, context: { after: "gmail connected" } });
    n++;
  }
  return n;
}
