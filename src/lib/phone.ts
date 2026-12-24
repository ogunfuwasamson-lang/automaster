import "server-only";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { notify, resolve } from "@/lib/notify";
import { extensionPaired } from "@/lib/extension-paired";
import { BLOCKED_REASONS, handOffToChrome } from "@/lib/runner-after";
import { type RunnerState } from "@/lib/runner-state";

// a school's form filled in on the applicant's own phone, inside the Ivyward app. some application sites turn cloud
// browsers away, and most applicants have no computer to put the Chrome extension on. the engine the cloud and Chrome use
// drives the app's own browser there (phone/), and asks this server for what it needs (api/runner/engine).

// the app is on their phone, signed in, and in use lately
export async function appInstalled(userId: string): Promise<boolean> {
  const since = new Date(Date.now() - 45 * 86_400_000).toISOString();
  const { count, error } = await admin().from("app_installs").select("install_id", { count: "exact", head: true }).eq("user_id", userId).eq("fills_forms", true).is("signed_out_at", null).gte("last_seen_at", since);
  return !error && (count ?? 0) > 0;
}

// where a form the cloud can't open goes. the app on their phone by default, even with Chrome open: it's at hand, and
// it's where they press Submit (founder's rule, 23 dec 2026). Chrome on a computer is for people without the app, for a
// site that turns phones away too, and for a form they chose to finish there
export async function ownBrowser(userId: string, st: Pick<RunnerState, "phoneRefused" | "wantsChrome"> = {}): Promise<"chrome" | "phone" | null> {
  if (st.wantsChrome && (await extensionPaired(userId))) return "chrome";
  if (!st.phoneRefused && (await appInstalled(userId))) return "phone";
  return (await extensionPaired(userId)) ? "chrome" : null;
}

// the site won't have the cloud: move the form to the applicant's own browser. null: they have neither yet
export async function handOff(userId: string, applicationId: string, state: RunnerState, why: string, reason?: string | null): Promise<"moved_to_chrome" | "moved_to_phone" | null> {
  const to = await ownBrowser(userId, state);
  if (!to) return null;
  if (to === "chrome") {
    await handOffToChrome(userId, applicationId, state, why);
    return "moved_to_chrome";
  }
  await logEvent({ userId, actor: "agent:runner", action: "runner.moved_to_phone", applicationId, channel: "portal", context: { why } });
  await waitForPhone(userId, applicationId, { ...state, phoneFor: reason ?? state.phoneFor ?? "blocked", storage_enc: undefined }, FINISH_THERE, { email: true });
  return "moved_to_phone";
}

const FINISH_THERE = "this school's site only trusts your own device: finish it in the app on your phone";

// the app has arrived on their phone: forms that were waiting for a computer, or stopped where a site turns the cloud
// away, can be finished there from now on. one they sent to Chrome themselves stays in Chrome
export async function bringToPhone(userId: string): Promise<string[]> {
  const { data, error } = await admin()
    .from("applications")
    .select("id, runner_mode, runner_status, runner_state")
    .eq("user_id", userId)
    .eq("status", "packet_approved")
    .in("runner_mode", ["cloud", "extension"])
    .in("runner_status", ["ready", "needs_you"])
    .limit(200);
  if (error) throw new Error(`forms for the phone: ${error.message}`);
  const ids: string[] = [];
  for (const a of data ?? []) {
    const st = (a.runner_state ?? {}) as RunnerState;
    if (st.phoneRefused || st.wantsChrome || st.paused) continue;
    if (a.runner_mode !== "extension" && !(a.runner_status === "needs_you" && BLOCKED_REASONS.has(st.reason ?? ""))) continue;
    await waitForPhone(userId, a.id as string, { ...st, phoneFor: st.reason && BLOCKED_REASONS.has(st.reason) ? st.reason : (st.phoneFor ?? "blocked"), storage_enc: undefined }, FINISH_THERE, { quiet: true });
    ids.push(a.id as string);
  }
  if (!ids.length) return ids;
  await logEvent({ userId, actor: "agent:runner", action: "runner.moved_to_phone", channel: "portal", context: { why: "the app is on their phone now", count: ids.length } });
  await Promise.all(["chrome:connect", "connect-chrome", ...ids.map((id) => `chrome:${id}`)].map((key) => resolve(userId, key)));
  return ids;
}

// nothing runs on a phone by itself: the applicant opens the form and the agents fill it in. until then it's their turn
export async function waitForPhone(userId: string, applicationId: string, state: RunnerState, note: string, o: { email?: boolean; quiet?: boolean } = {}) {
  const db = admin();
  await db
    .from("applications")
    .update({
      runner_mode: "phone",
      runner_status: "needs_you",
      runner_note: note,
      runner_state: { ...state, reason: "phone", rechecks: 0, samePageCount: 0, resume_at: null },
      runner_session_id: null,
      runner_live_url: null,
      runner_updated_at: new Date().toISOString(),
    })
    .eq("id", applicationId);
  if (o.quiet) return;
  const { data } = await db.from("applications").select("programs(schools(name))").eq("id", applicationId).maybeSingle();
  const school = (data?.programs as unknown as { schools: { name: string } } | null)?.schools.name ?? "Your school";
  const started = !!state.formPages?.length || !!state.signedIn;
  await notify({
    userId,
    key: `phone:${applicationId}`,
    kind: "reminder",
    urgent: true,
    email: o.email,
    title: started ? `Carry on with ${school}'s form` : `Finish ${school} on your phone`,
    body: started
      ? "Your place is kept. Open it in the Ivyward app and your agents carry on from the same page. You press Submit."
      : `${school}'s site only trusts your own device. Open it in the Ivyward app and your agents fill in the form there. You press Submit.`,
    href: `/applications/${applicationId}#portal`,
    actionLabel: started ? "Carry on" : "Open the form",
  });
}

export const phoneStarted = (userId: string, applicationId: string) => resolve(userId, `phone:${applicationId}`);

// a form left halfway: the app was closed, or the phone went to sleep. its last saved page is kept, and it's the
// applicant's turn again. every step on the phone touches runner_updated_at, so ten quiet minutes means nobody is there
export async function sweepPhones(now = new Date()): Promise<number> {
  const { data } = await admin()
    .from("applications")
    .select("id, user_id, runner_state")
    .eq("status", "packet_approved")
    .eq("runner_mode", "phone")
    .in("runner_status", ["ready", "running"])
    .lt("runner_updated_at", new Date(now.getTime() - 10 * 60_000).toISOString())
    .limit(200);
  for (const a of data ?? []) await waitForPhone(a.user_id as string, a.id as string, (a.runner_state ?? {}) as RunnerState, "your place is kept: carry on in the app on your phone");
  return data?.length ?? 0;
}
