import { resolve } from "@/lib/notify";
import { approvePacket, askForChrome } from "@/lib/approve-packet";
import { NextResponse, after, type NextRequest } from "next/server";
import { afterSubmitted } from "@/agents/runner";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { logEvent, recordOutcome } from "@/lib/events";
import { enqueue } from "@/lib/queue";
import { drain } from "@/lib/jobs";
import { canTransition, type AppStatus } from "@/lib/app-state";
import { settleHold } from "@/lib/wallet";

export const runtime = "nodejs";
export const maxDuration = 300;

// the applicant's own milestones. none of these are agent actions:
// approving the packet is their attestation; submitting happens on the school's portal; decisions come from the school.
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve_packet"), attest: z.literal(true) }),
  z.object({ action: z.literal("mark_submitted") }),
  z.object({ action: z.literal("check_admission") }),
  z.object({ action: z.literal("undo_admission") }),
  z.object({
    action: z.literal("record_decision"),
    decision: z.enum(["interview", "admitted", "waitlisted", "rejected"]),
    aid_amount_usd: z.number().nonnegative().max(1_000_000).optional(),
    aid_note: z.string().max(1000).optional(),
    accept_by: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }),
]);

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const { id } = await ctx.params;
  const uid = auth.user.id;
  const db = admin();
  const { data: app } = await db
    .from("applications")
    .select("id, status, program_id, artifacts(id, kind, title, current_version, artifact_versions(version, user_approved_at, content))")
    .eq("id", id)
    .eq("user_id", uid)
    .maybeSingle();
  if (!app) return NextResponse.json({ error: "not found" }, { status: 404 });
  const status = app.status as AppStatus;
  const b = parsed.data;
  const move = async (to: AppStatus, extra: Record<string, unknown> = {}) => {
    const { error } = await db.from("applications").update({ status: to, ...extra }).eq("id", id);
    if (error) throw new Error(error.message);
  };

  try {
    if (b.action === "approve_packet") {
      const r = await approvePacket(uid, id, { via: "web" });
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
      // signed: the cloud runner takes it from here (finds the portal, creates the account, fills, submits)
      if (r.runner) after(() => fetch(`${req.nextUrl.origin}/api/runner/work`, { method: "POST", headers: { authorization: `Bearer ${process.env.CRON_SECRET}` }, signal: AbortSignal.timeout(8000) }).then(() => undefined, () => undefined));
      after(() => askForChrome(uid, id).catch(() => {}));
      return NextResponse.json({ ok: true });
    }

    // marked "admitted" by mistake: back to submitted, as long as no email or letter backs it yet
    if (b.action === "undo_admission") {
      if (status !== "admitted") return NextResponse.json({ error: "this application isn't marked admitted" }, { status: 400 });
      const { count: backed } = await db.from("outcomes").select("id", { count: "exact", head: true }).eq("application_id", id).eq("label", "admission_verified");
      if (backed) return NextResponse.json({ error: "this admission is already confirmed by the school's email or your letter" }, { status: 400 });
      await move("submitted", { decision: null, decision_at: null, aid_offered: null });
      // its checks stop, and its ask goes
      await db.from("jobs").update({ status: "cancelled" }).eq("user_id", uid).eq("agent", "admission").eq("status", "queued").eq("payload->>applicationId", id);
      await resolve(uid, new RegExp(`^admission-proof:${id}$`)).catch(() => {});
      await logEvent({ userId: uid, actor: "user", action: "decision.undone", applicationId: id, programId: app.program_id, context: { was: "admitted" } });
      await recordOutcome({ userId: uid, applicationId: id, kind: "proxy", label: "admission_undone", source: "user" });
      return NextResponse.json({ ok: true });
    }

    if (b.action === "check_admission") {
      if (status !== "admitted") return NextResponse.json({ error: "record the admission first" }, { status: 400 });
      await enqueue({ userId: uid, agent: "admission", task: "check", payload: { applicationId: id }, idempotencyKey: `admission-check:${id}:${Date.now()}` });
      after(() => drain("inline-admission", 1).catch(() => {}));
      return NextResponse.json({ ok: true });
    }

    if (b.action === "mark_submitted") {
      if (status !== "packet_approved") return NextResponse.json({ error: "approve the packet first" }, { status: 400 });
      await move("submitted");
      // the agents prepared it: the credits set aside for it are spent (lib/wallet)
      await settleHold(uid, id).catch(() => {});
      await logEvent({ userId: uid, actor: "user", action: "application.submitted", applicationId: id, programId: app.program_id, channel: "portal" });
      await recordOutcome({ userId: uid, applicationId: id, kind: "proxy", label: "submitted", source: "user" });
      await afterSubmitted(uid, id, { byAgents: false }).catch(() => null);
      return NextResponse.json({ ok: true });
    }

    // record_decision
    const to: AppStatus = b.decision;
    if (!canTransition(status, to)) {
      if (status === "submitted" && canTransition("under_review", to)) await move("under_review");
      else return NextResponse.json({ error: `can't record ${to} on an application that is ${status}` }, { status: 400 });
    }
    const aid = b.decision === "admitted" ? { amount_usd: b.aid_amount_usd ?? 0, note: b.aid_note ?? "", accept_by: b.accept_by ?? null } : null;
    await move(to, {
      decision: b.decision,
      decision_at: new Date().toISOString(),
      ...(aid ? { aid_offered: aid } : {}),
    });
    await logEvent({ userId: uid, actor: "user", action: `decision.${b.decision}`, applicationId: id, programId: app.program_id, context: aid ?? {} });
    await recordOutcome({
      userId: uid,
      applicationId: id,
      kind: b.decision === "interview" ? "proxy" : "final",
      label: b.decision,
      value: aid?.amount_usd,
      source: "user",
    });
    // an admission counts once the school's email or the letter backs it: the inbox is searched now, or the
    // applicant is asked for the letter. funding and visa steps start when it's confirmed (agents/admission)
    if (b.decision === "admitted") {
      await enqueue({ userId: uid, agent: "admission", task: "check", payload: { applicationId: id }, idempotencyKey: `admission-check:${id}:${Date.now()}` });
      after(() => drain("inline-admission", 1).catch(() => {}));
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
