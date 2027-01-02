// what's kept on a programme or an award is there for everybody who looks at it: what the school says. how one person
// stands against it belongs on their own application. the research is told so, and a sentence about one applicant is left
// out as the notes are saved, as they're read back, and as they're shown. pure
import type { Profile } from "@/lib/profile";

const ABOUT_ONE =
  /(?<!\b(?:an|each|every|any|one|no|per) )\b(?:(?:the|this|our|your) applicant(?:['’]s)?\b(?! (?:pool|portal|centre|center|guide|page|account|status page))|applicant['’]s\b)|(?<!\b(?:an|each|every|any|one|no|per|the) )\bapplicant (?:is|was|holds|held|has|had|lives|lists|fits|can(?:not)?|could|does|did|would|will|must|should|needs?|may|might|claims?|states?|says|reports?|qualifies|plans?|wants|prefers|already|likely|appears|seems|still)\b/i;
// "if the applicant's degree was taught in English" is a school's rule, whoever reads it
const A_RULE = /\b(?:if|when|unless|where|once) (?:the|an?) applicant(?:['’]s)?\b/gi;
const aboutOne = (s: string) => ABOUT_ONE.test(s.replace(A_RULE, ""));

// one statement each: a full stop before a capital or a figure, or a semicolon. never inside "approx. USD 40" or "U.S."
const STATEMENTS = /(?<=(?<!\b(?:approx|e\.g|i\.e|etc|vs|no|nos|dr|prof|st|u\.s|u\.k|incl|min|max|dept|univ|inc|m\.sc|b\.sc|ph\.d|a\.m|p\.m)\.)[.!?]["'”’)]?)\s+(?=["'“‘(]?[A-Z0-9£$€])|(?<=;)\s+/;

const plain = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const names = (s: string, own: string[]) => own.some((w) => ` ${plain(s)} `.includes(` ${w} `));

export function schoolOnly(text: string | null | undefined, own: string[] = []): string | null {
  // a bracket about one person goes on its own: the sentence around it can be the school's rule
  const s = (text ?? "").replace(/\s*\([^()]*\)/g, (m) => (aboutOne(m) || names(m, own) ? "" : m)).trim();
  if (!s) return null;
  if (!aboutOne(s) && !names(s, own)) return s;
  const kept = s.split(STATEMENTS).filter((x) => x && !aboutOne(x) && !names(x, own)).join(" ").trim();
  return kept ? kept.replace(/\s*[;,:]$/, ".") : null;
}

// a round's name decides who it's for, so only the words in brackets go ("Round 2 (the applicant's round)")
export const schoolRound = <T extends { round?: string | null; notes?: string | null }>(r: T, own: string[] = []): T => ({
  ...r,
  ...(r.round && aboutOne(r.round) ? { round: r.round.replace(/\s*[([][^)\]]*[)\]]/g, (m) => (aboutOne(m) ? "" : m)).trim() || "Application deadline" } : {}),
  ...(r.notes ? { notes: schoolOnly(r.notes, own) ?? "" } : {}),
});

// the words that would point to this person: their names, where they studied and where they work. not one the programme's
// own name or place has in it
export function ownWords(p: Pick<Profile, "identity" | "education" | "work">, about: string[]): string[] {
  const there = ` ${about.map(plain).join(" ")} `;
  const first = plain(p.identity.full_name ?? "").split(" ").filter((w) => w.length >= 4);
  const places = [...(p.education ?? []).map((e) => e.institution), ...(p.work ?? []).map((w) => w.company)].flatMap((x) => {
    const short = /\(([A-Z]{3,})\)/.exec(x ?? "")?.[1]; // "Ladoke Akintola University of Technology (LAUTECH)"
    return [plain((x ?? "").replace(/\([^)]*\)/g, "")), plain(short ?? "")];
  });
  return [...new Set([...first, ...places.filter((w) => w.length >= 5)])].filter((w) => !there.includes(` ${w} `));
}

interface Facts {
  test_notes: string;
  english_notes: string;
  fee_waiver_notes: string;
  funding_summary: string;
  post_study_work: string;
  portal_notes: string;
  deadlines: { round: string; notes: string }[];
  funding: { notes: string }[];
}
// what the research brought back, as it's saved on the programme
export function forEveryone<F extends Facts>(f: F, own: string[] = []): F {
  const s = (x: string) => schoolOnly(x, own) ?? "";
  return {
    ...f,
    test_notes: s(f.test_notes),
    english_notes: s(f.english_notes),
    fee_waiver_notes: s(f.fee_waiver_notes),
    funding_summary: s(f.funding_summary),
    post_study_work: s(f.post_study_work),
    portal_notes: s(f.portal_notes),
    deadlines: f.deadlines.map((d) => schoolRound(d, own)),
    funding: f.funding.map((x) => ({ ...x, notes: s(x.notes) })),
  };
}

const SAVED = ["summary", "english_notes", "test_notes", "post_study_work"];
// a programme as it's stored, read back or shown
export function asStored<R>(row: R): R {
  const r = row as { fee_waiver?: string | null; funding_signals?: Record<string, unknown> | null; deadlines?: { round?: string | null; notes?: string | null }[] | null };
  return {
    ...row,
    ...(r.fee_waiver ? { fee_waiver: schoolOnly(r.fee_waiver) } : {}),
    ...(r.funding_signals ? { funding_signals: Object.fromEntries(Object.entries(r.funding_signals).map(([k, v]) => [k, SAVED.includes(k) && typeof v === "string" ? (schoolOnly(v) ?? "") : v])) } : {}),
    ...(Array.isArray(r.deadlines) ? { deadlines: r.deadlines.map((d) => schoolRound(d)) } : {}),
  };
}
