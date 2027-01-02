import { NextResponse, after, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { queueRunner } from "@/agents/runner";
import { kick } from "@/lib/kick";
import { accountMade, showAccount } from "@/lib/school-account";

export const runtime = "nodejs";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("show") }), // the link, the email and the password to make it with
  z.object({ action: z.literal("another") }), // their site refused the password: one with letters and numbers only
  z.object({ action: z.literal("made") }),
  z.object({ action: z.literal("own"), login: z.string().trim().min(1).max(200), password: z.string().min(1).max(200) }), // made with their own
]);

// the account on the school's site that the applicant makes themselves, while their essays are written (lib/open-door).
// the password is only ever in the answer to this call, never in a page
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Add your email or user ID, and the password" }, { status: 400 });
  const { id } = await ctx.params;
  if (b.data.action === "show" || b.data.action === "another") {
    const a = await showAccount(auth.user.id, id, b.data.action === "another");
    return a ? NextResponse.json(a, { headers: { "cache-control": "private, no-store" } }) : NextResponse.json({ error: "We haven't found their form yet" }, { status: 404 });
  }
  const r = await accountMade(auth.user.id, id, b.data.action === "own" ? { login: b.data.login, password: b.data.password } : undefined);
  if (!r.ok) return NextResponse.json({ error: "We haven't found their form yet" }, { status: 404 });
  for (const go of r.go) await queueRunner(auth.user.id, go, { note: "signing in with the account you made" });
  if (r.go.length) after(() => kick("/api/runner/work"));
  return NextResponse.json({ ok: true });
}
