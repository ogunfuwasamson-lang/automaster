import "server-only";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { notify, resolve } from "@/lib/notify";
import { ATTESTATION } from "@/lib/attest";
import { queueRunner } from "@/agents/runner";
import { appStoreUrl, ownDeviceAsk } from "@/lib/app-store";
import { ownBrowser } from "@/lib/phone";
import { host as hostOf, portalNeedsChrome } from "@/lib/school-memory";
import { closedNow, type Closed } from "@/lib/deadline-check";
import { BASICS, basicsMissing } from "@/lib/form-basics";
import type { PortalDetails } from "@/lib/portal-fields";
import { counted } from "@/lib/caught";
import { noEssays } from "@/lib/no-essays";
import { unmatched } from "@/lib/essay-questions";
import { closeAsks } from "@/lib/essay-ask";
import { askForAccount } from "@/lib/school-account";

// signing an application: the applicant's attestation (lib/attest) over every piece as it stands now. the website's
// "Approve and sign" (api/applications/[id]/status) and WhatsApp's "Sign" button (lib/whatsapp-sign) both land here.

// pieces that aren't essays the applicant signs
export const NON_ESSAY = new Set(["strategy", "video_or_interview", "fee_plan", "funding_plan"]);

type Art = { id: string; kind: string; title: string; current_version: number; artifact_versions: { version: number; user_approved_at: string | null; content: string; author?: string | null; critique?: unknown }[] };

export async function approvePacket(
  uid: string,
  id: string,
  opts: { via: "web" | "whatsapp"; approveEssays?: boolean; noEssay?: boolean }, // noEssay: they looked, and the school asks for none
): Promise<{ ok: true; runner: boolean } | { ok: false; error: string; closed?: Closed; missing?: string[] }> {
  const db = admin();
  const { data: app } = await db
    .from("applications")
    .select("id, status, program_id, artifacts(id, kind, title, current_version, artifact_versions(version, user_approved_at, content, author, critique))")
    .eq("id", id)
    .eq("user_id", uid)
    .maybeSingle();
  if (!app) return { ok: false, error: "not found" };
  if (!["preparing", "ready_for_review"].includes(app.status as string)) return { ok: false, error: `can't approve a packet that is ${app.status}` };
  const essays = ((app.artifacts ?? []) as unknown as Art[]).filter((a) => !NON_ESSAY.has(a.kind));
  // a school that asks for nothing to be written has nothing to approve here (lib/no-essays)
  if (!essays.length) {
    const none = await noEssays(id);
    if (!none) return { ok: false, error: "your agents are still finding out what this school asks for" };
    if (none === "unsure" && !opts.noEssay) return { ok: false, error: "we couldn't confirm whether this school wants an essay. look at its application page first, then tick the box" };
  }
  const current = (a: Art) => a.artifact_versions.find((v) => v.version === a.current_version);
  // they're about to sign that every fact in it is true: a line we can't find in what they told us is changed or taken out
  // first (lib/essay-questions)
  const doubtful = essays.filter((a) => unmatched(current(a)).length);
  if (doubtful.length) return { ok: false, error: `something in ${doubtful.map((a) => `"${a.title}"`).join(" and ")} isn't in your profile. open the application, and change those lines or take them out first` };
  let pending = essays.filter((a) => !current(a)?.user_approved_at);
  // WhatsApp sends the whole packet as one document and one tap signs it: that tap approves each piece as it stands
  if (pending.length && opts.approveEssays) {
    const at = new Date().toISOString();
    for (const a of pending) {
      const { error } = await db.from("artifact_versions").update({ user_approved_at: at }).eq("artifact_id", a.id).eq("version", a.current_version);
      if (error) return { ok: false, error: error.message };
      await logEvent({ userId: uid, actor: "user", action: "artifact.approved", applicationId: id, channel: opts.via, context: { title: a.title, version: a.current_version } });
    }
    pending = [];
  }
  if (pending.length) return { ok: false, error: `approve these first: ${pending.map((p) => p.title).join(", ")}` };
  // is the round it's for still open? half the signed applications that never went in had closed by the day they were
  // signed (audit, 22 dec 2026)
  const closed = await closedNow(id).catch(counted("signing", null));
  if (closed) return { ok: false, error: closed.line, closed };
  // what every form asks for on its first page, before the agents are standing on it
  const missing = await missingBasics(uid);
  if (missing.length) return { ok: false, error: `the school's form also asks for your ${listOf(missing)}`, missing };
  const snapshot = {
    approved_at: new Date().toISOString(),
    via: opts.via,
    pieces: essays.map((a) => ({ artifact_id: a.id, title: a.title, version: a.current_version, words: (current(a)?.content.match(/\S+/g) ?? []).length })),
  };
  if (app.status === "preparing") await db.from("applications").update({ status: "ready_for_review" }).eq("id", id);
  // the attestation is the applicant's signature; with it the runner can take the packet to the portal
  const { data: grant } = await db.from("grants").select("mode").eq("user_id", uid).eq("capability", "submit").maybeSingle();
  const { error } = await db
    .from("applications")
    .update({ status: "packet_approved", packet_approved_at: snapshot.approved_at, packet_snapshot: { ...snapshot, attestation: ATTESTATION }, attested_at: snapshot.approved_at, attestation: ATTESTATION, runner_status: "idle", runner_note: null })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  const runner = grant?.mode === "auto";
  if (runner) {
    await queueRunner(uid, id);
    // no account on the school's site yet: that's the next step, and it's theirs (lib/school-account)
    await askForAccount(uid, id).catch(counted("signing", false));
  }
  await closeAsks(uid, id).catch(counted("signing", undefined));
  await resolve(uid, new RegExp(`^review(-due)?:${id}`)).catch(counted("signing", undefined));
  const { count: waiting } = await db.from("applications").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("status", "ready_for_review").neq("id", id);
  if (!waiting) await resolve(uid, /^review-waiting:/).catch(counted("signing", undefined));
  await logEvent({ userId: uid, actor: "user", action: "packet.approved", applicationId: id, programId: app.program_id as string, channel: opts.via, context: snapshot });
  return { ok: true, runner };
}

