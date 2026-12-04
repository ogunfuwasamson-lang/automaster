import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { saveMoveSwitches } from "@/lib/move-switches";

// staff: switch parts of the work after an admission on or off (lib/move-switches). the whole set each time
export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data: me } = await admin().from("profiles").select("is_admin").eq("id", auth.user.id).single();
  if (!me?.is_admin) return NextResponse.json({ error: "not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "bad request" }, { status: 400 });
  const switches = await saveMoveSwitches(body);
  await logEvent({ userId: auth.user.id, actor: "user", action: "staff.move_switches", context: { switches } }).catch(() => {});
  return NextResponse.json({ switches });
}
