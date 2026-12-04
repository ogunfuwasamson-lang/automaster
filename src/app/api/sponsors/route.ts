import { NextResponse, after, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { drain } from "@/lib/jobs";
import { RELATIONSHIPS, addSponsor, removeSponsor } from "@/lib/sponsors";

export const runtime = "nodejs";
export const maxDuration = 120;

// the people the applicant asks Ivyward to approach for support (lib/sponsors). adding one is their consent to
// contact that person; every email to them still waits for the applicant to read and send it
const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("add"),
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().max(200),
    relationship: z.enum(RELATIONSHIPS),
    organization: z.string().max(160).optional(),
    role: z.string().max(120).optional(),
    ask: z.string().max(600).optional(),
    consent: z.literal(true),
  }),
  z.object({ action: z.literal("remove"), id: z.uuid() }),
]);

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "check the details and try again" }, { status: 400 });
  const b = parsed.data;
  if (b.action === "remove") {
    const ok = await removeSponsor(auth.user.id, b.id);
    return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const { data: app } = await admin().from("applications").select("id").eq("user_id", auth.user.id).in("status", ["accepted", "admitted"]).order("status", { ascending: true }).limit(1).maybeSingle();
  const r = await addSponsor(auth.user.id, { name: b.name, email: b.email, relationship: b.relationship, organization: b.organization, role: b.role, ask: b.ask, applicationId: (app?.id as string) ?? null });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  after(() => drain("inline-sponsor", 1).catch(() => {}));
  return NextResponse.json({ ok: true, id: r.id });
}
