import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { setupAction } from "@/lib/setup-funnel";

export const runtime = "nodejs";

// the applicant reached a setup screen, finished setup or pressed Skip (review P5/G7). Recorded once each per account,
// so People › Growth shows where people stop in setup, the required WhatsApp step included (lib/setup-funnel)
export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { step?: unknown } | null;
  const action = setupAction(body?.step);
  if (!action) return NextResponse.json({ error: "unknown step" }, { status: 400 });
  const { data } = await admin().from("events").select("id").eq("user_id", auth.user.id).eq("action", action).limit(1);
  if (!data?.length) await logEvent({ userId: auth.user.id, actor: "user", action }).catch(() => "");
  return NextResponse.json({ ok: true });
}
