// what a check has to settle for a student: whether they need an admission test, when it closes, and how they'd prove their
// English. one of them still unknown after a second look means the check gave no clear answer, and its credit goes back
// (founder, 31 dec 2026). pure
import { noTestEntry } from "@/lib/fit";
import type { GradeRule } from "@/lib/grades";
import type { LetterRule, TestRule } from "@/lib/page-facts";
import { levelOf, type Profile } from "@/lib/profile";

export type Unknown = "test" | "date" | "english";
export interface Settled {
  test_policy: string | null;
  english_moi_waiver: string | null;
  ielts_min: string | number | null;
  toefl_min: string | number | null;
  deadlines: { round?: string | null; date?: string | null; notes?: string | null }[];
  country?: string;
  region?: string;
  program_name?: string;
}
const has = (x: string | number | null | undefined) => /\d/.test(String(x ?? ""));

export function stillUnknown(p: Pick<Profile, "goals" | "english">, f: Settled): Unknown[] {
  const out: Unknown[] = [];
  const level = levelOf(p);
  if ((!f.test_policy || f.test_policy === "unknown") && !noTestEntry(level, f)) out.push("test");
  const dated = f.deadlines.some((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.date ?? "")), rolling = f.deadlines.some((d) => /\brolling\b/i.test(`${d.round ?? ""} ${d.notes ?? ""}`));
  if (!dated && !rolling) out.push("date");
  // with a score to aim for they know where they stand, letter or not
  const letter = f.english_moi_waiver && f.english_moi_waiver !== "unknown";
  if (!has(f.ielts_min) && !has(f.toefl_min) && !(p.english.route === "waiver" && letter)) out.push("english");
  return out;
}

export const ASK: Record<Unknown, string> = {
  test: "does it require an admissions test (GRE, GMAT, SAT or ACT): required, optional, waivable, or not required?",
  date: "every application closing date for the coming intake, for international applicants, with its round and term. if it admits on a rolling basis, say so",
  english: "the minimum IELTS and TOEFL scores, and whether a letter saying the previous degree was taught in English is accepted instead",
};

// what the school's own page said, put where nothing was known. what's known already is never changed
export interface Blanks {
  test_policy?: TestRule;
  english_moi_waiver?: LetterRule;
  ielts_min?: number;
  toefl_min?: number;
  grade?: GradeRule;
  notes: { test?: string; english?: string };
}
type Read = { ielts?: { v: number; said: string }; toefl?: { v: number; said: string }; test?: { v: TestRule; said: string }; letter?: { v: LetterRule; said: string }; grade?: { v: GradeRule; said: string } };
export function blanks(f: Pick<Settled, "test_policy" | "english_moi_waiver" | "ielts_min" | "toefl_min"> & { grade?: GradeRule | null }, r: Read): Blanks | null {
  const out: Blanks = { notes: {} };
  if ((!f.test_policy || f.test_policy === "unknown") && r.test) [out.test_policy, out.notes.test] = [r.test.v, r.test.said];
  if (!has(f.ielts_min) && !has(f.toefl_min)) {
    if (r.ielts) out.ielts_min = r.ielts.v;
    if (r.toefl) out.toefl_min = r.toefl.v;
    const said = r.ielts?.said ?? r.toefl?.said;
    if (said) out.notes.english = said;
  }
  if ((!f.english_moi_waiver || f.english_moi_waiver === "unknown") && r.letter) {
    out.english_moi_waiver = r.letter.v;
    out.notes.english = [out.notes.english, r.letter.said].filter((x, i, all) => x && all.indexOf(x) === i).join(" ");
  }
  if (!f.grade && r.grade) out.grade = r.grade.v;
  return Object.keys(out).length > 1 ? out : null;
}
// a note that only says nothing was found gives way to the school's own sentence
export const noteOf = (old: string | null | undefined, said: string | undefined): string | null => (!said ? (old ?? null) : !old?.trim() || /\b(not (found|stated|confirmed|specified|mentioned|given|listed|checked)|unknown|unclear|no (information|mention|details))\b/i.test(old) ? said : old);
