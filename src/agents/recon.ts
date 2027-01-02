import "server-only";
import { detailsBrief, type PortalDetails } from "@/lib/portal-fields";
import { normalizeUrl } from "@/lib/portal-url";
import * as z from "zod/v4";
import type { Handler } from "./index";
import { admin } from "@/lib/supabase/admin";
import { runStructured } from "@/lib/llm";
import { research } from "@/lib/research";
import { getProfile } from "@/lib/profile-store";
import { profileBrief, REGIONS, levelOf, type Profile } from "@/lib/profile";
import { asStored, forEveryone, ownWords, schoolOnly } from "@/lib/school-notes";
import { searchableRegions, usStudyBlocked } from "@/lib/us-visa-suspension";
import { levelGuide, programChecklist, levelName } from "@/lib/levels";
import { withSystemDeadlines } from "@/lib/system-deadlines";
import { logEvent } from "@/lib/events";
import { enqueue } from "@/lib/queue";
import { userPlan } from "@/lib/budget";
import { asPrepaid, creditPolicy, tierFor } from "@/lib/credit";
import { balance, holdCheck, releaseCheck, settleCheck } from "@/lib/wallet";
import { searchSize } from "@/lib/credit-prices";
import { BudgetExceeded } from "@/lib/budget";
import { NO_CREDITS_REASON } from "@/lib/credit-rules";
import { daySlot, researchAt } from "@/lib/drop";
import { applicantOf, dateOf, pickDeadline, type Applicant } from "@/lib/deadline";
import { CHANCE_COLUMNS, chanceOf, countBands, factsOf, mix, shortOf } from "@/lib/chance";
import { fitOf, screen, TIERS, tierOf } from "@/lib/fit";
import { ruleIn } from "@/lib/page-facts";
import { look, TRUSTED } from "@/lib/page-read";
import { blanks, noteOf, stillUnknown } from "@/lib/still-unknown";
import { canTransition, type AppStatus } from "@/lib/app-state";
import { findInstitution, isDefunct, linkSchool, registryBrief } from "@/lib/institutions";
import { namesFor } from "@/lib/programme-name";
import { feeNumber } from "@/lib/tuition";
import { notify } from "@/lib/notify";

const today = () => new Date().toISOString().slice(0, 10);
export const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

const MAX_PROGRAMS = 20; // across all selected regions per run (web research is the main api cost)
const CACHE_DAYS = 30; // reuse another run's (or user's) program research this fresh

const regionList = (regions: string[] | null) => (regions?.length ? regions : ["us"]).filter((r) => REGIONS[r]);

// ---------------------------------------------------------------------------
// discover: a planner that fans out one discovery job per selected region,
// each starting from that region's top-ranked universities and working down
// ---------------------------------------------------------------------------
const DISCOVER_SYSTEM = `you are the recon agent on a platform that helps applicants in ANY field apply to bachelor's, master's and PhD programs anywhere in the world. the applicant's level and how admissions and funding work at that level are given in each request.
you find programs worth applying to, and you are honest about admissions odds and funding.

strategy: admissions first. the goal is as many good admits as possible, then the platform's closer agent works each admit for money (merit reconsideration, assistantships offered after admission, departmental awards, competing offers, outside scholarships). most schools never publish full-funding odds, so funding is information you report, NOT a reason to skip a program. never leave out a strong program because funding isn't advertised.

build a list this applicant could really win places from, judged on their own grades, English, tests and money:
- likely (about a third): their grades meet or beat what the programme asks for, they have or can soon have the English and tests it wants, and it's within their budget or there is money they could get. solid universities that take most people who meet the rules. for someone who needs full funding: no tuition, or funding most admitted students get.
- possible (about a third): they meet the rules, but places or money are competitive.
- ambitious (about a third, never more): schools that take few people whatever their grades. top schools often have programmes people miss: specialised degrees, programmes without a required admissions test or with waivers, joint and interdisciplinary ones.
a famous name is not a reason to call a programme likely. when you can't tell how hard it is to get in, call it possible.
don't default to an MBA (or any single degree) unless the applicant's degree types include it.

search the web and use official university pages, not rankings blogs or agents' sites.`;

export const Candidates = z.object({
  candidates: z.array(
    z.object({
      school: z.string(),
      country: z.string(),
      program: z.string(),
      degree: z.string(),
      url: z.string(),
      chance: z.enum(["likely", "possible", "ambitious"]), // for this applicant
      ranking_note: z.string(), // e.g. "QS world #12" or "top 5 in Germany"
      why: z.string(),
      funding_angle: z.string(),
    }),
  ),
  strategy_notes: z.array(z.string()),
});

// ---------------------------------------------------------------------------
// research one program
// ---------------------------------------------------------------------------
const PROGRAM_SYSTEM = `you are the recon agent researching ONE program (bachelor's, master's or PhD; any country, any field) for one applicant.
use the program's official pages first (admissions, requirements, tuition, deadlines, scholarships/assistantships, international students). fetch them. cite what you use.
money: give amounts in USD (convert approximately) and mention the original currency in the notes.
report facts exactly as the school states them, with dates in YYYY-MM-DD. for each deadline round, give the term it admits for (intake): some programmes start only in one term (a summer or january start), and the application must be for that term, whatever the applicant would prefer. note any instruction about which term or application cycle to choose in the portal in portal_notes. when a fact isn't stated anywhere you found, say "not found", never guess.
the lowest grades they ask for matter as much as the tests: give the degree class, GPA or percentage in the page's own words.
the notes on tests, english, fees, waivers, funding, rounds and the portal are kept for everybody who looks at this programme: there, say only what the school says. nothing about this applicant, and never their name, country, degree, school, employer or budget. how they stand against a rule goes in the fit, the angle and the red flags.
then judge fit for this applicant honestly: tier (reach/target/safety) and a 0-10 fit score are about ADMISSION odds, not funding. red flags are things that block admission.
also report funding levers that open up after admission: whether admits get considered for merit aid automatically, whether assistantships are posted after admission, whether aid can be appealed or reconsidered, and who to contact.`;

