import { NextResponse, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { isOutage, resting } from "@/lib/ai-health";
import { practiceTurn } from "@/lib/practice";

export const runtime = "nodejs";
export const maxDuration = 120;

// one turn of a mock interview (lib/practice): their answer in, the coach's notes and the next question out
const Body = z.object({ sessionId: z.uuid().nullable().optional(), kind: z.enum(["visa", "school"]), applicationId: z.uuid().nullable().optional(), answer: z.string().max(4000).nullable().optional(), again: z.array(z.string().trim().min(1).max(600)).max(7).optional() });

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    return NextResponse.json(await practiceTurn(auth.user.id, parsed.data));
  } catch (e) {
    if (isOutage(e)) return resting();
    return NextResponse.json({ error: /budget:/.test(String(e)) ? "practice is paused until next month" : "couldn't continue the interview: try again" }, { status: 503 });
  }
}
