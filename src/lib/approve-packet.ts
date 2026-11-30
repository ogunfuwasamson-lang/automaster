import "server-only";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { notify, resolve } from "@/lib/notify";
import { ATTESTATION } from "@/lib/attest";
import { extensionPaired, queueRunner } from "@/agents/runner";
import { portalNeedsChrome } from "@/lib/school-memory";

// signing an application: the applicant's attestation (lib/attest) over every piece as it stands now. the website's
// "Approve and sign" (api/applications/[id]/status) and WhatsApp's "Sign" button (lib/whatsapp-sign) both land here.

// pieces that aren't essays the applicant signs
export const NON_ESSAY = new Set(["strategy", "video_or_interview", "fee_plan", "funding_plan"]);

type Art = { id: string; kind: string; title: string; current_version: number; artifact_versions: { version: number; user_approved_at: string | null; content: string }[] };

export async function approvePacket(
  uid: string,
  id: string,
  opts: { via: "web" | "whatsapp"; approveEssays?: boolean },
): Promise<{ ok: true; runner: boolean } | { ok: false; error: string }> {
  const db = admin();
  const { data: app } = await db
    .from("applications")
    .select("id, status, program_id, artifacts(id, kind, title, current_version, artifact_versions(version, user_approved_at, content))")
    .eq("id", id)
    .eq("user_id", uid)
    .maybeSingle();
  if (!app) return { ok: false, error: "not found" };
  if (!["preparing", "ready_for_review"].includes(app.status as string)) return { ok: false, error: `can't approve a packet that is ${app.status}` };
  const essays = ((app.artifacts ?? []) as unknown as Art[]).filter((a) => !NON_ESSAY.has(a.kind));
  if (!essays.length) return { ok: false, error: "no essays yet" };
  const current = (a: Art) => a.artifact_versions.find((v) => v.version === a.current_version);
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
  if (runner) await queueRunner(uid, id);
  await resolve(uid, new RegExp(`^review(-due)?:${id}`)).catch(() => {});
  const { count: waiting } = await db.from("applications").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("status", "ready_for_review").neq("id", id);
  if (!waiting) await resolve(uid, /^review-waiting:/).catch(() => {});
  await logEvent({ userId: uid, actor: "user", action: "packet.approved", applicationId: id, programId: app.program_id as string, channel: opts.via, context: snapshot });
  return { ok: true, runner };
}

// the moment Chrome matters: a signed application is about to meet its portal, and some portals only let the
// applicant's own browser in. asked once, here, rather than as one of the setup steps
export async function askForChrome(userId: string, applicationId: string) {
  if (await extensionPaired(userId)) return;
  const { data } = await admin().from("applications").select("portal_url, programs(url, school_id, schools(name))").eq("id", applicationId).maybeSingle();
  const p = data?.programs as unknown as { url: string | null; school_id: string; schools: { name: string } } | null;
  const portal = data?.portal_url ?? p?.url ?? "";
  let host = "";
  try {
    host = portal ? new URL(portal).hostname.replace(/^www\./, "") : "";
  } catch {
    host = "";
  }
  const blocks = host && p ? await portalNeedsChrome(p.school_id, host).catch(() => null) : null;
  await notify({
    userId,
    key: "chrome:connect",
    kind: "setup",
    urgent: !!blocks,
    email: true,
    title: blocks ? `Add Ivyward to Chrome to finish ${p?.schools.name ?? "this school"}` : "Signed. One step so no school's site can stop it",
    body: blocks
      ? `${p?.schools.name ?? "This school"}'s application site doesn't let cloud browsers in, so the agents finish it in your own Chrome. The extension is free on the Chrome Web Store and takes about two minutes on a computer.`
      : "The agents take your signed application to the school's site now. A few sites only let your own browser in; with the free Ivyward extension in your Chrome they finish those too instead of stopping. About two minutes on a computer.",
    href: "/connect-chrome",
    actionLabel: "Add to Chrome",
  });
}
