import { after, NextResponse, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { userPlan } from "@/lib/budget";
import { logEvent } from "@/lib/events";
import { drain } from "@/lib/jobs";
import { startShortlist } from "@/lib/kickoff";
import { profileGaps } from "@/lib/profile";
import { answer, skip } from "@/lib/profile-questions";
import { getProfile, updateProfile } from "@/lib/profile-store";

export const runtime = "nodejs";
export const maxDuration = 300;

const words = z.string().max(4000);
const Body = z.object({
  key: z.string().max(60),
  value: z.union([words, z.number(), z.array(z.string().max(200)).max(40), z.record(z.string().max(20), words), z.null()]).optional(),
  skip: z.boolean().optional(),
});
// what the search needs before it can start
const SEARCH = ["goals.study_level", "goals.fields", "preferences.regions"];

// one line of the profile, answered by hand (lib/profile-questions). no AI call, so it works while the agents are paused
export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check your answer and try again." }, { status: 400 });
  const { key, value, skip: pass } = parsed.data;
  const uid = auth.user.id;
  const change = (p: Parameters<typeof answer>[0]) => (pass ? skip(p, key) : answer(p, key, value ?? null));
  const first = change(await getProfile(uid));
  if (first.error !== undefined) return NextResponse.json({ error: first.error }, { status: 400 });
  if (key === "preferences.regions") {
    const { plan } = await userPlan(uid);
    if ((first.profile.preferences.regions?.length ?? 0) > plan.maxRegions)
      return NextResponse.json({ error: `Your ${plan.name} plan covers ${plan.maxRegions} region${plan.maxRegions > 1 ? "s" : ""}.` }, { status: 402 });
  }
  // read again as it's saved: an agent may have added something in between
  const saved = await updateProfile(uid, (p) => change(p).profile ?? p);
  await logEvent({ userId: uid, actor: "user", action: "profile.answered", context: { key, skipped: !!pass } }).catch(() => {});
  if (!pass && SEARCH.includes(key)) {
    const started = await startShortlist(uid, "preferences").catch(() => false);
    if (started) after(() => drain("inline-kickoff", 1).catch(() => {}));
  }
  const [{ data: row }, { count: referees }] = await Promise.all([
    admin().from("profiles").select("portal_details").eq("id", uid).single(),
    admin().from("recommenders").select("id", { count: "exact", head: true }).eq("user_id", uid),
  ]);
  return NextResponse.json({ ok: true, left: profileGaps(saved, row?.portal_details as Record<string, unknown> | null, referees ?? 0).length });
}
