import { NextResponse, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { storedStatus } from "@/lib/funding-status";

export const runtime = "nodejs";

const Body = z.object({
  status: z.enum(["applying", "applied", "awarded", "not_awarded", "not_for_me", "undo"]),
  amount_usd: z.number().int().min(0).max(5_000_000).nullable().optional(),
});

// the student says where they are with an award they were matched to (review P2): applying, applied, awarded (with
// what they won), not awarded, or not for me. Students can only read these rows, so the change is made here, for
// their own rows only
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose where you are with this award." }, { status: 400 });
  const db = admin();
  const { data: row } = await db.from("user_funding").select("id, application_id, opportunity_id").eq("id", id).eq("user_id", auth.user.id).maybeSingle();
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });
  const status = storedStatus(parsed.data.status, !!row.application_id);
  const amount = parsed.data.status === "awarded" ? (parsed.data.amount_usd ?? null) : null;
  const { error } = await db.from("user_funding").update({ status, amount_awarded_usd: amount }).eq("id", id).eq("user_id", auth.user.id);
  if (error) return NextResponse.json({ error: "Couldn't save that. Try again." }, { status: 500 });
  await logEvent({
    userId: auth.user.id,
    actor: "user",
    action: parsed.data.status === "awarded" ? "funding.won" : "funding.status",
    applicationId: (row.application_id as string | null) ?? undefined,
    context: { status, amount_usd: amount, opportunity_id: row.opportunity_id },
  }).catch(() => "");
  return NextResponse.json({ ok: true, status });
}
