// how strong a grade is, from the way people and schools write it: "CGPA 3.62/4.00", "Second Class Upper (2:1)", "very
// great distinction", "78%", "a 2:1 honours degree", "a minimum GPA of 3.0". lib/chance uses it to say whether someone
// meets a programme's grade rule: clearly, nearly, or not. the same four classes the setup question offers (lib/sharpen).
// every country marks differently, so this is a reading, never a promise: "nearly" is an answer of its own. pure

export type GradeClass = "first" | "upper" | "lower" | "third";
export interface Grade {
  cls: GradeClass;
  four: number | null; // out of 4, when that's how their school marks
  edge: boolean; // just under the next class: 3.4 out of 4, 4.3 out of 5
  said: string; // as they wrote it, short: "3.62 out of 4"
}
const RANK: Record<GradeClass, number> = { first: 3, upper: 2, lower: 1, third: 0 };

type Cuts = [first: number, upper: number, lower: number];
const byCuts = (n: number, [a, b, c]: Cuts): GradeClass => (n >= a ? "first" : n >= b ? "upper" : n >= c ? "lower" : "third");
const under = (n: number, cuts: Cuts, step: number): boolean => cuts.some((c) => n < c && n >= c - step);

// places that mark like the UK: 70% is a first. elsewhere 70% is a pass
const UK_MARKS = /\b(united kingdom|uk|england|scotland|wales|ireland|nigeria|ghana|kenya|uganda|tanzania|zambia|zimbabwe|malawi|south africa|botswana|sierra leone|gambia|india|pakistan|bangladesh|nepal|sri lanka)\b/i;
// 1 is the best mark there, and 5 a fail
const ONE_IS_BEST = /\b(germany|austria|czech\w*|slovakia)\b/i;
const POLYTECHNIC = /\b(hnd|nd|ond|diploma|polytechnic)\b/i;

// a number on its school's scale, as a class
function onScale(n: number, scale: number, country: string): { cls: GradeClass; edge: boolean } | null {
  if (!(n > 0) || n > scale) return null;
  const read = (cuts: Cuts, step: number) => ({ cls: byCuts(n, cuts), edge: under(n, cuts, step) });
  if (scale <= 4.5) return read([3.5, 3, 2.5], 0.15);
  if (scale <= 6 && ONE_IS_BEST.test(country)) return { cls: n <= 1.5 ? "first" : n <= 2.5 ? "upper" : n <= 3 ? "lower" : "third", edge: false };
  if (scale <= 6) return read([4.5, 3.5, 2.4], 0.25);
  if (scale === 7) return read([6, 5, 4.5], 0.3);
  if (scale === 10) return read([8, 7, 6], 0.4);
  if (scale === 20) return read([14, 12, 10.5], 0.5);
  if (scale === 100) return read(UK_MARKS.test(country) ? [70, 60, 50] : [85, 75, 65], 3);
  return null;
}

