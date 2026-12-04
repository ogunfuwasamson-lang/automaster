import "server-only";
import { admin } from "@/lib/supabase/admin";
import { enqueue } from "@/lib/queue";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";

// people the applicant asked Ivyward to approach for money towards their studies (founder's idea, 4 dec 2026): a
// manager, the employer, a former boss or mentor. the applicant adds each one, with their consent to be contacted;
// the agents draft a personal email; the applicant reads it and sends it from their own Gmail (lib/policy:
// email.personal is always theirs); one follow-up at most; replies are read and the plan's funding gap updated.

export const MAX_SPONSORS = 8;
export const RELATIONSHIPS = ["manager", "employer", "former_boss", "mentor", "other"] as const;
export type Relationship = (typeof RELATIONSHIPS)[number];
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i;

export async function addSponsor(
  userId: string,
  s: { name: string; email: string; relationship: Relationship; organization?: string; role?: string; ask?: string; applicationId?: string | null },
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const db = admin();
  const email = s.email.trim().toLowerCase();
  if (!EMAIL.test(email)) return { ok: false, error: "that email address doesn't look right" };
  const { data: me } = await db.auth.admin.getUserById(userId);
  if (me.user?.email?.toLowerCase() === email) return { ok: false, error: "that's your own address: add the person you want to ask" };
  const { count } = await db.from("sponsor_contacts").select("id", { count: "exact", head: true }).eq("user_id", userId);
  if ((count ?? 0) >= MAX_SPONSORS) return { ok: false, error: `up to ${MAX_SPONSORS} people: remove one to add another` };
  const { data, error } = await db
    .from("sponsor_contacts")
    .insert({ user_id: userId, application_id: s.applicationId ?? null, name: s.name.trim().slice(0, 120), email, relationship: s.relationship, organization: s.organization?.trim().slice(0, 160) || null, role: s.role?.trim().slice(0, 120) || null, ask: s.ask?.trim().slice(0, 600) || null })
    .select("id")
    .single();
  if (error) return { ok: false, error: /duplicate|unique/i.test(error.message) ? "you've already added that address" : error.message };
  await logEvent({ userId, actor: "user", action: "sponsor.added", applicationId: s.applicationId ?? null, context: { contactId: data.id, relationship: s.relationship } });
  await enqueue({ userId, agent: "sponsor", task: "draft", payload: { contactId: data.id, applicationId: s.applicationId ?? null }, idempotencyKey: `sponsor-draft:${data.id}` });
  return { ok: true, id: data.id as string };
}

// removed by the applicant: the contact and its unsent draft go (anything already sent stays in Messages)
export async function removeSponsor(userId: string, id: string): Promise<boolean> {
  const db = admin();
  const { data: c } = await db.from("sponsor_contacts").select("id, message_id").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!c) return false;
  if (c.message_id) await db.from("messages").update({ status: "cancelled" }).eq("id", c.message_id).eq("user_id", userId).eq("status", "draft");
  await db.from("sponsor_contacts").delete().eq("id", id).eq("user_id", userId);
  await logEvent({ userId, actor: "user", action: "sponsor.removed", context: { contactId: id } });
  return true;
}

// the outbox sent an email to a sponsor (lib/outbox): where that request stands now
export async function markSent(userId: string, messageId: string, followup: boolean) {
  const now = new Date().toISOString();
  await admin()
    .from("sponsor_contacts")
    .update({ status: followup ? "followed_up" : "sent", last_contacted_at: now, updated_at: now })
    .eq("user_id", userId)
    .eq("message_id", messageId);
}

// a reply came in (lib/inbox): yes with an amount is a pledge; no ends it; a question waits for the applicant
export async function recordReply(userId: string, contactId: string, r: { answer: string; pledgeUsd: number; summary: string }) {
  const db = admin();
  const { data: c } = await db.from("sponsor_contacts").select("id, name, application_id").eq("id", contactId).eq("user_id", userId).maybeSingle();
  if (!c) return;
  const status = r.answer === "yes" ? (r.pledgeUsd > 0 ? "pledged" : "replied") : r.answer === "no" ? "declined" : "replied";
  await db
    .from("sponsor_contacts")
    .update({ status, reply_summary: r.summary.slice(0, 500), ...(r.pledgeUsd > 0 ? { pledge_usd: Math.round(r.pledgeUsd) } : {}), updated_at: new Date().toISOString() })
    .eq("id", contactId);
  await logEvent({ userId, actor: "agent:inbox", action: `sponsor.${status}`, applicationId: (c.application_id as string | null) ?? null, context: { contactId, pledge_usd: r.pledgeUsd || 0 } });
  const name = String(c.name).split(" ")[0];
  await notify({
    userId,
    key: `sponsor-reply:${contactId}`,
    kind: "followup",
    urgent: status !== "declined",
    title: status === "pledged" ? `${name} pledged about $${Math.round(r.pledgeUsd).toLocaleString("en-US")} towards your studies` : status === "declined" ? `${name} replied: not this time` : `${name} replied to your funding request`,
    body: `${r.summary}${status === "pledged" ? " Your agents added it to your funding plan. Thank them, and ask what they need from you (a letter for the visa, a bank transfer date)." : status === "replied" ? " Read it in Messages and reply when you're ready." : ""}`,
    href: "/messages",
    actionLabel: "Read it",
    email: true,
  }).catch(() => {});
}
