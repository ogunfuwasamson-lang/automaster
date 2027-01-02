// deterministic shortlist rules. the model judges fit; these rules make sure
// nothing it says can put a disqualified program on the shortlist.
// strategy: admissions first. a program is held back only for things that block ADMISSION
// (required tests they won't take, english proof they can't meet, closed deadlines).
import { TESTS_FOR, levelOf, type Profile } from "@/lib/profile";
import { applicantOf, pickDeadline } from "@/lib/deadline";

export interface DeadlineRow {
  round: string;
  date: string; // YYYY-MM-DD or ""
  funding_priority: "yes" | "no" | "unknown";
  notes: string;
  intake?: string; // the term the round admits for, when research gave it
}

export interface ProgramFactsLite {
  test_policy: "required" | "optional" | "waivable" | "not_required" | "unknown";
  english_moi_waiver: "accepted" | "not_accepted" | "case_by_case" | "unknown";
  full_funding_realistic: "likely" | "possible" | "rare" | "unknown";
  deadlines: DeadlineRow[];
  // where and what, when the caller knows them: bachelor's entry in some countries has no admissions test at all
  country?: string;
  region?: string;
  program_name?: string;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function upcomingDeadlines(deadlines: DeadlineRow[], today: string): DeadlineRow[] {
  return deadlines.filter((d) => ISO.test(d.date) && d.date >= today).sort((a, b) => a.date.localeCompare(b.date));
}

export function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(date + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86_400_000);
}

export type Verdict = "shortlisted" | "researching" | "dropped";

// bachelor's entry in the UK, Ireland, Australia and New Zealand goes on school results and English: there's no
// general admissions test (SAT/ACT) to confirm. medicine, dentistry, veterinary and law are the exceptions (UCAT,
// HPAT, GAMSAT, LNAT), so an unknown policy still holds those back
const NO_TEST_COUNTRY = /\b(united kingdom|uk|england|scotland|wales|northern ireland|great britain|ireland|australia|new zealand)\b/i;
const TESTED_COURSE = /\b(medicine|mbbs|mbchb|bmbs|dentistry|dental surgery|veterinary|law|llb)\b/i;
export function noTestEntry(level: string, f: Pick<ProgramFactsLite, "country" | "region" | "program_name">): boolean {
  if (level !== "undergraduate") return false;
  const where = f.region === "uk" || f.region === "australia_nz" || NO_TEST_COUNTRY.test(f.country ?? "");
  return where && !TESTED_COURSE.test(f.program_name ?? "");
}

// the reasons below, as they're kept with an application. they're true on the day they're written: the page works them out
// again from today's facts (lib/chance), so an old one isn't shown
export const SCREEN_REASON = /^(requires an admissions test|test policy not confirmed|doesn't accept your medium-of-instruction|english waiver policy not confirmed|the deadline for your start passed|all deadlines for this cycle|dates for your start aren't out|deadlines not confirmed)/i;

export function screen(p: Profile, f: ProgramFactsLite, today: string): { verdict: Verdict; reasons: string[] } {
  const reasons: string[] = [];
  let verdict: Verdict = "shortlisted";
  const demote = (r: string) => {
    reasons.push(r);
    if (verdict === "shortlisted") verdict = "researching";
  };
  const drop = (r: string) => {
    reasons.push(r);
    verdict = "dropped";
  };

  if (f.test_policy === "required" && p.goals.gmat_gre_plan === "avoid") drop(`requires an admissions test (${TESTS_FOR[levelOf(p)]}) and you want programmes without one`);
  if (f.test_policy === "unknown" && !noTestEntry(levelOf(p), f)) demote("test policy not confirmed");

  const hasEnglishTest = p.tests.some((t) => ["TOEFL", "IELTS", "Duolingo"].includes(t.name) && t.status !== "not_planned");
  if (p.english.route === "waiver" && !hasEnglishTest) {
    if (f.english_moi_waiver === "not_accepted") demote("doesn't accept your medium-of-instruction waiver; you'd need TOEFL/IELTS/Duolingo");
    if (f.english_moi_waiver === "unknown") demote("english waiver policy not confirmed");
  }

  const known = f.deadlines.filter((d) => ISO.test(d.date));
  // the rounds that are theirs (lib/deadline): one that's only for home students, or for another start, doesn't keep it open
  const due = pickDeadline(f.deadlines, today, applicantOf(p), f);
  if (due.state === "closed") drop(due.later ? `the deadline for your start passed on ${due.date}; the next start (${due.later.start ?? due.later.round}) closes ${due.later.date}` : "all deadlines for this cycle have passed");
  else if (due.state === "not_out") reasons.push(`dates for your start aren't out yet; this cycle's was ${due.like.date}`);
  // rolling admission (common in Australia and New Zealand) is a real answer: no single closing date to confirm
  const rolling = f.deadlines.some((d) => !ISO.test(d.date) && /\brolling\b/i.test(`${d.round} ${d.notes}`));
  // no date on file, or only a priority round that has passed: the date that decides it isn't known
  if ((!known.length || due.state === "unknown") && !rolling) demote("deadlines not confirmed");

  // admissions first: funding is never a filter here. most schools don't publish full-funding odds,
  // and the closer agent works on aid after the admit (merit reconsideration, assistantships,
  // departmental awards, outside scholarships). funding realism is shown as information only.
  return { verdict, reasons };
}
// how well a programme fits, out of 10, as the research agent wrote it ("8", "7.5 out of 10", "80%"). nothing when it gave
// no number: that used to be saved as 0, and 683 programmes on 202 students' lists said "Fit 0 out of 10" (31 dec 2026).
// pure, so it's tested
export function fitOf(said: string | null | undefined): number | null {
  const m = (said ?? "").match(/\d+(\.\d+)?/);
  if (!m) return null;
  const n = parseFloat(m[0]), ten = n > 10 && n <= 100 ? n / 10 : n;
  return ten >= 1 && ten <= 10 ? Math.round(ten * 10) / 10 : null;
}

// how hard it is to get in, for this person. "unknown" is an answer of its own: with only three to choose from, the agent
// wrote "reach" whenever the page didn't say, and 93% of what it scored was called a long shot
export const TIERS = ["reach", "target", "safety", "unknown"] as const;
export const tierOf = (said: string | null | undefined): "reach" | "target" | "safety" | null => (said === "reach" || said === "target" || said === "safety" ? said : null);
