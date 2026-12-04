import "server-only";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { getProfile } from "@/lib/profile-store";
import { levelOf } from "@/lib/profile";
import { recordDecision } from "@/lib/decisions";
import { WATCHED, askDue, windowLine, HEARD_OPTIONS, type Heard, type WatchApp } from "@/lib/decision-watch";

// the decision watch in practice (lib/decision-watch): once a school's decision is due, a deeper look in the inbox
// (when Gmail is connected) and one question on the dashboard ("Heard from UCL?"), which WhatsApp carries too
// (lib/whatsapp-rules). their answer is recorded like any decision they enter themselves.

export async function askDecisions(userId: string, today: string): Promise<number> {
  const db = admin();
  const { data: apps } = await db.from("applications").select("id, status, submitted_at, target_deadline, programs(schools(name))").eq("user_id", userId).in("status", WATCHED).limit(60);
  if (!apps?.length) return 0;
  const ids = apps.map((a) => a.id as string);
  const [{ data: evs }, { data: open }, profile] = await Promise.all([
    db.from("events").select("application_id, action, created_at").eq("user_id", userId).in("action", ["decision.asked", "decision.not_yet"]).in("application_id", ids).order("created_at", { ascending: false }).limit(300),
    db.from("approvals").select("application_id").eq("user_id", userId).eq("kind", "decision_check").eq("status", "pending"),
    getProfile(userId),
  ]);
  const last = (id: string, action: string) => (evs ?? []).find((e) => e.application_id === id && e.action === action)?.created_at as string | undefined;
  const pending = new Set((open ?? []).map((a) => a.application_id as string));
  let asked = 0;
  for (const a of apps) {
    const school = (a.programs as unknown as { schools: { name: string } } | null)?.schools.name ?? "the school";
    const w: WatchApp = { id: a.id as string, school, status: a.status as string, level: levelOf(profile), submittedAt: a.submitted_at as string | null, deadline: a.target_deadline as string | null, lastAskedAt: last(a.id as string, "decision.asked") ?? null, notYetAt: last(a.id as string, "decision.not_yet") ?? null };
    if (pending.has(w.id) || !askDue(w, today)) continue;
    // a decision email the watcher missed (it reads the last three days): a deeper look first
    const { findDecisionMail } = await import("@/lib/inbox");
    const found = await findDecisionMail(userId, w.id).catch(() => false);
    if (found) continue;
    await db.from("approvals").insert({
      user_id: userId,
      kind: "decision_check",
      title: `Heard from ${school.split(",")[0]}?`,
      summary: `${windowLine(w, today)} Tell your agents what they said and they'll plan the next step.`.trim(),
      payload: { applicationId: w.id, options: HEARD_OPTIONS.map((o) => o.label), ids: HEARD_OPTIONS.map((o) => o.id) },
      application_id: w.id,
      urgency: 3,
      created_by: "agent:planner",
    });
    await logEvent({ userId, actor: "agent:planner", action: "decision.asked", applicationId: w.id, context: { status: w.status } });
    asked++;
  }
  return asked;
}

// what they told us, from the dashboard, a WhatsApp tap or a typed answer
export async function answerDecision(userId: string, applicationId: string, heard: Heard, source: "user" | "whatsapp"): Promise<{ ok: true; note: string } | { ok: false; error: string }> {
  const db = admin();
  await db.from("approvals").update({ status: "cancelled", decided_at: new Date().toISOString() }).eq("user_id", userId).eq("kind", "decision_check").eq("status", "pending").eq("application_id", applicationId);
  if (heard === "not_yet") {
    await logEvent({ userId, actor: "user", action: "decision.not_yet", applicationId, channel: source === "whatsapp" ? "whatsapp" : undefined });
    return { ok: true, note: "Noted. Your agents keep reading your school emails and will check in again in a couple of weeks." };
  }
  const r = await recordDecision(userId, applicationId, heard, undefined, "user");
  if (!r.ok) return r;
  const note =
    heard === "admitted"
      ? "Congratulations! Your agents are confirming it from the school's email; if they can't find it, they'll ask for the letter. Then they start on funding and your visa."
      : heard === "waitlisted"
        ? "Your agents are drafting a short letter of continued interest for you to send."
        : heard === "interview"
          ? "Your agents set up a mock interview for you to practise."
          : "Sorry. Your agents can look for programmes with later deadlines: it's on your dashboard.";
  return { ok: true, note };
}

export const heardById = (id: string): Heard | null => (HEARD_OPTIONS.find((o) => o.id === id || o.label.toLowerCase() === id.toLowerCase())?.id ?? null);
