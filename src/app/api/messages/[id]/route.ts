import { after, NextResponse, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { releaseRequest } from "@/lib/wallet";
import { admin } from "@/lib/supabase/admin";
import { logEvent, recordOutcome } from "@/lib/events";
import { cancel, schedule, sendDue, sendNow, sentOrGone, waiverAsked } from "@/lib/outbox";
import { learnWaiver } from "@/lib/school-memory";

// outreach drafts: the applicant edits, then sends through their connected gmail (with a short undo),
// or sends from their own email client and tells us it went out.
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), subject: z.string().trim().min(1).max(300), body: z.string().trim().min(1).max(8000), to_email: z.string().trim().max(200) }),
  z.object({ action: z.literal("mark_sent") }),
  z.object({ action: z.literal("send") }),
  z.object({ action: z.literal("send_now") }),
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("discard") }),
  z.object({ action: z.literal("done") }), // a school's request: they've done it, without writing back
  z.object({ action: z.literal("log_reply"), outcome: z.enum(["replied", "waived", "aid_increased", "declined", "no_reply"]) }),
]);

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const { id } = await ctx.params;
  const uid = auth.user.id;
  const db = admin();
  const { data: m } = await db.from("messages").select("id, thread_id, purpose, status, direction, action_needed, threads(application_id)").eq("id", id).eq("user_id", uid).maybeSingle();
  if (!m) return NextResponse.json({ error: "not found" }, { status: 404 });
  const applicationId = (m.threads as unknown as { application_id: string | null } | null)?.application_id ?? null;
  const b = parsed.data;

  if (b.action === "done") {
    if (m.direction !== "in") return NextResponse.json({ error: "not a school's email" }, { status: 400 });
    const asked = m.action_needed as string | null;
    const { error } = await db.from("messages").update({ action_needed: null }).eq("id", id);
    if (error) return NextResponse.json({ error: "couldn't save that" }, { status: 400 });
    await logEvent({ userId: uid, actor: "user", action: "email.ask_done", applicationId, context: { messageId: id, asked } });
    return NextResponse.json({ ok: true });
  }
  if (b.action === "save") {
    await db.from("messages").update({ subject: b.subject, body: b.body, to_email: b.to_email || null }).eq("id", id);
    await db.from("threads").update({ subject: b.subject }).eq("id", m.thread_id);
    return NextResponse.json({ ok: true });
  }
  if (b.action === "send") {
    const r = await schedule(uid, id, "user");
    return r.ok ? NextResponse.json({ ok: true, sendAt: r.sendAt }) : NextResponse.json({ error: r.reason, payment: r.payment ?? null }, { status: r.payment ? 402 : 400 });
  }
  // one the agents are about to send, sent at once instead
  if (b.action === "send_now") {
    if (!(await sendNow(uid, id))) return NextResponse.json({ error: "it's already on its way" }, { status: 409 });
    after(() => sendDue(5).catch(() => {}));
    return NextResponse.json({ ok: true });
  }
  if (b.action === "cancel") {
    return (await cancel(uid, id)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "too late: it already went out" }, { status: 409 });
  }
  if (b.action === "discard") {
    await db.from("messages").update({ status: "cancelled" }).eq("id", id);
    await releaseRequest(uid, id);
    await db.from("threads").update({ status: "closed" }).eq("id", m.thread_id);
    await sentOrGone(uid, applicationId, m.purpose as string | null).catch(() => {});
    return NextResponse.json({ ok: true });
  }
  if (b.action === "mark_sent") {
    await db.from("messages").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", id);
    await releaseRequest(uid, id); // they sent it themselves
    await db.from("threads").update({ status: "open" }).eq("id", m.thread_id);
    await waiverAsked(uid, applicationId, m.purpose as string | null).catch(() => {});
    await sentOrGone(uid, applicationId, m.purpose as string | null).catch(() => {});
    const eventId = await logEvent({ userId: uid, actor: "user", action: "email.sent", applicationId, channel: "email", context: { purpose: m.purpose, messageId: id } });
    await recordOutcome({ userId: uid, eventId, applicationId: applicationId ?? undefined, kind: "proxy", label: "sent", source: "user" });
    return NextResponse.json({ ok: true });
  }
  // log_reply: outcome data for the learning loop, and for the next applicant to this school
  if (m.purpose === "fee_waiver" && (b.outcome === "waived" || b.outcome === "declined")) {
    const { data: full } = await db.from("messages").select("to_email, threads(applications(programs(school_id)))").eq("id", id).maybeSingle();
    const schoolId = (full?.threads as unknown as { applications: { programs: { school_id: string } } | null } | null)?.applications?.programs?.school_id;
    if (full?.to_email) await learnWaiver(uid, schoolId, `email:${full.to_email.toLowerCase()}`, `emailing ${full.to_email.toLowerCase()} to ask`, b.outcome === "waived").catch(() => {});
  }
  await db.from("threads").update({ status: b.outcome === "no_reply" ? "stale" : "closed" }).eq("id", m.thread_id);
  await recordOutcome({ userId: uid, applicationId: applicationId ?? undefined, kind: b.outcome === "waived" || b.outcome === "aid_increased" ? "final" : "proxy", label: `${m.purpose}:${b.outcome}`, source: "user" });
  await logEvent({ userId: uid, actor: "user", action: "email.outcome", applicationId, context: { purpose: m.purpose, outcome: b.outcome } });
  return NextResponse.json({ ok: true });
}
