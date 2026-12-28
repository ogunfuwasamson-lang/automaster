import { resolve } from "@/lib/notify";
import { approvePacket, askForChrome } from "@/lib/approve-packet";
import { NextResponse, after, type NextRequest } from "next/server";
import { afterSubmitted } from "@/lib/runner-after";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { logEvent, recordOutcome } from "@/lib/events";
import { enqueue } from "@/lib/queue";
import { drain } from "@/lib/jobs";
import type { AppStatus } from "@/lib/app-state";
import { settleHold } from "@/lib/wallet";
import { recordDecision } from "@/lib/decisions";
import { acceptOffer, declineOffer, undoOffer } from "@/lib/acceptance";
import { kick } from "@/lib/kick";
import { moveToNextStart, setOwnDeadline } from "@/lib/deadline-check";

export const runtime = "nodejs";
export const maxDuration = 300;

// the applicant's own milestones. none of these are agent actions:
// approving the packet is their attestation; submitting happens on the school's portal; decisions come from the school.
const Body = z.discriminatedUnion("action", [
  // noEssay: the agents found nothing to write and weren't sure, and they have looked for themselves (lib/no-essays)
  z.object({ action: z.literal("approve_packet"), attest: z.literal(true), noEssay: z.boolean().optional() }),
  z.object({ action: z.literal("mark_submitted") }),
  // signed, then wants to change an essay: the agents stop and it's signed again after (lib/signed)
  z.object({ action: z.literal("reopen_packet") }),
  // its round has closed: aim for the programme's next start, or the school said it still takes applications
  z.object({ action: z.literal("next_start") }),
  z.object({ action: z.literal("still_open"), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  z.object({ action: z.literal("check_admission") }),
  z.object({ action: z.literal("undo_admission") }),
  // the offer itself: always the applicant's choice (lib/policy decide.offer)
  z.object({ action: z.literal("accept_offer") }),
  z.object({ action: z.literal("decline_offer"), draft: z.boolean().optional() }),
  z.object({ action: z.literal("undo_offer") }),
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
      const r = await approvePacket(uid, id, { via: "web", noEssay: b.noEssay });
      if (!r.ok) return NextResponse.json({ error: r.error, closed: !!r.closed, missing: r.missing ?? [] }, { status: 400 });
      // signed: the cloud runner takes it from here (finds the portal, creates the account, fills, submits)
      if (r.runner) after(() => kick("/api/runner/work"));
      after(() => askForChrome(uid, id).catch(() => {}));
      return NextResponse.json({ ok: true });
    }

    if (b.action === "reopen_packet") {
      if (status !== "packet_approved") return NextResponse.json({ error: status === "submitted" ? "it has already gone to the school" : "this application isn't signed" }, { status: 400 });
      // the database clears the signature and stops the form filler with this move (supabase/migrations/0011)
      await move("preparing");
      await db.from("jobs").update({ status: "cancelled" }).eq("user_id", uid).eq("agent", "runner").eq("status", "queued").eq("payload->>applicationId", id);
      await logEvent({ userId: uid, actor: "user", action: "packet.reopened", applicationId: id, programId: app.program_id });
      return NextResponse.json({ ok: true });
    }

    if (b.action === "next_start" || b.action === "still_open") {
      const r = b.action === "next_start" ? await moveToNextStart(uid, id) : await setOwnDeadline(uid, id, b.date);
      return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: 400 });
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
      await resolve(uid, `byhand:${id}`).catch(() => {});
      // the agents prepared it: the credits set aside for it are spent (lib/wallet)
      await settleHold(uid, id).catch(() => {});
      await logEvent({ userId: uid, actor: "user", action: "application.submitted", applicationId: id, programId: app.program_id, channel: "portal" });
      await recordOutcome({ userId: uid, applicationId: id, kind: "proxy", label: "submitted", source: "user" });
      await afterSubmitted(uid, id, { byAgents: false }).catch(() => null);
      return NextResponse.json({ ok: true });
    }

    if (b.action === "accept_offer" || b.action === "decline_offer" || b.action === "undo_offer") {
      const r = b.action === "accept_offer" ? await acceptOffer(uid, id, "user") : b.action === "decline_offer" ? await declineOffer(uid, id, "user", b.draft ?? true) : await undoOffer(uid, id);
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
      after(() => drain("inline-offer", 2).catch(() => {}));
      return NextResponse.json({ ok: true });
    }

    // record_decision: the same path a school email or the decision watch takes (lib/decisions), so the agents' next
    // move follows whichever way it was recorded (an admission is confirmed from the school's email or the letter)
    const aid = b.decision === "admitted" ? { amount_usd: b.aid_amount_usd ?? 0, note: b.aid_note ?? "", accept_by: b.accept_by ?? null } : undefined;
    const r = await recordDecision(uid, id, b.decision, aid, "user");
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
    if (b.decision !== "rejected") after(() => drain("inline-decision", 1).catch(() => {}));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
