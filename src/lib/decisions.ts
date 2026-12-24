import "server-only";
import { admin } from "@/lib/supabase/admin";
import { logEvent, recordOutcome } from "@/lib/events";
import { enqueue } from "@/lib/queue";
import { canTransition, type AppStatus } from "@/lib/app-state";

export type Decision = "interview" | "admitted" | "waitlisted" | "rejected";

// records what a school decided. used by the applicant's own "record decision" and by a confirmed school email.
export async function recordDecision(
  userId: string,
  applicationId: string,
  decision: Decision,
  aidIn?: { amount_usd?: number; note?: string; accept_by?: string | null },
  source: "user" | "inbox" = "user",
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();
  const { data: app } = await db.from("applications").select("status, program_id").eq("id", applicationId).eq("user_id", userId).maybeSingle();
  if (!app) return { ok: false, error: "not found" };
  let status = app.status as AppStatus;
  const move = async (to: AppStatus, extra: Record<string, unknown> = {}) => {
    const { error } = await db.from("applications").update({ status: to, ...extra }).eq("id", applicationId);
    if (error) throw new Error(error.message);
    status = to;
  };
  if (!canTransition(status, decision)) {
    if (status === "submitted" && canTransition("under_review", decision)) await move("under_review");
    else return { ok: false, error: `can't record ${decision} on an application that is ${status}` };
  }
  const aid = decision === "admitted" ? { amount_usd: aidIn?.amount_usd ?? 0, note: aidIn?.note ?? "", accept_by: aidIn?.accept_by ?? null } : null;
  await move(decision, { decision, decision_at: new Date().toISOString(), ...(aid ? { aid_offered: aid } : {}) });
  await logEvent({ userId, actor: "user", action: `decision.${decision}`, applicationId, programId: app.program_id, context: { ...(aid ?? {}), source } });
  await recordOutcome({ userId, applicationId, kind: decision === "interview" ? "proxy" : "final", label: decision, value: aid?.amount_usd, source });
  if (decision === "admitted") {
    // the school's own email said so (the inbox watcher): that backs it. said by the applicant: their inbox is
    // searched, or they're asked for the letter (agents/admission)
    if (source === "inbox") {
      const { VERIFIED, afterAdmit, isVerified } = await import("@/agents/admission");
      if (!(await isVerified(applicationId))) {
        await recordOutcome({ userId, applicationId, kind: "final", label: VERIFIED, value: aid?.amount_usd || undefined, source: "mail" });
        await logEvent({ userId, actor: "agent:inbox", action: "admission.verified", applicationId, programId: app.program_id, context: { source: "mail" } });
        await afterAdmit(userId, applicationId);
      }
    } else await enqueue({ userId, agent: "admission", task: "check", payload: { applicationId }, idempotencyKey: `admission-check:${applicationId}:${Date.now()}` });
  }
  if (source === "user") await answered(userId, applicationId, decision).catch(() => {});
  await afterDecision(userId, applicationId, decision).catch(() => {});
  return { ok: true };
}

// they told us themselves: a question still waiting about the same thing ("Heard from UCL?", or the school's own email
// with the same answer) isn't one any more
async function answered(userId: string, applicationId: string, decision: Decision) {
  const db = admin();
  const { data } = await db.from("approvals").select("id, kind, payload").eq("user_id", userId).eq("application_id", applicationId).eq("status", "pending").in("kind", ["decision_check", "record_decision"]);
  const ids = (data ?? []).filter((a) => a.kind === "decision_check" || (a.payload as { decision?: string } | null)?.decision === decision).map((a) => a.id as string);
  if (!ids.length) return;
  await db.from("approvals").update({ status: "cancelled", decided_at: new Date().toISOString() }).in("id", ids);
  const { resolve } = await import("@/lib/notify");
  for (const id of ids) await resolve(userId, `decide:${id}`);
}

// the agents' next move on each decision, whoever recorded it (founder, 4 dec 2026: proactive, not waiting):
// an interview gets a mock interview to practise; a waitlist, a letter of continued interest to send; a "no", an
// offer to look for programmes with later deadlines
async function afterDecision(userId: string, applicationId: string, decision: Decision) {
  const db = admin();
  if (decision === "interview") {
    await enqueue({ userId, agent: "practice", task: "prepare", payload: { applicationId, kind: "school" }, idempotencyKey: `practice-prepare:${applicationId}` });
  } else if (decision === "waitlisted") {
    await enqueue({ userId, agent: "planner", task: "loci", payload: { applicationId }, idempotencyKey: `loci:${applicationId}` });
  } else if (decision === "rejected") {
    const { count } = await db.from("approvals").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", "find_more").eq("status", "pending");
    if (count) return;
    const { data: app } = await db.from("applications").select("programs(schools(name))").eq("id", applicationId).maybeSingle();
    const school = (app?.programs as unknown as { schools: { name: string } } | null)?.schools.name?.split(",")[0] ?? "That school";
    await db.from("approvals").insert({
      user_id: userId,
      kind: "find_more",
      title: `${school} said no. Look for programmes with later deadlines?`,
      summary: "Your agents search for programmes that fit you and are still open, so this season isn't over.",
      payload: {},
      application_id: applicationId,
      urgency: 2,
      created_by: "agent:planner",
    });
  }
}
