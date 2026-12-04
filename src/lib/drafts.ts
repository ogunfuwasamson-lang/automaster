import "server-only";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";

// a draft email the applicant reads and sends from Messages (the outbox sends it from their own Gmail on their tap).
// used by the agents that work after an admission: declines, deferrals, deposit waivers, waitlist letters and the
// emails to sponsors. none of these go out on the agents' say-so (lib/outbox alwaysAsks / the dial)
export async function draftEmail(
  userId: string,
  d: { applicationId: string | null; to: string | null; subject: string; body: string; purpose: string; actor: string; runId?: string | null },
): Promise<string> {
  const db = admin();
  const { data: t, error: te } = await db.from("threads").insert({ user_id: userId, application_id: d.applicationId, subject: d.subject.slice(0, 300), status: "draft" }).select("id").single();
  if (te || !t) throw new Error(`thread insert failed: ${te?.message}`);
  const to = d.to && /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(d.to.trim()) ? d.to.trim() : null;
  const { data: m, error } = await db
    .from("messages")
    .insert({ user_id: userId, thread_id: t.id, direction: "out", subject: d.subject.slice(0, 300), body: d.body, to_email: to, purpose: d.purpose, status: "draft" })
    .select("id")
    .single();
  if (error || !m) throw new Error(`message insert failed: ${error?.message}`);
  await logEvent({ userId, actor: d.actor, action: "email.drafted", applicationId: d.applicationId, agentRunId: d.runId ?? null, channel: "email", context: { messageId: m.id, purpose: d.purpose, to } }).catch(() => "");
  return m.id as string;
}

// tell the applicant a draft is waiting, with one button to it
export async function draftReady(userId: string, messageId: string, title: string, body: string) {
  await notify({ userId, key: `draft:${messageId}`, kind: "followup", title, body, href: `/messages?m=${messageId}`, actionLabel: "Read and send", email: true }).catch(() => {});
}
