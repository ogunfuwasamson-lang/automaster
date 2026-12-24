import { NextResponse, after, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { updateProfile } from "@/lib/profile-store";
import { confirmFact } from "@/lib/profile";
import { scheduleConsolidate } from "@/agents/curator";
import { drain } from "@/lib/jobs";
import { recordDecision, type Decision } from "@/lib/decisions";
import { kick } from "@/lib/kick";
import { resolve } from "@/lib/notify";

export const runtime = "nodejs";
export const maxDuration = 300;

const Body = z.object({
  decision: z.enum(["approve", "reject"]),
  choice: z.string().trim().min(1).max(400).optional(),
});

// the one-tap queue. every decision is the user's own and is logged.
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const { id } = await ctx.params;
  const uid = auth.user.id;
  const db = admin();

  const { data: a } = await db
    .from("approvals")
    .select("id, kind, payload, status, application_id")
    .eq("id", id)
    .eq("user_id", uid)
    .maybeSingle();
  if (!a) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (a.status !== "pending") return NextResponse.json({ error: "That's already been answered." }, { status: 409 });

  const { decision, choice } = parsed.data;

  // a school's decision read from the inbox: approving records it (an admit starts the funding agent)
  if (a.kind === "record_decision" && decision === "approve" && a.application_id) {
    const p = a.payload as { decision?: Decision; aid_amount_usd?: number };
    const r = await recordDecision(uid, a.application_id, p.decision ?? "interview", { amount_usd: p.aid_amount_usd ?? 0 }, "inbox");
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
    after(() => drain("inline-decision", 1).catch(() => {}));
  }

  // a form from an email: filled in on their yes, on the site they were shown, or left alone
  if (a.kind === "fill_form") {
    const { answerFill } = await import("@/lib/followups");
    const done = await answerFill(uid, a.payload as { followupId?: string; site?: string }, decision === "approve");
    if (decision === "approve") {
      if (!done) return NextResponse.json({ error: "That form has already been dealt with." }, { status: 409 });
      after(() => kick("/api/runner/work"));
    }
  }

  // Ivyward AI's advice on where to apply (agents/advisor): yes adds the places and searches there
  if (a.kind === "destination_advice" && decision === "approve") {
    const { addRegions } = await import("@/lib/advice-server");
    await addRegions(uid, ((a.payload as { regions?: string[] }).regions ?? []).slice(0, 3), "advice");
    after(() => drain("inline-advice", 1).catch(() => {}));
  }
  // the US student visa suspension (lib/us-hold): yes drops their open US applications; no keeps them
  if (a.kind === "us_visa_suspension" && decision === "approve") {
    const { dropUsApplications } = await import("@/lib/us-hold");
    await dropUsApplications(uid, ((a.payload as { applicationIds?: string[] }).applicationIds ?? []).slice(0, 200));
  }
  if (a.kind === "us_visa_suspension" && decision === "reject") {
    await resolve(uid, new RegExp(`^us-visa:${uid}$`)).catch(() => {});
  }
  // the decision watch's question ("Heard from UCL?"): their tap records the decision, or "not yet" backs off
  if (a.kind === "decision_check" && a.application_id) {
    if (decision === "approve") {
      const { answerDecision, heardById } = await import("@/lib/decision-watch-server");
      const heard = heardById(choice ?? "");
      if (!heard) return NextResponse.json({ error: "pick an answer" }, { status: 400 });
      const r = await answerDecision(uid, a.application_id, heard, "user");
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
      after(() => drain("inline-decision", 1).catch(() => {}));
      return NextResponse.json({ ok: true, note: r.note });
    }
  }
  // the school's email says they accepted: confirming it starts the move (it's their choice: lib/policy decide.offer)
  if (a.kind === "confirm_acceptance" && decision === "approve" && a.application_id) {
    const { acceptOffer } = await import("@/lib/acceptance");
    const r = await acceptOffer(uid, a.application_id, "inbox");
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
    after(() => drain("inline-accept", 2).catch(() => {}));
  }
  // after accepting one offer: turn the others down, each with a polite email they send themselves
  if (a.kind === "decline_others" && decision === "approve") {
    const { declineOffer } = await import("@/lib/acceptance");
    for (const id of ((a.payload as { applicationIds?: string[] }).applicationIds ?? []).slice(0, 20)) await declineOffer(uid, id, "user", true).catch(() => null);
    after(() => drain("inline-decline", 3).catch(() => {}));
  }
  // a "no" from a school: look for programmes that are still open
  if (a.kind === "find_more" && decision === "approve") {
    const { enqueue } = await import("@/lib/queue");
    await enqueue({ userId: uid, agent: "recon", task: "discover", payload: { reason: "after a rejection" }, idempotencyKey: `discover-after-no:${uid}:${new Date().toISOString().slice(0, 10)}` });
    after(() => drain("inline-discover", 1).catch(() => {}));
  }
  if (a.kind === "fact_confirm" && decision === "approve") {
    if (!choice) return NextResponse.json({ error: "pick a value" }, { status: 400 });
    const topic = String((a.payload as { topic?: string }).topic ?? "");
    await updateProfile(uid, (p) => confirmFact(p, topic, choice));
    await scheduleConsolidate(uid, 5_000);
    after(() => new Promise((r) => setTimeout(r, 6_000)).then(() => drain("inline-confirm", 1)).catch(() => {}));
  }

  const { data: upd } = await db
    .from("approvals")
    .update({ status: decision === "approve" ? "approved" : "rejected", decided_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("id");
  if (!upd?.length) return NextResponse.json({ error: "That's already been answered." }, { status: 409 });

  // answered: its line in the bell goes
  const form = a.kind === "fill_form" ? (a.payload as { followupId?: string }).followupId : null;
  await Promise.all([resolve(uid, `decide:${id}`), form ? resolve(uid, `followup:${form}`) : null]).catch(() => {});

  await logEvent({
    userId: uid,
    actor: "user",
    action: `approval.${decision}d`,
    context: { approvalId: id, kind: a.kind, choice: choice ?? null },
  });
  return NextResponse.json({ ok: true });
}
