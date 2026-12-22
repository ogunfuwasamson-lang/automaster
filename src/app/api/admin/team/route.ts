import { NextResponse, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireStaff } from "@/lib/staff";
import { admin } from "@/lib/supabase/admin";
import { setTeam } from "@/lib/team";

const Body = z.object({ userId: z.uuid(), team: z.boolean() });

// staff: mark an account as a team or test account (left out of the dashboard's numbers), or back to a real user
export async function POST(req: NextRequest) {
  const auth = await requireStaff();
  if (auth instanceof NextResponse) return auth;
  const db = admin();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  await setTeam(parsed.data.userId, parsed.data.team);
  return NextResponse.json({ ok: true });
}
