import { NextResponse, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";

const Body = z.object({ hours: z.union([z.literal(0), z.literal(1), z.literal(4), z.literal(24)]) });

// staff: pause every AI call for a while (the circuit breaker's own setting, lib/ai-health), or lift a pause. queued
// work waits and carries on afterwards; nothing is lost. each pause and resume is logged as an event
export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = admin();
  const { data: me } = await db.from("profiles").select("is_admin").eq("id", auth.user.id).single();
  if (!me?.is_admin) return NextResponse.json({ error: "not found" }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const { hours } = parsed.data;
  const until = hours ? new Date(Date.now() + hours * 3600_000).toISOString() : "";
  const { error } = await db.from("billing_settings").upsert({ key: "ai_paused_until", value: until });
  if (error) return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 });
  await db.from("events").insert({ user_id: auth.user.id, actor: "staff", action: hours ? "ai.paused" : "ai.resumed", context: hours ? { hours, until } : {} });
  return NextResponse.json({ ok: true, until: until || null });
}
