import { NextResponse, after, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { updateProfile } from "@/lib/profile-store";
import { REGIONS } from "@/lib/profile";
import { logEvent } from "@/lib/events";
import { userPlan } from "@/lib/budget";
import { startShortlist } from "@/lib/kickoff";
import { drain } from "@/lib/jobs";
import { admin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const maxDuration = 300;

// the user's own choices of where and what to study. set directly, no agent in between.
const Body = z.object({
  study_level: z.enum(["undergraduate", "masters", "phd"]).optional(),
  regions: z.array(z.string()).max(9).optional(),
  degree_types: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  fields: z.array(z.string().trim().min(1).max(60)).max(8).optional(),
  target_term: z.string().trim().max(40).optional(),
  // what they would rather not have: places, kinds of course, anything the shortlist should leave out
  avoid: z.array(z.string().trim().min(1).max(80)).max(12).optional(),
  // the browser's own time zone, so the morning email and the morning's new matches arrive in their morning
  timezone: z.string().trim().max(64).optional(),
});

const validZone = (tz: string) => {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    return /^[A-Za-z_]+\/[A-Za-z_\-/]+$/.test(tz);
  } catch {
    return false;
  }
};

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  const { regions, degree_types, study_level, fields, target_term, timezone, avoid } = parsed.data;
  if (timezone && validZone(timezone)) await admin().from("profiles").update({ timezone }).eq("id", auth.user.id);
  const cleanRegions = regions?.filter((r) => REGIONS[r]);
  const { plan } = await userPlan(auth.user.id);
  if (cleanRegions && cleanRegions.length > plan.maxRegions) {
    return NextResponse.json({ error: `your ${plan.name} plan covers ${plan.maxRegions} region${plan.maxRegions > 1 ? "s" : ""}.` }, { status: 402 });
  }
  await updateProfile(auth.user.id, (p) => ({
    ...p,
    preferences: { ...p.preferences, ...(cleanRegions ? { regions: cleanRegions } : {}), ...(avoid ? { avoid } : {}) },
    goals: { ...p.goals, ...(degree_types ? { degree_types } : {}), ...(study_level ? { study_level } : {}), ...(fields ? { fields } : {}), ...(target_term ? { target_term } : {}) },
  }));
  await logEvent({ userId: auth.user.id, actor: "user", action: "preferences.updated", context: { regions: cleanRegions, degree_types, study_level } });
  // level, regions and fields are all the shortlist needs: start it now, while they finish the rest of setup
  const started = await startShortlist(auth.user.id, "preferences").catch(() => false);
  if (started) after(() => drain("inline-kickoff", 1).catch(() => {}));
  return NextResponse.json({ ok: true, shortlist: started });
}