export const ProgramFacts = z.object({
  school_name: z.string(),
  school_city: z.string(),
  school_state: z.string(), // state/province, "" if none
  country: z.string(),
  region: z.enum(["us", "canada", "uk", "europe", "asia", "australia_nz", "middle_east", "africa", "latin_america"]),
  ranking_note: z.string(),
  post_study_work: z.string(), // e.g. "STEM OPT up to 36 months", "UK Graduate Route 2 years"
  program_name: z.string(),
  degree: z.string(),
  program_url: z.string(),
  stem_designated: z.enum(["yes", "no", "unknown"]),
  test_policy: z.enum(["required", "optional", "waivable", "not_required", "unknown"]),
  test_notes: z.string(),
  english_moi_waiver: z.enum(["accepted", "not_accepted", "case_by_case", "unknown"]),
  english_notes: z.string(),
  toefl_min: z.string(),
  ielts_min: z.string(),
  // the lowest degree class, GPA or percentage it asks for, in the page's words ("Second class upper", "GPA 3.0/4.0"). "" when not stated
  grade_required: z.string(),
  app_fee_usd: z.string(),
  fee_waiver_notes: z.string(),
  tuition_usd_total: z.string(),
  // what that figure is: a year's fee, or the whole programme's (lib/tuition shows it as what it is)
  tuition_basis: z.enum(["a_year", "whole_programme", "unknown"]),
  duration_months: z.string(),
  deadlines: z.array(
    // intake: the term the round admits for, as the school says it ("Summer 2027", "Fall 2027"); "" when not stated
    z.object({ round: z.string(), date: z.string(), intake: z.string(), funding_priority: z.enum(["yes", "no", "unknown"]), notes: z.string() }),
  ),
  funding: z.array(
    z.object({
      name: z.string(),
      kind: z.enum(["merit_scholarship", "assistantship", "fellowship", "fee_waiver", "external", "other"]),
      amount_note: z.string(),
      intl_eligible: z.enum(["yes", "no", "unknown"]),
      deadline: z.string(),
      url: z.string(),
      notes: z.string(),
    }),
  ),
  full_funding_realistic: z.enum(["likely", "possible", "rare", "unknown"]),
  funding_summary: z.string(),
  portal_notes: z.string(),
  // reach: it admits few people like this applicant. target: they meet what it asks. safety: they're well above it
  tier: z.enum(TIERS),
  fit_score: z.string(), // 1 to 10, "" when the notes give no number (lib/fit)
  fit_reasoning: z.string(),
  angle: z.string(), // the applicant's strongest angle for this program, one line
  red_flags: z.array(z.string()),
});
export type ProgramFacts = z.infer<typeof ProgramFacts>;

const num = (s: string) => {
  const m = s.replace(/[,$\s]/g, "").match(/\d+(\.\d+)?/);
  return m ? Math.round(parseFloat(m[0])) : null;
};
// an IELTS score keeps its half: 6.5 was being saved as 7
const band = (s: string) => {
  const n = Number(/\d(?:[.,]\d)?/.exec(s ?? "")?.[0]?.replace(",", "."));
  return n >= 4 && n <= 9 ? n : null;
};
const iso = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s.trim()) ? s.trim() : null);

// a school that was merged into another keeps its old name as an alias of the kept one ("UNSW Sydney" is the
// University of New South Wales), so research under the old name lands on the kept school instead of reviving it
async function mergedInto(slug: string): Promise<{ id: string; slug: string; name: string } | null> {
  const db = admin();
  const { data: alias } = await db.from("school_knowledge").select("school_id").eq("kind", "alias").eq("key", slug).limit(1).maybeSingle();
  if (!alias?.school_id) return null;
  const { data: kept } = await db.from("schools").select("id, slug, name").eq("id", alias.school_id).maybeSingle();
  return (kept as { id: string; slug: string; name: string } | null) ?? null;
}

