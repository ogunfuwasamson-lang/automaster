import { NextResponse, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { logEvent } from "@/lib/events";
import { DetailsSchema } from "@/lib/details-schema";
import { BASICS, basicsMissing } from "@/lib/form-basics";
import type { PortalDetails } from "@/lib/portal-fields";
import { resumeAfterProfileChange } from "@/lib/requeue";

export const runtime = "nodejs";

// the step before signing (lib/form-basics): only these fields, merged into what's on file. the full details form
// (api/profile/details) also replaces the referees, so it can't be used from here
const KEYS = BASICS.map((b) => b.key);
const Body = z.object({ details: DetailsSchema });

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: `check the ${parsed.error.issues.map((i) => String(i.path.at(-1)).replace(/_/g, " ")).join(", ")}` }, { status: 400 });
  const given = Object.fromEntries(Object.entries(parsed.data.details as Record<string, unknown>).filter(([k, v]) => KEYS.includes(k) && typeof v === "string" && v.trim())) as Record<string, string>;
  const wrongName = ["legal_first_name", "legal_last_name"].find((k) => /\d/.test(given[k] ?? ""));
  if (wrongName) return NextResponse.json({ error: `your ${wrongName.replace(/_/g, " ")} has a number in it: write it exactly as on your passport` }, { status: 400 });
  const born = given.date_of_birth;
  if (born && (born > new Date(Date.now() - 12 * 365.25 * 86_400_000).toISOString().slice(0, 10) || born < "1925-01-01")) return NextResponse.json({ error: "check your date of birth" }, { status: 400 });
  if (given.phone && given.phone.replace(/\D/g, "").length < 7) return NextResponse.json({ error: "write your phone number with its country code, like +234 803 555 0100" }, { status: 400 });
  const uid = auth.user.id;
  const db = admin();
  const { data: cur, error } = await db.from("profiles").select("portal_details").eq("id", uid).single();
  if (error) return NextResponse.json({ error: "couldn't save that: try again" }, { status: 500 });
  const next = { ...((cur?.portal_details as Record<string, unknown>) ?? {}), ...given };
  const { error: failed } = await db.from("profiles").update({ portal_details: next }).eq("id", uid);
  if (failed) return NextResponse.json({ error: "couldn't save that: try again" }, { status: 500 });
  await logEvent({ userId: uid, actor: "user", action: "profile.details_saved", context: { basics: Object.keys(given).length } });
  await resumeAfterProfileChange(uid, "form details").catch(() => 0);
  return NextResponse.json({ ok: true, missing: basicsMissing(next as PortalDetails) });
}
