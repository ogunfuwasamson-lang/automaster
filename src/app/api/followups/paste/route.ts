import { resumeAfterMailConnected } from "@/lib/requeue";
import { NextResponse, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { isOutage, resting } from "@/lib/ai-health";
import { followupsIn, handedOver, schoolOf } from "@/lib/followups";
import { enqueue } from "@/lib/queue";

export const runtime = "nodejs";
export const maxDuration = 60;

// for applicants without Gmail connected (or an email that came to another address): paste a school's email and
// the follow-up engine does the same as for one it read itself: registers, claims the waiver, adds the calendar event
const Body = z.object({ text: z.string().trim().min(20).max(30000), applicationId: z.uuid().nullable().optional() });

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "paste the whole email, including its links" }, { status: 400 });
  const { text, applicationId } = parsed.data;
  const school = await schoolOf(auth.user.id, applicationId);
  const subject = text.split("\n").find((l) => l.trim())?.slice(0, 160) ?? "Pasted email";
  // the portal agents read pasted emails too (verification codes, sign-up PINs, password resets): keep it, and
  // pick up the submissions that were waiting on an email
  const { data: kept } = await admin().from("pasted_mail").insert({ user_id: auth.user.id, application_id: applicationId ?? null, from_addr: (text.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/) ?? [])[0] ?? null, subject, body: text }).select("id").single();
  await resumeAfterMailConnected(auth.user.id).catch(() => 0);
  try {
    const items = await followupsIn(auth.user.id, handedOver(school, subject, text, Date.now()), { applicationId: applicationId ?? null, school, messageId: null });
    return NextResponse.json({ found: items.length, items });
  } catch (e) {
    if (/budget:/.test(String(e))) return NextResponse.json({ error: "you've used this month's agent allowance" }, { status: 500 });
    // it's ours to come back to, not theirs to send again: the agents read it as soon as they can (lib/followups
    // readPasted), and tell them what it asks for
    const later = kept && (await enqueue({ userId: auth.user.id, agent: "system", task: "pasted", payload: { mailId: kept.id }, idempotencyKey: `pasted:${kept.id}` }).then(() => true).catch(() => false));
    if (later) return NextResponse.json({ found: 0, items: [], later: true }, { status: 202 });
    if (isOutage(e)) return resting();
    return NextResponse.json({ error: "couldn't read that email just now" }, { status: 500 });
  }
}