// who: the applicant it was researched for. nothing about them is kept on the programme (lib/school-notes)
export async function upsertProgram(found: ProgramFacts, sources: string[], who?: Profile) {
  const f = forEveryone(found, who ? ownWords(who, [found.school_name, found.program_name, found.school_city, found.school_state, found.country]) : []);
  const db = admin();
  const merged = await mergedInto(slugify(f.school_name)).catch(() => null);
  const slug = merged?.slug ?? slugify(f.school_name);
  const { data: school, error: serr } = await db
    .from("schools")
    .upsert(
      {
        slug,
        name: merged?.name ?? f.school_name,
        city: f.school_city || null,
        state: f.school_state || null,
        country: f.country || null,
        region: f.region,
        ranking_note: f.ranking_note || null,
        verified_at: new Date().toISOString(),
      },
      { onConflict: "slug" },
    )
    .select("id")
    .single();
  if (serr) throw new Error(`school upsert: ${serr.message}`);

  // "not found" this time isn't a change of rule: what an earlier look found on the school's pages stays
  const { data: known } = await db.from("programs").select("test_policy, ielts_min, toefl_min, funding_signals").eq("school_id", school.id).eq("name", f.program_name).eq("degree", f.degree).maybeSingle();
  const was = (known?.funding_signals ?? {}) as { english_moi_waiver?: string; grade?: unknown };
  const grade = ruleIn(f.grade_required ?? "") ?? was.grade ?? null;
  const { data: program, error: perr } = await db
    .from("programs")
    .upsert(
      {
        school_id: school.id,
        name: f.program_name,
        degree: f.degree,
        url: f.program_url || null,
        stem_designated: f.stem_designated === "unknown" ? null : f.stem_designated === "yes",
        test_policy: f.test_policy === "unknown" && known?.test_policy ? known.test_policy : f.test_policy,
        toefl_min: num(f.toefl_min) ?? known?.toefl_min ?? null,
        ielts_min: band(f.ielts_min) ?? known?.ielts_min ?? null,
        tuition_usd: feeNumber(f.tuition_usd_total),
        duration_months: num(f.duration_months),
        app_fee_usd: num(f.app_fee_usd),
        fee_waiver: f.fee_waiver_notes || null,
        deadlines: f.deadlines,
        funding_signals: {
          tuition_basis: f.tuition_basis,
          full_funding_realistic: f.full_funding_realistic,
          summary: f.funding_summary,
          english_moi_waiver: f.english_moi_waiver === "unknown" && was.english_moi_waiver ? was.english_moi_waiver : f.english_moi_waiver,
          english_notes: f.english_notes,
          ...(grade ? { grade } : {}),
          test_notes: f.test_notes,
          post_study_work: f.post_study_work,
          ranking_note: f.ranking_note,
        },
        source_urls: sources.slice(0, 20),
        verified_at: new Date().toISOString(),
      },
      { onConflict: "school_id,name,degree" },
    )
    .select("id, school_id")
    .single();
  if (perr) throw new Error(`program upsert: ${perr.message}`);

  // funding: replace this program's entries with the fresh set, except awards an applicant already has on their
  // list or has started applying for (deleting those would drop their scholarship applications)
  const { data: old } = await db.from("funding_opportunities").select("id, name").eq("program_id", program.id);
  const { data: used } = old?.length ? await db.from("user_funding").select("opportunity_id").in("opportunity_id", old.map((o) => o.id)) : { data: [] };
  const inUse = new Set((used ?? []).map((u) => u.opportunity_id as string));
  const stale = (old ?? []).filter((o) => !inUse.has(o.id as string)).map((o) => o.id as string);
  if (stale.length) await db.from("funding_opportunities").delete().in("id", stale);
  const kept = new Set((old ?? []).filter((o) => inUse.has(o.id as string)).map((o) => String(o.name).toLowerCase()));
  const fresh = f.funding.filter((x) => !kept.has(x.name.toLowerCase()));
  if (fresh.length) {
    const { error: ferr } = await db.from("funding_opportunities").insert(
      fresh.map((x) => ({
        school_id: school.id,
        program_id: program.id,
        name: x.name,
        kind: x.kind,
        amount_note: x.amount_note || null,
        deadline: iso(x.deadline),
        eligibility: x.notes || null,
        intl_eligible: x.intl_eligible === "unknown" ? null : x.intl_eligible === "yes",
        url: x.url || null,
        verified_at: new Date().toISOString(),
      })),
    );
    if (ferr) throw new Error(`funding insert: ${ferr.message}`);
  }

  // playbook: append a version when recon learns something
  // (what's known about how to apply here, from the school's own pages, carries over to the new version)
  const { data: last } = await db.from("playbooks").select("version, content").eq("school_id", school.id).order("version", { ascending: false }).limit(1).maybeSingle();
  const application = (last?.content as Record<string, unknown> | null)?.application;
  await db.from("playbooks").insert({
    school_id: school.id,
    version: (last?.version ?? 0) + 1,
    author: "agent:recon",
    change_note: `researched ${f.program_name}`,
    content: { portal_notes: f.portal_notes, fee_waiver: f.fee_waiver_notes, funding: f.funding_summary, sources: sources.slice(0, 10), ...(application ? { application } : {}) },
  });
  return { schoolId: school.id as string, programId: program.id as string };
}

async function placeApplication(userId: string, programId: string, f: ProgramFacts, verdict: AppStatus, reasons: string[], who: Applicant = {}) {
  const db = admin();
  const due = pickDeadline(f.deadlines, today(), who, f);
  const fields = {
    tier: tierOf(f.tier),
    fit_score: fitOf(f.fit_score),
    fit_reasoning: [f.fit_reasoning, ...reasons.map((r) => `⚑ ${r}`), ...f.red_flags.map((r) => `⚑ ${r}`)].join("\n"),
    angle: f.angle,
    target_deadline: dateOf(due),
    portal_url: normalizeUrl(f.program_url), // the program page; the runner looks for the real portal before using it
  };
  const { data: existing } = await db.from("applications").select("id, status").eq("user_id", userId).eq("program_id", programId).maybeSingle();
  if (!existing) {
    const { data, error } = await db.from("applications").insert({ user_id: userId, program_id: programId, status: verdict, ...fields }).select("id").single();
    if (error) throw new Error(`application insert: ${error.message}`);
    return data.id as string;
  }
  // refresh research fields; only move status along legal transitions, and never touch work already past shortlisting
  const status = existing.status as AppStatus;
  const move = (status === "researching" || status === "shortlisted") && status !== verdict && canTransition(status, verdict);
  const { error } = await db.from("applications").update({ ...fields, ...(move ? { status: verdict } : {}) }).eq("id", existing.id);
  if (error) throw new Error(`application update: ${error.message}`);
  return existing.id as string;
}

// which regions one run covers, and how many programmes each: at least 3 a region so every search earns its keep,
// and runs take turns through the applicant's regions, so a small run still reaches all of them over time. pure.
export function regionPlan(wanted: string[], total: number, runsSoFar: number): { regions: string[]; perRegion: number } {
  if (!wanted.length || total <= 0) return { regions: [], perRegion: 0 };
  const n = Math.max(1, Math.min(wanted.length, Math.floor(total / 3)));
  const start = (runsSoFar * n) % wanted.length;
  const regions = Array.from({ length: n }, (_, i) => wanted[(start + i) % wanted.length]);
  return { regions, perRegion: Math.max(1, Math.floor(total / n)) };
}

