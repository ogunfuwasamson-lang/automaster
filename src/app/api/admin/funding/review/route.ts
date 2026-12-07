import { NextResponse, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { cleanFix } from "@/app/admin/sections";

const Body = z.object({
  id: z.uuid(),
  outcome: z.enum(["ok", "fixed", "rejected"]),
  fields: z.record(z.string(), z.unknown()).optional(),
  notes: z.string().max(1000).optional(),
});

// staff: a person's verdict on a funding catalog record (the console's review queue). looks right: students can see
// it; fixed: the corrected facts, then students see it; rejected: hidden for good. each is saved as a review
// (reviewer staff:<id>), and the loader puts staff verdicts back after every reload (scripts/funding/to_sql.py)
export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = admin();
  const { data: me } = await db.from("profiles").select("is_admin").eq("id", auth.user.id).single();
  if (!me?.is_admin) return NextResponse.json({ error: "not found" }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const { id, outcome, notes } = parsed.data;
  const fix = outcome === "fixed" ? cleanFix(parsed.data.fields ?? {}) : {};
  if (outcome === "fixed" && !Object.keys(fix).length) return NextResponse.json({ error: "Change at least one fact, or choose Looks right." }, { status: 400 });
  const now = new Date().toISOString();
  const changesMoney = "amount_min" in fix || "amount_max" in fix || "currency" in fix;
  const { data: row, error } = await db
    .from("funding_opportunities")
    .update({
      ...fix,
      ...(changesMoney ? { amount_usd: null } : {}),
      review_state: outcome === "rejected" ? "rejected" : "reviewed",
      ...(outcome === "rejected" ? {} : { verified_at: now }),
      updated_at: now,
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 });
  if (!row) return NextResponse.json({ error: "That record isn't there any more." }, { status: 404 });
  await db.from("funding_reviews").insert({ opportunity_id: id, reviewer: `staff:${auth.user.id}`, outcome, fields: fix, notes: notes?.trim() || null, created_at: now });
  return NextResponse.json({ ok: true });
}
