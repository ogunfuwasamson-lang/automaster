import { NextResponse, type NextRequest } from "next/server";
import { requireStaff } from "@/lib/staff";
import { logEvent } from "@/lib/events";
import { saveMoveSwitches } from "@/lib/move-switches";

// staff: switch parts of the work after an admission on or off (lib/move-switches). the whole set each time
export async function POST(req: NextRequest) {
  const auth = await requireStaff();
  if (auth instanceof NextResponse) return auth;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "bad request" }, { status: 400 });
  const switches = await saveMoveSwitches(body);
  await logEvent({ userId: auth.user.id, actor: "user", action: "staff.move_switches", context: { switches } }).catch(() => {});
  return NextResponse.json({ switches });
}
