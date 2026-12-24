import "server-only";
import { admin } from "@/lib/supabase/admin";
import { alert } from "@/lib/alerts";
import { type EngineState } from "@/lib/engine-types";
import { type GuardState } from "@/lib/runner-guard";
import { notify } from "@/lib/notify";

// where a run stands: what's saved between runs, how many a day, the note to staff when it stops on our side

export type RunnerState = EngineState & GuardState & { phoneFor?: string | null; phoneBack?: boolean; phoneRefused?: boolean; wantsChrome?: boolean; oursSince?: number; wrongLinks?: number; autoResumes?: { day: string; n: number }; storage_enc?: string; last_url?: string; rechecks?: number; reason?: string | null; resume_at?: number; paused?: boolean; picks?: Record<string, string>; effort?: { day: string; runs: number; since?: number }; resting?: string | null; refinds?: number; alerted?: string; wait?: { until: string | null; why: string } | null };

// the most cloud runs one application gets in a day. most need under ten; a portal the agents can't get through
// used to take 80 to 290 a day, burning model calls with nothing to show. past this, it rests until the next morning
// and the operator is told
export const RUNS_PER_DAY = 36;
export function effortToday(st: Pick<RunnerState, "effort">, now = new Date()): { day: string; runs: number; since: number; over: boolean; resumeAt: Date } {
  const day = now.toISOString().slice(0, 10);
  const runs = st.effort?.day === day ? st.effort.runs : 0;
  // the run count when a person last restarted it today (review A7)
  const since = st.effort?.day === day ? Math.min(st.effort.since ?? 0, runs) : 0;
  const resumeAt = new Date(`${day}T00:00:00Z`);
  resumeAt.setUTCDate(resumeAt.getUTCDate() + 1);
  resumeAt.setUTCHours(5, 7, 0, 0);
  return { day, runs, since, over: runs >= RUNS_PER_DAY, resumeAt };
}

// a stop on our side: the applicant sees "Ivyward is working on this school's portal"; the operator gets the detail
export async function stallAlert(applicationId: string, school: string, reason: string | null | undefined, note: string | null | undefined, url: string | null) {
  // when it stopped, once per stop: the applicant sees how long it has been, and hears when it moves again (review P6)
  const { data: row } = await admin().from("applications").select("runner_state").eq("id", applicationId).maybeSingle();
  const st = (row?.runner_state ?? {}) as RunnerState;
  if (row && !st.oursSince) await admin().from("applications").update({ runner_state: { ...st, oursSince: Date.now() } }).eq("id", applicationId);
  await alert(`runner-stall:${applicationId}:${reason ?? "stuck"}`, `${school}: the agents stopped on our side`, { application: applicationId, school, reason: reason ?? "stuck", note: note ?? "", page: url ?? "", admin: `https://tryivyward.com/admin?app=${applicationId}` }).catch(() => false);
}

// it had stopped on our side and a run is getting going again (in the cloud or in their Chrome): tell them, once per
// stop, in the app, by email and on WhatsApp where they've written lately (lib/notify), and clear the mark (review P6)
export async function movingAgain(userId: string, applicationId: string, school: string, state: RunnerState): Promise<void> {
  if (!state.oursSince) return;
  await notify({
    userId,
    key: `moving:${applicationId}:${state.oursSince}`,
    kind: "info",
    title: `Your ${school} application is moving again`,
    body: "It had stopped on our side. The agents are carrying on, and they'll ask if they need anything from you.",
    href: `/applications/${applicationId}`,
    actionLabel: "Open the application",
    email: true,
  }).catch(() => {});
  delete state.oursSince;
  await setRunner(applicationId, { runner_state: { ...state } });
}

export async function setRunner(applicationId: string, patch: Record<string, unknown>) {
  await admin().from("applications").update({ ...patch, runner_updated_at: new Date().toISOString() }).eq("id", applicationId);
}

// paused or cancelled by the applicant while agents were working: "paused" keeps progress, "cancelled" drops it
// "held": they paused all the agents from the dashboard (with their user id given): it waits for Resume
export async function userHalted(applicationId: string, userId?: string): Promise<"paused" | "cancelled" | "held" | null> {
  const { data } = await admin().from("applications").select("runner_status, runner_state").eq("id", applicationId).maybeSingle();
  if (data?.runner_status !== "idle") return userId && (await agentsHeld(userId)) ? "held" : null;
  return (data.runner_state as { paused?: boolean } | null)?.paused ? "paused" : "cancelled";
}

// the stop button on the dashboard: all the agents, or the ones that fill forms
export async function agentsHeld(userId: string): Promise<boolean> {
  const { data } = await admin().from("ripcords").select("scope_kind, scope_value").eq("user_id", userId).eq("active", true);
  return (data ?? []).some((c) => c.scope_kind === "all" || (c.scope_kind === "agent" && c.scope_value === "runner"));
}

// a live browser session is open for this application: the cloud runner leaves it alone
export async function liveActive(applicationId: string): Promise<boolean> {
  const since = new Date(Date.now() - 90_000).toISOString();
  const { data, error } = await admin().from("live_sessions").select("id").eq("application_id", applicationId).neq("status", "ended").gte("updated_at", since).limit(1);
  return !error && !!data?.length;
}
