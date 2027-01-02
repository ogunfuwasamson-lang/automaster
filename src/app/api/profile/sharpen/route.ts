import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { getProfile, updateProfile } from "@/lib/profile-store";
import { logEvent } from "@/lib/events";
import { applySharpen, sharpenState, type SharpenKey } from "@/lib/sharpen";
import { openScholarships } from "@/lib/open-scholarships";
import type { Profile } from "@/lib/profile";

export const runtime = "nodejs";

const KEYS = ["citizenship", "funding", "budget", "english", "tests", "grades", "applying"] as const;
const Body = z.object({
  key: z.enum(KEYS),
  value: z.string().trim().min(1).max(60),
});

// ?only=grades,funding: a page that asks for just what it needs, in that order (the shortlist). ?skip=english: passed over
// for now, in this sitting
const keysIn = (req: NextRequest, name: "only" | "skip"): SharpenKey[] => (req.nextUrl.searchParams.get(name) ?? "").split(",").filter((k): k is SharpenKey => (KEYS as readonly string[]).includes(k));

async function state(userId: string, p: Profile, req: NextRequest) {
  const only = keysIn(req, "only"), skip = keysIn(req, "skip");
  const { data } = await admin().from("profiles").select("portal_details").eq("id", userId).single();
  const passport = ((data?.portal_details ?? {}) as Record<string, string | undefined>).passport_country ?? null;
  const all = sharpenState(p, passport);
  const pick = <T extends { key: SharpenKey }>(qs: T[]) => (only.length ? only.flatMap((k) => qs.filter((q) => q.key === k)) : qs);
  const s = { open: pick(all.open), questions: pick(all.questions) };
  return {
    next: s.open.find((q) => !skip.includes(q.key)) ?? null,
    done: s.questions.length - s.open.length,
    total: s.questions.length,
    scholarships: openScholarships(p.identity.citizenship ?? passport, p.preferences.regions ?? []).slice(0, 6),
  };
}

// "sharpen your matches" (lib/sharpen): the next question, and saving an answer
export async function GET(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await state(auth.user.id, await getProfile(auth.user.id), req));
}

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Pick one of the answers" }, { status: 400 });
  const { key, value } = parsed.data;
  const p = await updateProfile(auth.user.id, (x) => applySharpen(x, key as SharpenKey, value));
  await logEvent({ userId: auth.user.id, actor: "user", action: "profile.sharpened", context: { key, value: key === "citizenship" ? "set" : value } }).catch(() => {});
  return NextResponse.json(await state(auth.user.id, p, req));
}
