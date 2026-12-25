import "server-only";
import { anyLeftOut, leftOut } from "@/lib/left-out";
import { notify } from "@/lib/notify";
import { setRunner } from "@/lib/runner-state";
import { schoolSites } from "@/lib/school-sites";
import { isShowAccount, SHOW_NOTE } from "@/lib/show-account";
import { admin } from "@/lib/supabase/admin";

// when no agent may open a school's site for an application, whoever would open it: our browser (agents/index), the live
// browser (api/live), a phone or Chrome (api/runner/engine). "test" is the stores' reviewers' account, "byhand" a university that asked us to stay
// away. the applicant sees which, and what to do instead (lib/portal-progress)
export type Away = { reason: "test" | "byhand"; note: string };
export const BY_HAND = "This school asks applicants to fill in its form without an agent, so this part is yours. Open its site, copy your answers across, then tell us it's sent";

export async function keptAway(userId: string, applicationId: string | null | undefined): Promise<Away | null> {
  if (await isShowAccount(userId)) return { reason: "test", note: SHOW_NOTE };
  if (applicationId && anyLeftOut() && leftOut(await schoolSites(userId, applicationId))) return { reason: "byhand", note: BY_HAND };
  return null;
}

// signed, and with the agents. a job can come round late, for one that has been sent, paused or dropped meanwhile
const WITH_AGENTS = ["ready", "running", "needs_you", "failed"];

/** Leaves the application with the applicant, and says why. They signed it for the agents to send, so they hear that it's
 * theirs to send after all. One the agents don't have any more stays as it is, and nobody is told anything. */
export async function keepAway(userId: string, applicationId: string, away: Away): Promise<void> {
  const { data } = await admin().from("applications").select("status, runner_status, runner_state, programs(schools(name))").eq("id", applicationId).eq("user_id", userId).maybeSingle();
  if (data?.status !== "packet_approved" || !WITH_AGENTS.includes(data.runner_status as string)) return;
  await setRunner(applicationId, { runner_status: "needs_you", runner_note: away.note, runner_live_url: null, runner_state: { ...((data.runner_state ?? {}) as Record<string, unknown>), reason: away.reason, wait: null, resting: null } });
  if (away.reason !== "byhand") return;
  const school = (data.programs as unknown as { schools: { name: string } | null } | null)?.schools?.name ?? "Your school";
  await notify({
    userId,
    key: `byhand:${applicationId}`,
    kind: "reminder",
    urgent: true,
    email: true,
    title: `Fill in ${school}'s form yourself`,
    body: "This school asks applicants to do it without an agent. Your answers are ready to copy. Tell us when it's sent, and your agents carry on from there.",
    href: `/applications/${applicationId}#portal`,
    actionLabel: "Open it",
  });
}
