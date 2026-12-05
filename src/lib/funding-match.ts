import "server-only";
import { admin } from "@/lib/supabase/admin";
import { CATALOG_COLUMNS, eligible, scoreMatch, wantsOf, type CatalogRow, type Fit } from "@/lib/funding-catalog";

type ProfileLike = Parameters<typeof wantsOf>[0];

// the universities on the student's list, by name
export async function studentSchools(userId: string): Promise<string[]> {
  const { data } = await admin().from("applications").select("programs(schools(name))").eq("user_id", userId).limit(300);
  const names = (data ?? []).map((a) => (a.programs as unknown as { schools?: { name?: string } } | null)?.schools?.name).filter((n): n is string => !!n);
  return [...new Set(names)];
}

export interface CatalogMatch {
  row: CatalogRow;
  score: number;
  fit: Fit;
  why: string;
}

// the funding catalog's best matches for a student (lib/funding-catalog has the rules). empty, never an error, when
// migration 0042 hasn't been run: the live search carries on as before.
export async function matchCatalog(userId: string, profile: ProfileLike, limit = 25): Promise<CatalogMatch[]> {
  const w = wantsOf(profile, await studentSchools(userId).catch(() => []));
  const db = admin();
  const base = () => {
    let q = db
      .from("funding_opportunities")
      .select(CATALOG_COLUMNS)
      .not("source_id", "is", null)
      .in("status", ["open", "upcoming", "rolling", "unknown"])
      .in("review_state", ["auto_verified", "reviewed"])
      .or(`deadline.is.null,deadline.gte.${w.today}`)
      .or(`levels.eq.{},levels.cs.{${w.level}}`);
    q = w.citizenship.length ? q.or(`nationalities.eq.{},nationalities.ov.{${w.citizenship.join(",")}}`) : q.eq("nationalities", "{}");
    if (w.hosts.length) q = q.or(`host_countries.eq.{},host_countries.ov.{${w.hosts.join(",")}}`);
    return q;
  };
  // awards open to outside applicants; then the awards of the universities on the student's list
  const open = base().or("provider_type.neq.university,intl_eligible.eq.true,provider_type.is.null").order("full_funding", { ascending: false, nullsFirst: false }).order("amount_usd", { ascending: false, nullsFirst: false }).limit(1500);
  const safe = w.schools.map((s) => s.replace(/[^\p{L}\p{N} &-]/gu, " ").replace(/\s+/g, " ").trim()).filter((s) => s.length > 3).slice(0, 20);
  const theirs = safe.length ? base().eq("provider_type", "university").or(safe.map((s) => `institution.ilike."*${s}*"`).join(",")).limit(1500) : null;
  const [a, b] = await Promise.all([open, theirs ?? Promise.resolve({ data: [], error: null })]);
  if (a.error) return []; // columns missing (0042 not run) or the query failed: no catalog matches this time
  const rows = [...((a.data ?? []) as unknown as CatalogRow[]), ...(((b as { data: unknown[] | null }).data ?? []) as CatalogRow[])];
  const seen = new Set<string>();
  return rows
    .filter((r) => !seen.has(r.id) && seen.add(r.id) && eligible(r, w))
    .map((r) => ({ row: r, ...scoreMatch(r, w) }))
    .sort((x, y) => y.score - x.score)
    .slice(0, limit);
}
