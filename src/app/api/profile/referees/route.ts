import { NextResponse, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { refereeProblem } from "@/lib/referees";
import { addReferees } from "@/lib/referees-data";
import { resumeAfterProfileChange } from "@/lib/requeue";
import { requireUser } from "@/lib/supabase/server";

export const runtime = "nodejs";

const Body = z.object({
  referees: z
    .array(z.object({ name: z.string().max(120), email: z.string().max(200), relationship: z.string().max(160).nullish(), organization: z.string().max(160).nullish(), title: z.string().max(120).nullish() }))
    .min(1)
    .max(4),
});

// the people who can write for them, a few at a time, from an application or from Home. the ones already on file stay as
// they are (api/profile/details replaces the whole list)
export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Add their name and email" }, { status: 400 });
  for (const r of parsed.data.referees) {
    const wrong = refereeProblem(r, auth.user.email ? [auth.user.email] : []);
    if (wrong) return NextResponse.json({ error: wrong }, { status: 400 });
  }
  const out = await addReferees(auth.user.id, parsed.data.referees);
  if (!out.added && !out.updated) return NextResponse.json({ error: out.people.length >= 6 ? "You have six referees already. Remove one under Profile, Details" : "They're on your list already" }, { status: 400 });
  // a form that stopped for their names carries on
  await resumeAfterProfileChange(auth.user.id, "referees").catch(() => 0);
  return NextResponse.json({ ok: true, added: out.added, updated: out.updated, referees: out.people.map((r) => ({ id: r.id, name: r.name, email: r.email })) });
}
