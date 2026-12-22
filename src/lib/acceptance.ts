import "server-only";
import { admin } from "@/lib/supabase/admin";
import { enqueue } from "@/lib/queue";
import { logEvent, recordOutcome } from "@/lib/events";
import { notify, resolve } from "@/lib/notify";
import { VERIFIED } from "@/lib/admission-rules";
import { canTransition, type AppStatus } from "@/lib/app-state";
import { aiDown } from "@/lib/ai-health";

// accepting or declining an offer: always the applicant's own choice (lib/policy decide.offer), from the offer
// comparison, the application page, a WhatsApp tap or a confirmed "thanks for accepting" email. accepting one starts
// the move (agents/planner) and offers to tell the other schools; declining drafts a polite email for them to send.

export type Source = "user" | "inbox" | "whatsapp";
type Row = { id: string; status: AppStatus; program_id: string; programs: { name: string; schools: { name: string; city: string | null; country: string | null } } };

async function load(userId: string, id: string): Promise<Row | null> {
  const { data } = await admin().from("applications").select("id, status, program_id, programs!inner(name, schools!inner(name, city, country))").eq("id", id).eq("user_id", userId).maybeSingle();
  return data as unknown as Row | null;
}
const schoolOf = (r: Row) => r.programs.schools.name.split(",")[0].trim();

export async function isConfirmed(applicationId: string): Promise<boolean> {
  const { count } = await admin().from("outcomes").select("id", { count: "exact", head: true }).eq("application_id", applicationId).eq("label", VERIFIED);
  return (count ?? 0) > 0;
}

export async function acceptOffer(userId: string, applicationId: string, source: Source): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();
  const app = await load(userId, applicationId);
  if (!app) return { ok: false, error: "not found" };
  if (app.status === "accepted") return { ok: true };
  if (app.status !== "admitted") return { ok: false, error: "only an admission can be accepted" };
  if (!(await isConfirmed(applicationId))) return { ok: false, error: "confirm the admission first: upload the letter or connect your email" };
  const { data: other } = await db.from("applications").select("id, programs(schools(name))").eq("user_id", userId).eq("status", "accepted").neq("id", applicationId).limit(1).maybeSingle();
  if (other) return { ok: false, error: `you've already accepted ${(other.programs as unknown as { schools: { name: string } } | null)?.schools.name ?? "another offer"}: take that back first` };
  const { error } = await db.from("applications").update({ status: "accepted", accepted_at: new Date().toISOString(), accept_source: source }).eq("id", applicationId).eq("status", "admitted");
  if (error) return { ok: false, error: error.message };
  await logEvent({ userId, actor: "user", action: "offer.accepted", capability: "decide.offer", applicationId, programId: app.program_id, channel: source === "whatsapp" ? "whatsapp" : undefined, context: { source } });
  await recordOutcome({ userId, applicationId, kind: "final", label: "accepted", source });
  await logEvent({ userId, actor: "system", action: "journey.step", applicationId, programId: app.program_id, context: { key: `${applicationId}:funding.accept`, done: true, auto: true } }).catch(() => "");
  await startMove(userId, applicationId);
  await resolve(userId, /^(accept-by|offer-reply|acceptance-seen):/).catch(() => {});

  // the other offers they hold: one tap to turn them down politely (each email waits for them to send it)
  const { data: rest } = await db.from("applications").select("id, programs(schools(name))").eq("user_id", userId).eq("status", "admitted").neq("id", applicationId);
  const others = (rest ?? []).map((r) => ({ id: r.id as string, school: (r.programs as unknown as { schools: { name: string } } | null)?.schools.name ?? "another school" }));
  if (others.length) {
    await db.from("approvals").insert({
      user_id: userId,
      kind: "decline_others",
      title: `Let ${others.length === 1 ? others[0].school.split(",")[0] : `your ${others.length} other schools`} know you're not coming?`,
      summary: `Your agents draft a short, polite email to ${others.map((o) => o.school.split(",")[0]).join(", ")}. You read and send each one. It frees your place for someone on the waitlist.`,
      payload: { applicationIds: others.map((o) => o.id) },
      urgency: 4,
      created_by: "agent:planner",
    });
  }
  const down = await aiDown().catch(() => false);
  const where = app.programs.schools.city ? ` to ${app.programs.schools.city}` : "";
  await notify({
    userId,
    key: `offer-accepted:${applicationId}`,
    kind: "info",
    title: `You're going to ${schoolOf(app)}`,
    body: down
      ? `Your plan for the move${where}, with dates for the visa, money, travel and your first weeks, is on the Move page now. Your agents are paused on our side today; they add the details as soon as they're back.`
      : `Your agents have started planning your move${where}: funding, your visa, travel and your first weeks there. Your plan, with dates, is on the Move page.`,
    href: "/move",
    actionLabel: "See your plan",
    email: true,
  }).catch(() => {});
  return { ok: true };
}

