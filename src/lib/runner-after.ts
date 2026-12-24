import "server-only";
import { admin } from "@/lib/supabase/admin";
import { enqueue } from "@/lib/queue";
import { logEvent, recordOutcome } from "@/lib/events";
import { host as hostOf, learn } from "@/lib/school-memory";
import { normalizeUrl } from "@/lib/portal-url";
import { notify } from "@/lib/notify";
import { chargeSubmitted } from "@/lib/billing";
import { caught, counted } from "@/lib/caught";
import { type RunnerState, RUNS_PER_DAY } from "@/lib/runner-state";

// what follows a run: an application marked submitted, or handed to the applicant's own Chrome

// the portal showed a confirmation after we pressed submit
export async function markSubmitted(userId: string, applicationId: string, programId: string | null, note: string, url: string | null, filled: number, via: string) {
  const db = admin();
  const { error } = await db.from("applications").update({ status: "submitted", runner_status: "submitted", runner_note: note, runner_live_url: null, runner_updated_at: new Date().toISOString() }).eq("id", applicationId);
  if (error) throw new Error(error.message);
  const eventId = await logEvent({ userId, actor: "agent:runner", action: "runner.submitted", applicationId, programId, channel: "portal", context: { url, filled, via } });
  await logEvent({ userId, actor: "agent:runner", action: "application.submitted", applicationId, programId, channel: "portal" });
  await recordOutcome({ userId, eventId, applicationId, kind: "proxy", label: "submitted", source: "runner" });
  await learnFromSubmission(userId, applicationId, programId).catch(counted("schoolMemory", undefined));
  await afterSubmitted(userId, applicationId);
}

// a submission is the strongest evidence there is: the apply link worked, account creation worked, and the field
// mappings the model picked got through every page. shared with the next applicant to this school.
async function learnFromSubmission(userId: string, applicationId: string, programId: string | null) {
  const { data } = await admin().from("applications").select("portal_url, runner_state, programs(school_id)").eq("id", applicationId).maybeSingle();
  const schoolId = (data?.programs as unknown as { school_id: string } | null)?.school_id;
  if (!data || !schoolId) return;
  const st = (data.runner_state ?? {}) as RunnerState;
  const portal = normalizeUrl(data.portal_url);
  if (portal && programId) await learn(userId, schoolId, "apply_url", programId, { url: portal });
  const h = hostOf(portal ?? st.last_url ?? "");
  if (!h) return;
  // an account made on their own phone, because the site turned the cloud away, says nothing about signing up from the cloud
  if (st.accountAt && !st.phoneFor) await learn(userId, schoolId, "portal", `${h}:signup_ok`, {});
  for (const [label, key] of Object.entries(st.picks ?? {}).slice(0, 150)) await learn(userId, schoolId, "field", `${h}|${label}`, { sheet_key: key });
}

// once something goes in: a scholarship is marked applied; a program gets its school's separate scholarship forms checked
export async function afterSubmitted(userId: string, applicationId: string, opts: { byAgents?: boolean } = {}) {
  const db = admin();
  // the school has it: its credits are spent now. one the applicant marked as sent themselves spends only what was set
  // aside (the status route)
  if (opts.byAgents !== false) {
    await chargeSubmitted(userId, applicationId).catch(caught("payments", undefined));
  }
  await db.from("user_funding").update({ status: "applied" }).eq("user_id", userId).eq("application_id", applicationId);
  const { data } = await db.from("applications").select("programs(degree)").eq("id", applicationId).maybeSingle();
  if ((data?.programs as unknown as { degree?: string } | null)?.degree === "Scholarship") return;
  await enqueue({ userId, agent: "closer", task: "school_scholarships", payload: { applicationId }, idempotencyKey: `school_scholarships:${applicationId}` }).catch(counted("formFilling", null));
}

// the applicant's chrome extension has checked in within the last few minutes
export async function extensionOnline(userId: string): Promise<boolean> {
  const since = new Date(Date.now() - 4 * 60_000).toISOString();
  const { count } = await admin().from("runner_tokens").select("id", { count: "exact", head: true }).eq("user_id", userId).is("revoked_at", null).gte("last_used_at", since);
  return (count ?? 0) > 0;
}

// portals that refuse a cloud browser (bot walls, blocked sign-ups) usually accept the applicant's own chrome:
// move the job there. the extension picks it up within a minute.
export const BLOCKED_REASONS = new Set(["captcha", "account", "blocked"]);
export async function handOffToChrome(userId: string, applicationId: string, state: RunnerState, why: string) {
  const online = await extensionOnline(userId);
  await admin()
    .from("applications")
    .update({
      runner_mode: "extension",
      runner_status: "ready",
      runner_note: online ? "moved to your Chrome: this portal blocks cloud browsers. It carries on there within a minute" : "moved to your Chrome: this portal blocks cloud browsers. It carries on as soon as Chrome is open on your computer",
      runner_state: { ...state, reason: null, rechecks: 0, samePageCount: 0, storage_enc: undefined },
      runner_session_id: null,
      runner_live_url: null,
      runner_updated_at: new Date().toISOString(),
    })
    .eq("id", applicationId);
  await logEvent({ userId, actor: "agent:runner", action: "runner.moved_to_chrome", applicationId, channel: "portal", context: { why } });
  if (!online) {
    const { data } = await admin().from("applications").select("programs(schools(name))").eq("id", applicationId).maybeSingle();
    const school = (data?.programs as unknown as { schools: { name: string } } | null)?.schools.name ?? "a school";
    await notify({ userId, key: `chrome:${applicationId}`, kind: "info", title: `Open Chrome to finish ${school}`, body: `${school}'s portal blocks cloud browsers, so the agents will finish it in your Chrome. Open Chrome on the computer where you connected Ivyward and they carry on by themselves.`, href: `/applications/${applicationId}`, actionLabel: "See the application", urgent: true, email: true }).catch(counted("sending", undefined));
  }
}

// called when a packet is signed (and from "send to runner")
// queue the portal agent again. it keeps everything it learned on the portal (where it got to, its session
// cookies, the account it made, the fields it matched), so "Try again" carries on instead of starting over.
// only the per-run counters and the reason it last stopped are cleared. fresh: start from the portal link.
export function carryOver(st: RunnerState, fresh = false): RunnerState {
  return {
    ...st,
    ...(fresh ? { last_url: undefined, lastFingerprint: undefined, visited: [] } : {}),
    steps: 0,
    navCalls: 0,
    visionCalls: 0,
    samePageCount: 0,
    rechecks: 0,
    reason: null,
    paused: false,
    resume_at: undefined,
    reset: undefined,
    missing: [],
    questions: [],
    // "Try again" earns one more full look at a page the agents stopped on before
    stuckRepeats: Math.min(st.stuckRepeats ?? 0, 1),
    decided: [], // new answers in the profile: every field gets a fresh look
    navHistory: (st.navHistory ?? []).slice(-8),
    // someone pressed Try again or Resume (or paid): a few more runs today even past the day's cap, and full-size
    // looks again (review A7: `since`)
    effort: st.effort ? { ...st.effort, runs: Math.min(st.effort.runs, RUNS_PER_DAY - 6), since: Math.min(st.effort.runs, RUNS_PER_DAY - 6) } : st.effort,
    resting: null,
  };
}
