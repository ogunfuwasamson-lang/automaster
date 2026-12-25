import { NextResponse, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { isOutage, resting } from "@/lib/ai-health";
import { logEvent } from "@/lib/events";
import { assessText } from "@/lib/scam-server";

export const runtime = "nodejs";
export const maxDuration = 60;

// "is this a scam?": an email, a letter or a housing listing the applicant pastes (lib/scam-server). twenty a day
const Body = z.object({ text: z.string().trim().min(40).max(15_000), kind: z.enum(["email", "letter", "listing"]) });

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "paste the whole email, letter or listing (at least a few lines)" }, { status: 400 });
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await admin().from("events").select("id", { count: "exact", head: true }).eq("user_id", auth.user.id).eq("action", "scam.checked").gte("created_at", since);
  if ((count ?? 0) >= 20) return NextResponse.json({ error: "that's twenty checks today: try again tomorrow" }, { status: 429 });
  try {
    const a = await assessText(auth.user.id, parsed.data);
    await logEvent({ userId: auth.user.id, actor: "user", action: "scam.checked", context: { kind: parsed.data.kind, verdict: a.verdict } });
    return NextResponse.json(a);
  } catch (e) {
    if (isOutage(e)) return resting();
    return NextResponse.json({ error: /budget:/.test(String(e)) ? "checks are paused for now: try again later" : "couldn't check it right now" }, { status: 503 });
  }
}
