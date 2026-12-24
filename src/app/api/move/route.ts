import { NextResponse, after, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { enqueue } from "@/lib/queue";
import { drain } from "@/lib/jobs";
import { buildTrip } from "@/agents/travel";

export const runtime = "nodejs";
export const maxDuration = 300;

// the applicant's own controls for their move (the Move page): where they fly from and when they land, how they want
// to book (their choice each time: (a) themselves, (b) a payment link), searches on request, the booking itself,
// "I booked this", scam shield, events to their calendar, the progress link for family or sponsors, and drafts they
// ask for. every action is theirs and logged.
const IATA = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/);
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("settings"), home_airport: IATA.optional(), dest_airport: IATA.optional(), arrive_by: DATE.nullable().optional(), booking_mode: z.enum(["links", "pay_link"]).optional(), start_date: DATE.optional() }),
  z.object({ action: z.literal("search"), kinds: z.array(z.enum(["flight", "stay", "car"])).min(1).max(3) }),
  z.object({
    action: z.literal("book"),
    optionIds: z.array(z.uuid()).min(1).max(3),
    travellers: z.object({
      name: z.string().trim().min(2).max(120),
      dob: DATE,
      gender: z.string().max(20).optional(),
      nationality: z.string().max(60).optional(),
      passport: z.string().trim().max(20).optional(),
      passport_expiry: DATE.optional(),
      email: z.email().max(200),
      phone: z.string().max(30).optional(),
    }),
    consent: z.literal(true),
  }),
  z.object({ action: z.literal("booked"), optionId: z.uuid() }),
  z.object({ action: z.literal("scam_shield"), on: z.boolean() }),
  z.object({ action: z.literal("save_event"), pickId: z.uuid() }),
  z.object({ action: z.literal("progress_link"), make: z.boolean() }),
  z.object({ action: z.literal("draft"), kind: z.enum(["deposit_waiver", "payment_plan", "deferral"]), reason: z.string().max(300).optional() }),
  z.object({ action: z.literal("passport"), expiry: DATE }),
]);

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "check the details and try again" }, { status: 400 });
  const b = parsed.data;
  const uid = auth.user.id;
  const db = admin();

  if (b.action === "scam_shield") {
    await db.from("profiles").update({ scam_shield: b.on }).eq("id", uid);
    await logEvent({ userId: uid, actor: "user", action: b.on ? "scam.shield_on" : "scam.shield_off" });
    return NextResponse.json({ ok: true });
  }
  if (b.action === "progress_link") {
    if (!b.make) {
      await db.from("progress_links").update({ revoked_at: new Date().toISOString() }).eq("user_id", uid).is("revoked_at", null);
      await logEvent({ userId: uid, actor: "user", action: "progress.link_revoked" });
      return NextResponse.json({ ok: true, token: null });
    }
    const { data: cur } = await db.from("progress_links").select("token").eq("user_id", uid).is("revoked_at", null).limit(1).maybeSingle();
    const token = (cur?.token as string) ?? randomBytes(18).toString("base64url");
    if (!cur) await db.from("progress_links").insert({ token, user_id: uid });
    await logEvent({ userId: uid, actor: "user", action: "progress.link_made" });
    return NextResponse.json({ ok: true, token });
  }
  if (b.action === "passport") {
    // the expiry date only, from the plan's passport check: the number stays with the applicant (lib/never-fill)
    const { data: cur } = await db.from("profiles").select("portal_details").eq("id", uid).single();
    await db.from("profiles").update({ portal_details: { ...((cur?.portal_details as Record<string, unknown>) ?? {}), passport_expiry: b.expiry } }).eq("id", uid);
    await logEvent({ userId: uid, actor: "user", action: "profile.passport_expiry" });
    return NextResponse.json({ ok: true });
  }
  if (b.action === "save_event") {
    const { data: pick } = await db.from("city_picks").select("title, starts_at, venue, url").eq("id", b.pickId).maybeSingle();
    if (!pick?.starts_at) return NextResponse.json({ error: "that event has no date" }, { status: 400 });
    const { error } = await db.from("followups").insert({ user_id: uid, kind: "event", title: String(pick.title).slice(0, 200), url: pick.url, why: pick.venue ? `At ${pick.venue}` : "Saved from your city's events", event_start: pick.starts_at, status: "done" });
    if (error && !/duplicate|unique/i.test(error.message)) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  // the rest are about the offer they accepted
  const { data: app } = await db.from("applications").select("id, status").eq("user_id", uid).eq("status", "accepted").limit(1).maybeSingle();
  if (!app) return NextResponse.json({ error: "accept an offer first: your move plan starts then" }, { status: 400 });
  const id = app.id as string;

  if (b.action === "settings") {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (b.home_airport) patch.home_airport = b.home_airport;
    if (b.dest_airport) patch.dest_airport = b.dest_airport;
    if (b.arrive_by !== undefined) patch.arrive_by = b.arrive_by;
    if (b.booking_mode) patch.booking_mode = b.booking_mode;
    if (b.start_date) patch.start_date = b.start_date;
    await db.from("move_plans").update(patch).eq("application_id", id).eq("user_id", uid);
    await logEvent({ userId: uid, actor: "user", action: "move.settings", applicationId: id, context: { fields: Object.keys(patch).filter((k) => k !== "updated_at") } });
    // new airports or dates: a fresh search for them
    if (b.home_airport || b.dest_airport || b.arrive_by) {
      await enqueue({ userId: uid, agent: "travel", task: "search", payload: { applicationId: id }, idempotencyKey: `travel-search:${id}:settings:${Date.now()}` });
      after(() => drain("inline-travel", 1).catch(() => {}));
    }
    return NextResponse.json({ ok: true });
  }
  if (b.action === "search") {
    await enqueue({ userId: uid, agent: "travel", task: "search", payload: { applicationId: id, kinds: b.kinds }, idempotencyKey: `travel-search:${id}:${b.kinds.join("-")}:${new Date().toISOString().slice(0, 13)}` });
    after(() => drain("inline-travel", 1).catch(() => {}));
    return NextResponse.json({ ok: true });
  }
  if (b.action === "booked") {
    const { data: o } = await db.from("trip_options").select("id, kind").eq("id", b.optionId).eq("user_id", uid).eq("application_id", id).maybeSingle();
    if (!o) return NextResponse.json({ error: "not found" }, { status: 404 });
    await db.from("trip_options").update({ chosen_at: new Date().toISOString() }).eq("id", o.id);
    const step = o.kind === "flight" ? "travel.flight" : o.kind === "car" ? null : "travel.stay";
    if (step) await logEvent({ userId: uid, actor: "user", action: "journey.step", applicationId: id, context: { key: `${id}:${step}`, done: true } });
    return NextResponse.json({ ok: true });
  }
  if (b.action === "draft") {
    await enqueue({ userId: uid, agent: "planner", task: b.kind, payload: { applicationId: id, reason: b.reason }, idempotencyKey: `${b.kind}:${id}:${new Date().toISOString().slice(0, 10)}` });
    after(() => drain("inline-draft", 1).catch(() => {}));
    return NextResponse.json({ ok: true });
  }

  // option (b): a payment link from Jinko for the offers they chose. built in this request, so their details (a
  // passport number, if they gave it) go straight to the provider and are never queued, logged or stored
  const { data: opts } = await db.from("trip_options").select("id, kind, title, offer_ref, source, starts_at").in("id", b.optionIds).eq("user_id", uid).eq("application_id", id);
  const usable = (opts ?? []).filter((o) => o.offer_ref && String(o.source) === "monid:jinko");
  if (!usable.length || usable.length !== b.optionIds.length) return NextResponse.json({ error: "those options can't be booked with a payment link: book them on the provider's site instead" }, { status: 400 });
  const { data: booking, error } = await db
    .from("trip_bookings")
    .insert({ user_id: uid, application_id: id, provider: "jinko", status: "building", items: usable.map((o) => ({ kind: o.kind, offer_ref: o.offer_ref, title: o.title, starts_at: o.starts_at })) })
    .select("id")
    .single();
  if (error || !booking) return NextResponse.json({ error: error?.message ?? "couldn't start the booking" }, { status: 400 });
  await logEvent({ userId: uid, actor: "user", action: "travel.book_requested", capability: "travel.book", applicationId: id, context: { items: usable.length } });
  const travellers = Object.fromEntries(Object.entries(b.travellers).filter(([, v]) => typeof v === "string" && v.trim())) as Record<string, string>;
  after(() => buildTrip(uid, booking.id as string, travellers).then(() => undefined, () => undefined));
  return NextResponse.json({ ok: true, bookingId: booking.id });
}