export const recon: Record<string, Handler> = {
  // planner: one discovery job per selected region, plus the scholarship hunt
  "recon.discover": async (job) => {
    const profile = await getProfile(job.user_id);
    const only = (job.payload as { regions?: string[] }).regions;
    const { plan } = await userPlan(job.user_id);
    // no new US searches for nationals under the 2026 US student visa suspension, unless they hold another passport
    const usBlocked = usStudyBlocked(profile.identity.citizenship, profile.identity.other_citizenship);
    const wanted = searchableRegions(only?.length ? only.filter((r) => REGIONS[r]) : regionList(profile.preferences.regions), usBlocked).slice(0, plan.maxRegions);
    if (!wanted.length) {
      await logEvent({ userId: job.user_id, actor: "agent:recon", action: "recon.us_blocked", context: { citizenship: profile.identity.citizenship } });
      return { regions: 0, skipped: "us student visas suspended for their nationality" };
    }
    // how much one run researches: the plan's size for paying and staff accounts, the operator's smaller number
    // (Credit tab) for everyone else. the total is a real ceiling: nine regions used to mean 45 programmes a run
    const [{ tier }, policy] = await Promise.all([tierFor(job.user_id), creditPolicy()]);
    // and half that for someone who said they're just exploring
    const sized = Math.min(MAX_PROGRAMS, tier === "paid" || tier === "staff" ? plan.programsPerRun : policy.freeProgramsPerRun);
    const want = profile.goals.applying === "exploring" && tier !== "paid" && tier !== "staff" ? Math.max(3, Math.ceil(sized / 2)) : sized;
    // each programme it checks costs a credit (lib/credit-prices): a run checks no more than the wallet pays for
    // a welcome search (lib/kickoff) tops a thin library shortlist up to a handful, no more
    const max = Number((job.payload as { max?: number }).max) || Infinity;
    const total = searchSize(Math.min(want, max), await balance(job.user_id));
    if (!total) {
      await logEvent({ userId: job.user_id, actor: "agent:recon", action: "recon.no_credits", context: { wanted: want } });
      return { regions: 0, skipped: "no credits" };
    }
    const { count: runs } = await admin().from("jobs").select("id", { count: "exact", head: true }).eq("user_id", job.user_id).eq("agent", "recon").eq("task", "discover").eq("status", "done");
    const { regions, perRegion } = regionPlan(wanted, total, runs ?? 0);
    // a first shortlist (nothing found for this applicant yet) stays at the front of the queue all the way down
    const { count: known } = await admin().from("applications").select("id", { count: "exact", head: true }).eq("user_id", job.user_id);
    const first = !known;
    // unpaid accounts get their research a few programmes a morning (lib/drop); paying ones get it all now
    const spread = tier !== "paid" && tier !== "staff";
    for (const [slot, region] of regions.entries()) {
      await enqueue({
        userId: job.user_id,
        agent: "recon",
        task: "discover_region",
        payload: { region, count: perRegion, first, spread, slot, regions: regions.length },
        idempotencyKey: `discover:${job.user_id}:${region}:${job.id}`,
        parentJobId: job.id,
        ...(first ? { runAt: new Date("2000-01-01T00:00:10Z") } : {}),
      });
    }
    // the scholarship hunt: on a spread run it's the next morning's news (and has the CV to work from by then)
    const { data: tzRow } = spread ? await admin().from("profiles").select("timezone").eq("id", job.user_id).maybeSingle() : { data: null };
    const hunt = spread ? researchAt(1, tzRow?.timezone, 0) : null;
    await enqueue({
      userId: job.user_id,
      agent: "recon",
      task: "scholarships",
      idempotencyKey: `scholarships:${job.user_id}:${today()}`,
      parentJobId: job.id,
      ...(hunt ? { runAt: hunt } : {}),
    });
    await logEvent({ userId: job.user_id, actor: "agent:recon", action: "recon.planned", context: { regions, perRegion, spread } });
    return { regions };
  },

  "recon.discover_region": async (job) => {
    const { region, count } = job.payload as { region: string; count: number };
    const profile = await getProfile(job.user_id);
    const db = admin();
    const { data: row } = await db.from("profiles").select("target_term").eq("id", job.user_id).single();
    const { data: existing } = await db.from("applications").select(`status, programs(${CHANCE_COLUMNS}, schools(name, country, region))`).eq("user_id", job.user_id);
    // what their list has already, so the search makes up what it's short of (lib/chance)
    const bands = countBands(
      ((existing ?? []) as unknown as { status: string; programs: Parameters<typeof factsOf>[0] | null }[])
        .filter((a) => a.programs && a.status !== "dropped" && a.programs.degree !== "Scholarship")
        .map((a) => chanceOf(profile, factsOf(a.programs!), today()).band),
    );
    const already = (existing ?? [])
      .map((a) => {
        const p = a.programs as unknown as { name: string; schools: { name: string } } | null;
        return p ? `${p.schools.name}: ${p.name}` : "";
      })
      .filter(Boolean);

    const found = await research({
      userId: job.user_id,
      agent: "recon",
      jobId: job.id,
      system: DISCOVER_SYSTEM,
      prompt: `region: ${REGIONS[region]}
${levelGuide(levelOf(profile))}

applicant:
${profileBrief(profile, row?.target_term)}

today is ${today()}. target intake: ${row?.target_term ?? "fall-2027"}.
${already.length ? `already on their list (don't repeat):\n${already.join("\n")}\n` : ""}
find ${count} ${levelName(levelOf(profile))} programs in ${REGIONS[region]} that match their fields and degree types and respect their ADMISSION constraints (admissions tests, english route, deadlines). report funding signals, but don't filter on them.
${shortOf(bands)} say for each whether it's likely, possible or ambitious for this applicant, and why in one line. give each its official url, and its ranking if the page states one.
finish with honest strategy notes for this region: which of their constraints cost them the most admits here, what would open more, and where post-admission funding pushes tend to work (e.g. schools known to reconsider merit aid or post assistantships after admission).`,
      maxSearches: 4,
      maxFetches: 2,
    });

    const { output, runId } = await runStructured({
      userId: job.user_id,
      agent: "recon",
      jobId: job.id,
      tier: "cheap",
      promptVersion: "discover-parse-v3",
      system: "turn research notes into structured data. only include programs the notes actually name. keep urls exactly as written; empty string when none. chance: what the notes say about this applicant's chances there; \"possible\" when they don't say.",
      prompt: `research notes:\n${found.text}\n\nsources seen:\n${found.sources.join("\n")}`,
      schema: Candidates,
      maxTokens: 8000,
    });

    // likely, possible and ambitious by turns, so the first few to arrive are already a mix
    const picks = mix(output.candidates, (c) => c.chance, count);
    const pl = job.payload as { first?: boolean; spread?: boolean; slot?: number; regions?: number };
    const firstRun = !!pl.first;
    const { data: tzRow } = pl.spread ? await db.from("profiles").select("timezone").eq("id", job.user_id).maybeSingle() : { data: null };
    let later = 0;
    for (const [i, c] of picks.entries()) {
      // spread runs: three programmes a morning, regions mixed (lib/drop). otherwise all now, and on a first
      // shortlist the best three of each region go first, so there's something to look at within minutes
      const morning = pl.spread ? daySlot(i, pl.slot ?? 0, pl.regions ?? 1) : 0;
      const at = morning > 0 ? researchAt(morning, tzRow?.timezone, i) : null;
      if (at) later++;
      await enqueue({
        userId: job.user_id,
        agent: "recon",
        task: "research_program",
        payload: { ...c, region },
        idempotencyKey: `research:${job.user_id}:${slugify(c.school)}:${slugify(c.program)}:${today()}`,
        parentJobId: job.id,
        ...(at ? { runAt: at } : firstRun && (pl.spread || i < 3) ? { runAt: new Date("2000-01-01T00:00:20Z") } : {}),
      });
    }

    await logEvent({
      userId: job.user_id,
      actor: "agent:recon",
      action: "recon.discovered",
      agentRunId: runId,
      reasoning: output.strategy_notes.join("\n"),
      context: { region, candidates: picks.length, later, strategy_notes: output.strategy_notes, searches: found.searches },
    });
    return { region, candidates: picks.length };
  },

  "recon.research_program": async (job) => {
    const p = job.payload as ProgramPayload;
    // checking a programme costs a credit, once per job (a retry isn't charged again); programmes from the checked
    // library (the free shortlist's fit checks) cost nothing (lib/credit-prices). it's set aside while the check runs
    const paid = !p.library_id ? await holdCheck(job.user_id, job.id) : null;
    if (paid === "none") throw new BudgetExceeded(NO_CREDITS_REASON, "research");
    // a check that took its credit runs even when that was the last one (lib/credit asPrepaid)
    const done = await (paid ? asPrepaid(() => researchProgram(job, p)) : researchProgram(job, p));
    // a clear answer spends it. no programme found, or a rule that's still unknown after a second look, gives it back
    if (paid) await (done.verdict === "skipped" || done.unknown?.length ? releaseCheck(job.user_id, job.id, done.applicationId) : settleCheck(job.user_id, job.id));
    if (p.asked) await tellAsked(job.user_id, job.id, done);
    return done;
  },
};

type ProgramPayload = {
  school: string; program: string; degree: string; url: string; why: string; funding_angle: string;
  country?: string; region?: string; ranking_note?: string; library_id?: string;
  fresh?: boolean; // a re-check: read the official pages again instead of reusing facts stored in the last 30 days
  asked?: boolean; // they added it themselves and are waiting to hear, whichever way it went
};

type Checked = { verdict: string; unknown?: string[]; reason?: string; tier?: string; applicationId?: string; school?: string; reasons?: string[] };
async function tellAsked(userId: string, jobId: string, r: Checked) {
  const on = !!r.applicationId && r.verdict !== "dropped";
  await notify({
    userId,
    key: `asked-programme:${jobId}`,
    kind: "shortlist",
    title: on ? `${r.school} is on your shortlist` : r.school ? `${r.school} doesn't work for you this time` : "We couldn't find that programme",
    body: on ? (r.verdict === "researching" ? "One thing to check before you start. Have a look." : "Your agents checked it on the school's own site.") : r.school ? (r.reasons?.[0] ?? "") : "Try the link to the programme's own page. Your agents read it from there.",
    href: on ? `/applications/${r.applicationId}` : "/shortlist",
  });
}

// one programme checked against the applicant's record (recon.research_program, after its credit)
async function researchProgram(job: Parameters<Handler>[0], p: ProgramPayload): Promise<Checked> {
  {
    const profile = await getProfile(job.user_id);
    const db = admin();
    const { data: row } = await db.from("profiles").select("target_term").eq("id", job.user_id).single();
    const ug = profile.education.find((e) => /bach|b\.|bsc|ba|btech|b\.tech|hnd|licen/i.test(e.degree ?? "")) ?? profile.education[0];
    const undergrad = ug ? `${ug.institution}${ug.country ? ` (${ug.country})` : ""}` : "their undergraduate university";

    // the official inventory first: confirms the school exists and is open, and hands the agent its official pages
    const inst = await findInstitution({ name: p.school, url: p.url, country: p.country }).catch(() => null);
    if (isDefunct(inst)) {
      await logEvent({
        userId: job.user_id,
        actor: "agent:recon",
        action: "program.skipped",
        reasoning: `${inst!.name} is listed as ${inst!.status} in ${inst!.registry.toUpperCase()}`,
        context: { school: p.school, program: p.program, registry: inst!.registry, registry_id: inst!.registry_id, status: inst!.status },
      });
      return { verdict: "skipped", reason: inst!.status };
    }

    // the world model is shared: if this program was researched recently (by any run, any user),
    // reuse the facts and only judge fit for this applicant. no web calls.
    const cached = p.fresh ? null : await cachedProgramNotes(p.school, p.program, p.library_id);
    const found = cached ?? await research({
      userId: job.user_id,
      agent: "recon",
      jobId: job.id,
      system: PROGRAM_SYSTEM,
      prompt: `program: ${p.program} (${p.degree}) at ${p.school}${p.country ? `, ${p.country}` : ""}
ranking context: ${p.ranking_note || "unknown"}
starting url: ${p.url || "(find it)"}
${inst ? `${registryBrief(inst)}\n` : ""}why it was picked: ${p.why}
funding angle to verify: ${p.funding_angle}
intake: ${row?.target_term ?? "fall-2027"}. today: ${today()}.

applicant:
${profileBrief(profile, row?.target_term)}

${levelGuide(levelOf(profile))}

find and report: degree type and length; ${programChecklist(levelOf(profile))}; admissions tests (GRE/GMAT/other) required, optional or waivable, and waiver rules; the lowest degree class, GPA or percentage it asks for, as written; english requirements and whether a medium-of-instruction letter from ${undergrad} is accepted; application fee and fee waiver options; tuition; post-study work rights for internationals in that country; every application round with its date and whether it's the priority/scholarship round; every scholarship, assistantship or fellowship open to international students (and to ${profile.identity.citizenship ?? "their"} citizens specifically) in this program, with amounts; how to apply (portal). then judge this applicant's fit: one number from 1 to 10 (10: they meet everything it asks with room to spare; 5: something important is missing; 1: they can't be admitted), and in one line what they meet and what's missing. say "reach", "target" or "safety" only when the page shows how selective it is (its admission rate, or the grades and scores of the people it takes): otherwise say you don't know.\n${p.url ? "read the starting url first, then the fees, funding and how-to-apply pages it links to. search only for what those pages don't answer." : ""}`,
      // the programme's own page is already known: read it (and the pages it links) and search once for what's missing
      maxSearches: p.url ? 1 : 2,
      maxFetches: 4,
    });

    const { output: facts, runId } = await runStructured({
      userId: job.user_id,
      agent: "recon",
      jobId: job.id,
      tier: "cheap",
      promptVersion: "program-parse-v2",
      system: `turn research notes into structured program data. use only what the notes say. "unknown" or "" when the notes don't say. dates as YYYY-MM-DD; if a date has no year, assume the ${row?.target_term ?? "fall-2027"} cycle. the programme's own fields (every _notes field, funding_summary, the rounds and the funding) hold what the school says and nothing about the applicant. fit judgement comes from the notes' assessment: fit_score is its number from 1 to 10, or "" when it gives none, and tier is "unknown" unless the notes show how selective the programme is. when admission is rolling with no closing date, add one deadline row with round "rolling admission", date "" and the intake.`,
      prompt: `${cached ? "stored program facts (judge fit for THIS applicant from them):" : "research notes:"}\n${found.text}${
        cached ? `\n\napplicant:\n${profileBrief(profile, row?.target_term)}` : ""
      }`,
      schema: ProgramFacts,
      maxTokens: 6000,
    });

    // a closing date set by the application system (UCAS for UK bachelor's courses) when the course pages gave none
    if (levelOf(profile) === "undergraduate")
      facts.deadlines = withSystemDeadlines(facts.deadlines, { school: facts.school_name, program: facts.program_name, country: facts.country, region: facts.region, term: row?.target_term ?? profile.goals.target_term ?? null });
    // one more look for a rule the research didn't bring back, on the school's own pages and without a model (lib/page-read)
    if (TRUSTED && stillUnknown(profile, asSettled(facts)).length) {
      const site = [p.url, facts.program_url, inst?.website ?? "", inst?.domain ? `https://${inst.domain}` : ""].filter((u) => /^https?:/i.test(u));
      const seen = await look({ name: facts.program_name || p.program, degree: facts.degree, url: facts.program_url || p.url || null, sources: found.sources, sites: site.map((u) => new URL(u).hostname), held: null }).catch(() => null);
      const more = seen ? blanks({ ...facts, grade: ruleIn(facts.grade_required) }, seen) : null;
      if (more) {
        if (more.test_policy) facts.test_policy = more.test_policy;
        if (more.english_moi_waiver) facts.english_moi_waiver = more.english_moi_waiver;
        if (more.ielts_min) facts.ielts_min = String(more.ielts_min);
        if (more.toefl_min) facts.toefl_min = String(more.toefl_min);
        if (more.grade && seen?.grade) facts.grade_required = seen.grade.said;
        facts.test_notes = noteOf(facts.test_notes, more.notes.test) ?? "";
        facts.english_notes = noteOf(facts.english_notes, more.notes.english) ?? "";
      }
    }
    // named for what it is, or for what was asked: never saved as "" or "unknown" (lib/programme-name)
    if (!cached) {
      const names = namesFor({ school: facts.school_name, program: facts.program_name }, { school: p.school, program: p.program });
      if (!names) {
        await logEvent({ userId: job.user_id, actor: "agent:recon", action: "program.skipped", reasoning: "the research found no programme to name", context: { school: p.school, program: p.program } });
        return { verdict: "skipped", reason: "no programme named" };
      }
      facts.school_name = names.school;
      facts.program_name = names.program;
    }
    // one school, one record: when the official registry already ties this institution to a school on file, use
    // that school's name ("UNSW Sydney" and "University of New South Wales" were two schools, and one applicant got
    // the same program prepared twice)
    if (!cached && inst?.school_id) {
      const { data: known } = await db.from("schools").select("name").eq("id", inst.school_id).maybeSingle();
      if (known?.name) facts.school_name = known.name as string;
    }
    // facts reused from the shared store are not re-verified: writing them back would stamp them as checked today,
    // and a deadline that changed would never be looked at again
    const { schoolId, programId } = cached ? { schoolId: cached.schoolId, programId: cached.programId } : await upsertProgram(facts, found.sources, profile);
    if (inst) await linkSchool(schoolId, inst).catch(() => {});
    const { verdict, reasons } = screen(profile, facts, today());
    // the deadline that applies to this applicant: their start, and the rounds open to someone with their passport
    const who = applicantOf(profile);
    const appId = await placeApplication(job.user_id, programId, facts, verdict, reasons, { ...who, term: row?.target_term ?? who.term });

    await logEvent({
      userId: job.user_id,
      actor: "agent:recon",
      action: `program.${verdict}`,
      capability: "school.add_drop",
      schoolId,
      programId,
      applicationId: appId,
      agentRunId: runId,
      reasoning: facts.fit_reasoning,
      context: { tier: facts.tier, fit: facts.fit_score, funding: facts.full_funding_realistic, reasons, sources: found.sources.slice(0, 10), cached: !!cached, registry: inst ? `${inst.registry}:${inst.registry_id}` : null },
    });
    // dropped is a clear answer whatever else is unknown
    return { verdict, tier: facts.tier, applicationId: appId, school: facts.school_name, reasons, unknown: verdict === "dropped" ? [] : stillUnknown(profile, asSettled(facts)) };
  }
}

const asSettled = (f: ProgramFacts) => ({ test_policy: f.test_policy, english_moi_waiver: f.english_moi_waiver, ielts_min: f.ielts_min, toefl_min: f.toefl_min, deadlines: f.deadlines, country: f.country, region: f.region, program_name: f.program_name });

// ---------------------------------------------------------------------------
// scholarships: hunt by every eligibility hook in the profile, not just nationality
// ---------------------------------------------------------------------------
const SCHOLAR_SYSTEM = `you are the scholarship hunter on an application platform for bachelor's, master's and PhD applicants from any country, in any field, applying anywhere. only awards for the applicant's study level count.
most applicants only search by nationality and miss most of the money. you search by every eligibility hook the applicant actually has. typical hooks, use the ones the profile supports:
- host-country government awards for the regions they're targeting, checked against their citizenship
- field-of-study and profession awards (their actual field and industry), professional bodies and associations
- employer-, alumni- and network-linked funding (companies, accelerators, programs they've been part of)
- talent, leadership, merit and community-impact awards
- founder/entrepreneurship fellowships if they've built something
- competition winners and prize alumni networks
- research, publication or innovation records
- region and nationality awards (home country, home region, developing-country schemes)
- sport (athletic scholarships, varsity or national-level play), arts, music, drama, design and writing awards
- hobbies and interests pursued seriously (chess, debating, robotics, coding, entrepreneurship clubs, faith or community service)
- academic excellence: top grades or class rank, first-class honours, olympiads and academic competitions, test scores, publications
- skills and languages (stem, data, languages spoken, leadership programmes completed)
- career milestones: promotions, scale of responsibility, a business or product built, notable employers, years of experience
- family and life background the applicant has shared: first in family at university, single-parent household, orphan, carer, low income, rural origin, refugee or displaced, military family
- identity- and circumstance-based awards (gender, career changer, disability, faith, minority group) ONLY when the profile states it
- legit loan-replacement or income-share options, clearly labelled as such

rules:
- only real, currently-running awards for graduate study in the regions they're targeting (or portable to them). check the official page.
- for each one, name the exact profile fact that makes them eligible, and rate the match honestly: strong, possible, or long_shot.
- amounts in USD (approximate, mention original currency), deadlines for the target intake, and whether their citizenship is eligible. "not found" when a page doesn't say.
- skip scams, essay-mill "scholarships", and anything that charges a fee to apply.`;

export const Scholarships = z.object({
  scholarships: z.array(
    z.object({
      name: z.string(),
      sponsor: z.string(),
      url: z.string(),
      amount_note: z.string(),
      deadline: z.string(),
      intl_eligible: z.enum(["yes", "no", "unknown"]),
      hook: z.string(), // the profile fact that qualifies them
      fit: z.enum(["strong", "possible", "long_shot"]),
      requirements: z.string(),
    }),
  ),
});

recon["recon.scholarships"] = async (job) => {
  const profile = await getProfile(job.user_id);
  const db = admin();
  const { data: row } = await db.from("profiles").select("target_term, portal_details").eq("id", job.user_id).single();
  const term = row?.target_term ?? "fall-2027";
  const more = detailsBrief(row?.portal_details as PortalDetails | null, "eligibility");

  // the verified funding catalog first (scripts/funding, lib/funding-match): every award it holds that this student may
  // apply for, best first. the live search below then looks for what the catalog can't know: awards tied to the
  // profile's own hooks. with plenty from the catalog it searches less (founder, 5 dec 2026)
  const { matchCatalog } = await import("@/lib/funding-match");
  const catalog = await matchCatalog(job.user_id, profile).catch(() => []);
  for (const m of catalog) {
    const { error: cerr } = await db.from("user_funding").upsert({ user_id: job.user_id, opportunity_id: m.row.id, fit: m.fit, why: m.why }, { onConflict: "user_id,opportunity_id" });
    if (cerr) throw new Error(`user_funding upsert (catalog): ${cerr.message}`);
  }
  const plenty = catalog.filter((m) => m.fit !== "long_shot").length >= 12;

  const found = await research({
    userId: job.user_id,
    agent: "recon",
    jobId: job.id,
    system: SCHOLAR_SYSTEM,
    prompt: `applicant:
${profileBrief(profile, term)}

awards, ventures and other notes:
${profile.notes.join("\n") || "(none)"}

background, family, languages and activities they chose to share (use these only to find awards they qualify for):
${more || "(none)"}

stories:
${profile.stories.map((s) => `- ${s.title}: ${s.summary}`).join("\n") || "(none)"}

study level: ${levelName(levelOf(profile))}
regions they're targeting: ${searchableRegions(regionList(profile.preferences.regions), usStudyBlocked(profile.identity.citizenship, profile.identity.other_citizenship)).map((r) => REGIONS[r]).join(", ") || "anywhere outside the US"}
citizenship: ${profile.identity.citizenship ?? "unknown"}
today is ${today()}. intake: ${term}.
already found in our checked catalog (don't repeat these): ${catalog.map((m) => m.row.name).slice(0, 25).join("; ") || "(none)"}
first list every eligibility hook you see in this profile. then search for scholarships and fellowships, one search covering several related hooks at a time. aim for ${plenty ? "5-10 options the catalog doesn't have, above all ones tied to this applicant's own hooks" : "15-25 real options, strongest matches first"}.`,
    maxSearches: plenty ? 3 : 7,
    maxFetches: plenty ? 2 : 4,
  });

  const { output, runId } = await runStructured({
    userId: job.user_id,
    agent: "recon",
    jobId: job.id,
    tier: "cheap",
    promptVersion: "scholarships-parse-v1",
    system: `turn research notes into structured scholarship data. only include awards the notes actually name. keep urls exactly; "" when none. deadlines as YYYY-MM-DD when the notes give a full date, otherwise as written.`,
    prompt: `research notes:\n${found.text}`,
    schema: Scholarships,
    maxTokens: 8000,
  });

  let saved = 0;
  for (const x of output.scholarships) {
    const { data: existing } = await db.from("funding_opportunities").select("id").is("school_id", null).eq("name", x.name).maybeSingle();
    const fields = {
      name: x.name,
      sponsor: x.sponsor || null,
      kind: "external",
      amount_note: x.amount_note || null,
      deadline: iso(x.deadline),
      eligibility: schoolOnly(x.requirements, ownWords(profile, [x.name, x.sponsor])),
      intl_eligible: x.intl_eligible === "unknown" ? null : x.intl_eligible === "yes",
      url: x.url || null,
      verified_at: new Date().toISOString(),
    };
    let oppId = existing?.id as string | undefined;
    if (oppId) {
      await db.from("funding_opportunities").update(fields).eq("id", oppId);
    } else {
      const { data: ins, error } = await db.from("funding_opportunities").insert(fields).select("id").single();
      if (error) throw new Error(`funding insert: ${error.message}`);
      oppId = ins.id as string;
    }
    const { error: uerr } = await db
      .from("user_funding")
      .upsert({ user_id: job.user_id, opportunity_id: oppId, fit: x.fit, why: x.hook }, { onConflict: "user_id,opportunity_id" });
    if (uerr) throw new Error(`user_funding upsert: ${uerr.message}`);
    saved++;
  }

  await logEvent({
    userId: job.user_id,
    actor: "agent:recon",
    action: "scholarships.found",
    agentRunId: runId,
    context: { found: saved, catalog: catalog.length, strong: output.scholarships.filter((x) => x.fit === "strong").length + catalog.filter((m) => m.fit === "strong").length, searches: found.searches },
  });
  // "apply for strong matches on their own" switched on: start those applications now
  const { autoStartScholarships } = await import("@/lib/scholarships");
  const started = await autoStartScholarships(job.user_id).catch(() => 0);
  return { found: saved, catalog: catalog.length, started };
};

const PROGRAM_FACTS = "id, school_id, name, degree, url, stem_designated, test_policy, toefl_min, ielts_min, tuition_usd, duration_months, app_fee_usd, fee_waiver, deadlines, funding_signals, source_urls, verified_at";

async function cachedProgramNotes(school: string, program: string, libraryId?: string): Promise<{ text: string; sources: string[]; schoolId: string; programId: string } | null> {
  const db = admin();
  const since = new Date(Date.now() - CACHE_DAYS * 86_400_000).toISOString();
  let sch: { id: string } & Record<string, unknown> | null = null;
  let prog: ({ id: string; source_urls: string[] | null } & Record<string, unknown>) | null = null;
  // an instant match names the library row it came from
  if (libraryId) {
    const { data: p } = await db.from("programs").select(PROGRAM_FACTS).eq("id", libraryId).gte("verified_at", since).maybeSingle();
    if (p) {
      const { data: s } = await db.from("schools").select("id, name, city, state, country, region, ranking_note").eq("id", p.school_id).maybeSingle();
      if (s) [sch, prog] = [s, p];
    }
  }
  if (!sch || !prog) {
    const { data: s } = await db.from("schools").select("id, name, city, state, country, region, ranking_note").eq("slug", (await mergedInto(slugify(school)).catch(() => null))?.slug ?? slugify(school)).maybeSingle();
    if (!s) return null;
    const { data: progs } = await db.from("programs").select(PROGRAM_FACTS).eq("school_id", s.id).gte("verified_at", since);
    const want = slugify(program);
    const p = (progs ?? []).find((x) => slugify(x.name) === want || slugify(x.name).includes(want) || want.includes(slugify(x.name)));
    if (!p) return null;
    [sch, prog] = [s, p];
  }
  const { data: funding } = await db.from("funding_opportunities").select("name, kind, amount_note, intl_eligible, deadline, url, eligibility").eq("program_id", prog.id);
  const text = JSON.stringify({ school: sch, program: asStored(prog), funding: (funding ?? []).map((x) => ({ ...x, eligibility: schoolOnly(x.eligibility as string | null) })) });
  return { text, sources: (prog.source_urls as string[]) ?? [], schoolId: sch.id as string, programId: prog.id as string };
}