const listOf = (keys: string[]) => {
  const names = keys.map((k) => BASICS.find((b) => b.key === k)?.say ?? k.replace(/_/g, " "));
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
};

// the first-page details not on file yet (lib/form-basics)
export async function missingBasics(uid: string): Promise<string[]> {
  const { data, error } = await admin().from("profiles").select("portal_details").eq("id", uid).maybeSingle();
  if (error) return []; // can't tell: the form filler asks later, as before
  return basicsMissing((data?.portal_details ?? {}) as PortalDetails);
}

// the moment Chrome matters: a signed application is about to meet its portal, and some portals only let the
// applicant's own browser in. asked once, here, rather than as one of the setup steps
export async function askForChrome(userId: string, applicationId: string) {
  if (await ownBrowser(userId)) return; // the phone app or Chrome: either gets the form through
  const { data } = await admin().from("applications").select("portal_url, programs(url, school_id, schools(name))").eq("id", applicationId).maybeSingle();
  const p = data?.programs as unknown as { url: string | null; school_id: string; schools: { name: string } } | null;
  const host = hostOf(data?.portal_url ?? p?.url ?? "");
  const blocks = host && p ? await portalNeedsChrome(p.school_id, host).catch(counted("signing", null)) : null;
  const ask = ownDeviceAsk(p?.schools.name ?? "this school");
  await notify({
    userId,
    key: "chrome:connect",
    kind: "setup",
    urgent: !!blocks,
    email: true,
    title: blocks ? ask.title : "Signed. One step so no school's site can stop it",
    body: blocks
      ? ask.body
      : appStoreUrl()
        ? "The agents take your signed application to the school's site now. A few sites only trust your own device; with the free Ivyward app they finish those on your phone instead of stopping."
        : "The agents take your signed application to the school's site now. A few sites only let your own browser in; with the free Ivyward extension in your Chrome they finish those too instead of stopping. About two minutes on a computer.",
    href: ask.href,
    actionLabel: ask.action,
  });
}
