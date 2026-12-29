import "server-only";
import { admin } from "@/lib/supabase/admin";
import { belongs, CATALOG_COLUMNS, eligible, scoreMatch, wantsOf, type CatalogRow, type Fit } from "@/lib/funding-catalog";
import { every } from "@/lib/paging";
import { inText, ORIGINS } from "@/content/countries";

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
  outside?: boolean; // not where the student said they want to study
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

// every award in the catalog that takes students from abroad, kept for ten minutes. going through these here costs a
// student nothing, where the query above reads tens of thousands of rows for each of them.
// read in the order of the index that holds just these (0052, intl_eligible and slug): by id it walked the whole table,
// past the 8 seconds a query gets, and every student got none (28 dec 2026)
const readOpen = (day: string) =>
  every<CatalogRow>((a, b) =>
    admin()
      .from("funding_opportunities")
      .select(CATALOG_COLUMNS)
      .eq("intl_eligible", true)
      .not("slug", "is", null)
      .not("source_id", "is", null)
      .in("status", ["open", "upcoming", "rolling", "unknown"])
      .in("review_state", ["auto_verified", "reviewed"])
      .or(`deadline.is.null,deadline.gte.${day}`)
      .order("slug")
      .range(a, b) as unknown as PromiseLike<{ data: CatalogRow[] | null; error: { message: string } | null }>,
  );
let pool: { at: number; rows: CatalogRow[] } | null = null;
let coming: Promise<CatalogRow[]> | null = null; // one read for everyone who asks while it's on its way
export async function openAwards(now = Date.now()): Promise<CatalogRow[]> {
  if (pool && now - pool.at < 10 * 60_000) return pool.rows;
  coming ??= readOpen(new Date(now).toISOString().slice(0, 10))
    .then((rows) => (pool = { at: now, rows }).rows)
    .finally(() => {
      coming = null;
    });
  return coming;
}

const ENOUGH = 5;
const REGION_NAMES = new Intl.DisplayNames(["en"], { type: "region" });
// a country as it reads in a sentence ("the Netherlands")
export function place(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const name = ORIGINS.find((o) => o.iso === iso)?.name ?? REGION_NAMES.of(iso);
  return name && name !== iso ? inText({ name }) : null;
}
// "Stipendium Hungaricum" and "Stipendium Hungaricum: applicants from Ethiopia" are one award from two sources
const sameAward = (r: CatalogRow) => r.name.split(":")[0].replace(/\([^)]*\)/g, "").trim().toLowerCase();

// a choice, not twelve of the same: a few from one funder, and a few in one country, before the rest fill the places left
// (ten chinese universities give the same government's scholarship, and twenty swedish ones waive fees the same way).
// the list keeps its order, best first
export function varied<T extends { row: Pick<CatalogRow, "sponsor" | "host_countries"> }>(list: T[], limit: number, perFunder = 4, perCountry = 5): T[] {
  const n = new Map<string, number>();
  const keep = new Set<T>();
  for (const m of list) {
    if (keep.size >= limit) break;
    const from = [[`f:${m.row.sponsor?.toLowerCase()}`, m.row.sponsor ? perFunder : Infinity], [`c:${m.row.host_countries[0]}`, m.row.host_countries.length === 1 ? perCountry : Infinity]] as const;
    if (from.some(([k, most]) => (n.get(k) ?? 0) >= most)) continue;
    keep.add(m);
    for (const [k] of from) n.set(k, (n.get(k) ?? 0) + 1);
  }
  for (const m of list) if (keep.size < limit) keep.add(m);
  return list.filter((m) => keep.has(m));
}

// the awards worth a student's time, best first: the same rules and score as above, without the long shots and the ones
// that need a person to judge. a short list of good ones beats a long one. pure
export function bestAwards(rows: CatalogRow[], profile: ProfileLike, schools: string[], today: string, limit = 12): CatalogMatch[] {
  const w = wantsOf(profile, schools, today);
  const once = (list: CatalogMatch[]) => {
    const seen = new Set<string>();
    return list.filter((m) => !seen.has(sameAward(m.row)) && seen.add(sameAward(m.row)));
  };
  const rank = (x: typeof w) => once(
    rows
      .filter((r) => eligible(r, x) && belongs(r, x))
      .map((r): CatalogMatch => ({ row: r, ...scoreMatch(r, x) }))
      .filter((m) => m.fit !== "long_shot")
      .sort((a, b) => b.score - a.score || (a.row.deadline ?? "9").localeCompare(b.row.deadline ?? "9") || a.row.name.localeCompare(b.row.name)),
  );
  const mine = varied(rank(w), limit);
  if (!w.hosts.length) return mine;
  // there's little where they want to study, or little of it pays for everything: the ones that do somewhere else, with
  // a date to work to, are worth knowing about, and each says where it is
  const paid = mine.filter((m) => m.row.full_funding && m.row.deadline).length;
  if (mine.length >= ENOUGH && paid >= 2) return mine;
  const have = new Set(mine.map((m) => sameAward(m.row)));
  const others = rank({ ...w, hosts: [] })
    .filter((m) => m.row.full_funding && m.row.deadline && !have.has(sameAward(m.row)))
    .slice(0, mine.length < ENOUGH ? 4 : 2)
    .map((m): CatalogMatch => {
      const at = m.row.host_countries.length === 1 ? place(m.row.host_countries[0]) : null;
      return { ...m, fit: "possible", outside: true, why: `${m.why}; ${at ? `in ${at}, ` : ""}outside the places you chose` };
    });
  return [...mine, ...others];
}

// puts them on the student's Funding tab. what's there already stays exactly as it is, whatever they've done with it.
// returns how many are new
export async function placeAwards(userId: string, matches: CatalogMatch[]): Promise<number> {
  if (!matches.length) return 0;
  const { data, error } = await admin()
    .from("user_funding")
    .upsert(matches.map((m) => ({ user_id: userId, opportunity_id: m.row.id, fit: m.fit, why: m.why })), { onConflict: "user_id,opportunity_id", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(`user_funding (round): ${error.message}`);
  return data?.length ?? 0;
}