// the class by name. "great distinction" is ethiopia's 3.5 and above, "distinction" its 3.25; "upper credit" is a
// nigerian polytechnic's second best
const NAMES: [RegExp, GradeClass][] = [
  [/\b(first[- ]class|1st class|first (honou?rs|division)|summa|very great distinction|great distinction|high distinction|magna cum laude)\b/i, "first"],
  [/\b(second[- ]class,? ?(honou?rs)?,? ?\(?upper|upper[- ]second|second upper|upper credit|2[:;]1|2\.1(?= (?:hono|degree|class|or |and above))|2i\b|cum laude|distinction)\b/i, "upper"],
  [/\b(second[- ]class,? ?(honou?rs)?,? ?\(?lower|lower[- ]second|second lower|lower credit|2[:;]2|2\.2(?= (?:hono|degree|class|or |and above))|2ii\b|second[- ]class|second division|honou?rs, second class|merit)\b/i, "lower"],
  [/\b(third[- ]class|third division|ordinary pass|3rd class|pass degree)\b/i, "third"],
];
export const classNamed = (text: string): GradeClass | null => NAMES.find(([re]) => re.test(text))?.[1] ?? null;

// exams that aren't the degree's own mark: an exit exam, a national exam, one subject
const ASIDE = /\b(national )?(exit|entrance|leaving|admission)[- ]exam\w*( result| average)?[^,;]*|\bmajor c?gpa[^,;]*|\brank \d+|\b\d+(\.\d+)? ?percentile|\bpercentile:? ?\d+(\.\d+)?|\b\d+ credits?\b/gi;
const tidy = (n: number) => String(Math.round(n * 100) / 100);

export interface Studied {
  grade?: string | null;
  gpa?: number | null;
  gpa_scale?: number | null;
  country?: string | null;
  degree?: string | null;
}
export function readGrade(e: Studied): Grade | null {
  const country = e.country ?? "";
  const text = (e.grade ?? "").replace(ASIDE, " ").replace(/\s+/g, " ").trim();
  let n = e.gpa ?? null;
  let scale = e.gpa_scale ?? null;
  if (n === null || !scale) {
    const of = /(\d{1,3}(?:\.\d+)?)\s*(?:\/|out of|of)\s*(\d{1,3}(?:\.\d+)?)/i.exec(text);
    const pct = /(\d{1,3}(?:\.\d+)?)\s*%/.exec(text);
    const bare = /\b(\d{1,2}(?:\.\d+))\b/.exec(text) ?? /\baverage(?: mark)?:? ?(\d{2,3}(?:\.\d+)?)\b/i.exec(text);
    if (of && Number(of[2]) >= 4) [n, scale] = [Number(of[1]), Number(of[2])];
    else if (pct) [n, scale] = [Number(pct[1]), 100];
    else {
      n = n ?? (bare ? Number(bare[1]) : null);
      // no scale written: 3.4 is out of 4 nearly everywhere, and out of 5 at a nigerian university
      if (n !== null) scale = n > 20 ? 100 : n > 10 ? 20 : n > 5 ? 10 : n > 4 ? 5 : /\bnigeria/i.test(country) && !POLYTECHNIC.test(e.degree ?? "") ? 5 : 4;
    }
  }
  const named = classNamed(text);
  const number = n !== null && scale ? onScale(n, scale, country) : null;
  // the class their school gave decides; a number says the rest
  const cls = named ?? number?.cls;
  if (!cls) return null;
  const four = n !== null && scale && scale >= 4 && scale <= 4.5 && n <= scale ? n : null;
  const said = n !== null && scale && number ? (scale === 100 ? `${tidy(n)}%` : `${tidy(n)} out of ${tidy(scale)}`) : CLASS_NAME[cls];
  return { cls, four, edge: number?.cls === cls && number.edge, said };
}
export const CLASS_NAME: Record<GradeClass, string> = { first: "a first class", upper: "a second class upper (2:1)", lower: "a second class lower (2:2)", third: "a third class or a pass" };

// the grade a programme is judged on: the latest degree finished or under way with a grade we can read, and for someone
// still at school their latest results. an answer they gave in setup counts when their papers say nothing
const BACHELOR = /\bb\.?\s?(a|sc|s|eng|tech|com|ed|ba|arch|pharm|n)\b|bachelor|licen|hnd|honou?rs|undergrad/i;
export function gradeOf(p: { education?: (Studied & { end?: string | null })[] | null; confirmed_facts?: { topic: string; value: string }[] | null }, level: "undergraduate" | "masters" | "phd"): Grade | null {
  const rows = [...(p.education ?? [])].sort((a, b) => (b.end || "9999").localeCompare(a.end || "9999"));
  const asked = level === "undergraduate" ? rows : [...rows.filter((e) => BACHELOR.test(e.degree ?? "")), ...rows.filter((e) => !BACHELOR.test(e.degree ?? "") && /\bm|master|ph/i.test(e.degree ?? ""))];
  for (const e of asked) {
    const g = readGrade(e);
    if (g) return g;
  }
  const told = p.confirmed_facts?.find((f) => f.topic === "degree result")?.value;
  return told ? answerOf(told) : null;
}
// one of the setup question's answers (lib/sharpen), by its first words
const TOLD: [RegExp, GradeClass][] = [[/^(first class|mostly as)\b/i, "first"], [/^(second class upper|mostly bs)\b/i, "upper"], [/^(second class lower|mostly cs)\b/i, "lower"], [/^(third class|mostly ds)\b/i, "third"]];
function answerOf(told: string): Grade | null {
  const cls = TOLD.find(([re]) => re.test(told.trim()))?.[1];
  return cls ? { cls, four: null, edge: false, said: /^mostly/i.test(told.trim()) ? told.trim().split(",")[0].replace(/^M/, "m") : CLASS_NAME[cls] } : readGrade({ grade: told });
}

// ---- what a school asks for ----

export interface GradeRule {
  cls?: GradeClass;
  four?: number; // "a GPA of 3.0", out of 4
  pct?: number;
}
export const ruleClass = (r: GradeRule): GradeClass | null => r.cls ?? (r.four ? byCuts(r.four, [3.5, 3, 2.5]) : null);
export const ruleName = (r: GradeRule): string => (r.cls ? CLASS_NAME[r.cls] : r.four ? `a GPA of ${tidy(r.four).includes(".") ? tidy(r.four) : `${tidy(r.four)}.0`}` : r.pct ? `${tidy(r.pct)}%` : "certain grades");

// met: clearly. near: the school may read it either way, so they should ask. short: below it
export type Against = "met" | "near" | "short";
export function against(g: Grade, r: GradeRule): Against | null {
  if (r.four && g.four !== null) return g.four >= r.four ? "met" : g.four >= r.four - 0.2 ? "near" : "short";
  if (r.pct && /%$/.test(g.said)) {
    const n = parseFloat(g.said);
    return n >= r.pct ? "met" : n >= r.pct - 4 ? "near" : "short";
  }
  const want = ruleClass(r);
  if (!want) return null;
  // 3.0 to 3.24 out of 4: some schools read it as a 2:1, others as a 2:2
  if (want === "upper" && g.cls === "upper" && g.four !== null && g.four < 3.25) return "near";
  const gap = RANK[g.cls] - RANK[want];
  return gap >= 0 ? "met" : gap === -1 && g.edge ? "near" : "short";
}