export async function declineOffer(userId: string, applicationId: string, source: Source, draftEmail = true): Promise<{ ok: true } | { ok: false; error: string }> {
  const app = await load(userId, applicationId);
  if (!app) return { ok: false, error: "not found" };
  if (app.status === "declined") return { ok: true };
  if (!canTransition(app.status, "declined")) return { ok: false, error: "only an admission can be declined" };
  const { error } = await admin().from("applications").update({ status: "declined" }).eq("id", applicationId).eq("status", "admitted");
  if (error) return { ok: false, error: error.message };
  await logEvent({ userId, actor: "user", action: "offer.declined", capability: "decide.offer", applicationId, programId: app.program_id, context: { source } });
  await recordOutcome({ userId, applicationId, kind: "final", label: "declined", source });
  if (draftEmail) await enqueue({ userId, agent: "planner", task: "decline_email", payload: { applicationId }, idempotencyKey: `decline-email:${applicationId}` });
  return { ok: true };
}

// a mistaken tap, taken back: the offer is open again. not once something was booked for this move
export async function undoOffer(userId: string, applicationId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();
  const app = await load(userId, applicationId);
  if (!app) return { ok: false, error: "not found" };
  if (app.status !== "accepted" && app.status !== "declined") return { ok: false, error: "this offer isn't accepted or declined" };
  if (app.status === "accepted") {
    const { count } = await db.from("trip_bookings").select("id", { count: "exact", head: true }).eq("application_id", applicationId).in("status", ["paid", "booked"]);
    if (count) return { ok: false, error: "travel is already booked for this move: contact us to change it" };
  }
  const { error } = await db.from("applications").update({ status: "admitted", accepted_at: null, accept_source: null }).eq("id", applicationId).eq("status", app.status);
  if (error) return { ok: false, error: error.message };
  // the move's queued work for this school stops (anything sent stays sent)
  if (app.status === "accepted") {
    for (const agent of ["planner", "travel", "city", "visa"]) await db.from("jobs").update({ status: "cancelled", last_error: "offer taken back" }).eq("user_id", userId).eq("agent", agent).eq("status", "queued").eq("payload->>applicationId", applicationId);
    await logEvent({ userId, actor: "user", action: "journey.step", applicationId, context: { key: `${applicationId}:funding.accept`, done: false } }).catch(() => "");
  }
  await logEvent({ userId, actor: "user", action: "offer.undone", applicationId, programId: app.program_id, context: { was: app.status } });
  return { ok: true };
}

// the move's row and the agents' first round of work. safe to call again (upsert, idempotency keys)
export async function startMove(userId: string, applicationId: string) {
  const db = admin();
  const { data: app } = await db.from("applications").select("offer_facts, programs(schools(city, country))").eq("id", applicationId).eq("user_id", userId).maybeSingle();
  const s = (app?.programs as unknown as { schools: { city: string | null; country: string | null } } | null)?.schools;
  const f = (app?.offer_facts ?? {}) as { start_date?: string; orientation_date?: string };
  const date = (x?: string) => (x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null);
  await db.from("move_plans").upsert(
    { application_id: applicationId, user_id: userId, city: s?.city ?? null, country: s?.country ?? null, start_date: date(f.start_date), orientation_date: date(f.orientation_date), updated_at: new Date().toISOString() },
    { onConflict: "application_id", ignoreDuplicates: true },
  );
  await enqueue({ userId, agent: "planner", task: "start", payload: { applicationId }, idempotencyKey: `move-start:${applicationId}:${new Date().toISOString().slice(0, 10)}` });
}
