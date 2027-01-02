import "server-only";
import { admin } from "@/lib/supabase/admin";
import { getProfile } from "@/lib/profile-store";
import { searchFields, type Profile } from "@/lib/profile";
import { chanceOf, mix, type Chance, type ChanceFacts } from "@/lib/chance";
import { enqueue } from "@/lib/queue";
import { rankMatches, type LibraryProgram, type Match, type MatchPrefs, type StudyLevel } from "@/lib/match-rules";
import { matchCriteria } from "@/lib/sharpen";
import { searchableRegions, usStudyBlocked } from "@/lib/us-visa-suspension";
import { every } from "@/lib/paging";

export type InstantMatch = Match & { awards: number; chance: Pick<Chance, "band" | "line"> | null };

const today = () => new Date().toISOString().slice(0, 10);
const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

// the checked library, cached for ten minutes per server: the public matcher reads it on every visit
let cache: { at: number; rows: LibraryProgram[] } | null = null;
async function library(): Promise<LibraryProgram[]> {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.rows;
  // every checked programme: the database hands back 1,000 rows a request, and the library is past that (review R3)
  const data = await every((a, b) =>
    admin()
      .from("programs")
      .select("id, name, degree, url, kind, deadlines, funding_signals, test_policy, tuition_usd, duration_months, ielts_min, toefl_min, schools!inner(name, country, region, ranking_note)")
      .not("schools.region", "is", null)
      // checked programmes only: one added from an applicant's admission letter isn't researched yet (agents/admission)
      .not("verified_at", "is", null)
      .order("id")
      .range(a, b),
  );
  const rows = data.map((r) => ({ ...r, school: r.schools as unknown as LibraryProgram["school"] })) as unknown as LibraryProgram[];
  cache = { at: Date.now(), rows };
  return rows;
}

// matches for what someone told us (level, fields, regions), with the scholarships on file for each (open to
// international applicants, or not known either way). no model call. who: what we know about them, so the list is a mix of
// likely, possible and ambitious (lib/chance), each with its reason; without it, the best-ranked ones
export async function matchesFor(a: { level: StudyLevel | null; fields: string[] | null; regions: string[] } & MatchPrefs, limit = 6, who?: Profile): Promise<InstantMatch[]> {
  if (!a.regions.length) return [];
  const rows = await library(), day = today();
  const ranked = rankMatches(rows, a, day, who ? limit * 6 : limit);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const judged = new Map(who ? ranked.map((m) => [m.programId, chanceOf(who, byId.get(m.programId) as ChanceFacts, day)]) : []);
  const picked = who ? mix(ranked, (m) => judged.get(m.programId)?.band ?? null, limit) : ranked;
  if (!picked.length) return [];
  const { data: awards } = await admin().from("funding_opportunities").select("program_id, intl_eligible").in("program_id", picked.map((m) => m.programId));
  const count = new Map<string, number>();
  for (const x of awards ?? []) if (x.intl_eligible !== false) count.set(x.program_id as string, (count.get(x.program_id as string) ?? 0) + 1);
  return picked.map((m) => {
    const c = judged.get(m.programId);
    return { ...m, awards: count.get(m.programId) ?? 0, chance: c ? { band: c.band, line: c.line } : null };
  });
}

export async function instantMatches(userId: string, limit = 6): Promise<InstantMatch[]> {
  const profile = await getProfile(userId);
  const regions = searchableRegions(profile.preferences.regions ?? [], usStudyBlocked(profile.identity.citizenship, profile.identity.other_citizenship));
  // no field named: their degree's subject (lib/profile searchFields)
  const fields = searchFields(profile);
  return matchesFor({ level: profile.goals.study_level, fields: fields.length ? fields : null, regions, ...matchCriteria(profile) }, limit, profile);
}

// the instant matches go on the applicant's shortlist for real: the agents judge fit for this applicant from the
// facts already on file (no web search, a fraction of a cent each). they run a few minutes after setup so a CV
// uploaded on the matches screen is read first. same idempotency key as the agents' own research, so a programme
// the search also finds today isn't checked twice.
export async function queueInstantMatches(userId: string): Promise<number> {
  const matches = await instantMatches(userId).catch(() => []);
  const at = new Date(Date.now() + 3 * 60_000);
  for (const m of matches) {
    await enqueue({
      userId,
      agent: "recon",
      task: "research_program",
      payload: {
        school: m.school,
        program: m.program,
        degree: m.degree,
        url: m.url ?? "",
        why: "matched from programmes the agents have already checked, on the applicant's level, field and regions",
        funding_angle: m.funding ?? "",
        country: m.country ?? undefined,
        region: m.region ?? undefined,
        ranking_note: m.rankingNote ?? "",
        library_id: m.programId,
      },
      idempotencyKey: `research:${userId}:${slugify(m.school)}:${slugify(m.program)}:${today()}`,
      runAt: at,
    });
  }
  return matches.length;
}
