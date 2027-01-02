import "server-only";
import { aheadFor, type Ahead } from "@/lib/ahead";
import { loadProfile } from "@/lib/profile";
import { admin } from "@/lib/supabase/admin";

// the visa and the money for the places a student has picked (lib/ahead), for the page and the phone apps
export async function loadAhead(userId: string, also?: string | null, today = new Date().toISOString().slice(0, 10)): Promise<Ahead[]> {
  const db = admin();
  const [{ data: row }, { data: apps }] = await Promise.all([
    db.from("profiles").select("profile, portal_details, target_term").eq("id", userId).maybeSingle(),
    db.from("applications").select("status, programs(degree, schools(name, city, country))").eq("user_id", userId).not("status", "in", "(dropped,withdrawn,researching)").limit(500),
  ]);
  const at = ((apps ?? []) as unknown as AtRow[]).flatMap((a) => placeOf(a) ?? []);
  return aheadFor({ apps: at, profile: loadProfile(row?.profile), details: (row?.portal_details ?? {}) as Record<string, string | null>, term: row?.target_term as string | null, today }, also);
}

export type AtRow = { status: string; programs: { degree?: string | null; schools: { name: string; city?: string | null; country?: string | null } | null } | null };
// where an application is, for lib/ahead. a scholarship's country says little about where they'll study
export const placeOf = (a: AtRow) => (a.programs?.schools && a.programs.degree !== "Scholarship" ? { status: a.status, country: a.programs.schools.country ?? null, place: a.programs.schools.city || a.programs.schools.name } : null);
