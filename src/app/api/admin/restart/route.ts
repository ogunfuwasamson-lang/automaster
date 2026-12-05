import { NextResponse, after, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { restart } from "@/lib/restart";

// staff: the restart buttons (admin Stopped tab, each user's page, the banner). dry: true answers how many and about
// what it costs, for the confirm, and changes nothing
const Body = z.object({
  action: z.enum(["ai_resume", "run_queue", "release_stuck", "run_now", "retry", "try_again", "try_now", "allow_more", "raise_limit"]),
  ids: z.array(z.string().uuid()).max(500).optional(),
  applicationId: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  usd: z.number().min(0).max(200).optional(),
  dry: z.boolean().optional(),
});

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data: me } = await admin().from("profiles").select("is_admin").eq("id", auth.user.id).maybeSingle();
  if (!me?.is_admin) return NextResponse.json({ error: "not found" }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  // after the answer: a round of the queue, and a browser run if one is due, so restarted work starts now
  const kick = () =>
    after(async () => {
      const { drain } = await import("@/lib/jobs");
      await drain("admin-restart", 5).catch(() => {});
      await fetch(`${req.nextUrl.origin}/api/runner/work`, { method: "POST", headers: { authorization: `Bearer ${process.env.CRON_SECRET}` }, signal: AbortSignal.timeout(8000) }).catch(() => {});
    });
  try {
    const out = await restart(auth.user.id, parsed.data, kick);
    return NextResponse.json(out, { status: out.ok ? 200 : 409 });
  } catch (e) {
    return NextResponse.json({ ok: false, count: 0, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
