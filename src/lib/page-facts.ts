// what a school's own page says about getting in, read without a model: the English scores, whether the GRE or GMAT is
// needed, the grades, whether a letter that someone studied in English will do, and every closing date printed. each
// answer keeps the sentence it came from. a page that gives two different answers gives none: a table of every course's
// rules says nothing sure about this one. lib/page-read fetches the pages and decides what to do with it. pure
import { classNamed, type GradeClass, type GradeRule } from "@/lib/grades";

export interface Found<T> {
  v: T;
  said: string;
}
export type TestRule = "required" | "optional" | "waivable" | "not_required";
export type LetterRule = "accepted" | "case_by_case" | "not_accepted";
export interface Printed {
  md: string; // "01-15"
  y: string | null; // null: the page prints the day without its year
  said: string;
}
export interface PageFacts {
  ielts: Found<number> | null;
  toefl: Found<number> | null;
  test: Found<TestRule> | null;
  letter: Found<LetterRule> | null;
  grade: Found<GradeRule> | null;
  dates: Printed[];
}

const ENTITIES: Record<string, string> = { amp: "&", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", quot: '"', apos: "'", lt: "<", gt: ">", ge: "≥", le: "≤", eacute: "é", uuml: "ü", ouml: "ö", auml: "ä" };
const decode = (s: string) => s.replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Math.min(Number(n), 0x10ffff))).replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(Math.min(parseInt(n, 16), 0x10ffff))).replace(/&([a-z]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m);

// a page as the lines a reader sees: each paragraph, list item and table cell on its own, menus and scripts left out
export function linesOf(html: string): string[] {
  const body = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|nav|footer|template|select)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|li|td|th|tr|dt|dd|h[1-6]|div|section|article|summary|button|caption|label)>|<br\s*\/?>|<hr\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return decode(body)
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 1);
}
// one thought each: a long paragraph split at its full stops, never inside a number, "e.g." or "M.Sc."
const sentences = (line: string): string[] => (line.length < 160 ? [line] : line.split(/(?<=[a-z)\d%][.!?])\s+(?=[A-Z“"(])/)).map((s) => s.trim()).filter(Boolean);
const short = (s: string) => (s.length <= 200 ? s : `${s.slice(0, 198).trimEnd()}…`);

// one answer when every place on the page agrees, none when they don't
function agreed<T>(found: Found<T>[], key: (v: T) => string = String): Found<T> | null {
  return found.length && new Set(found.map((f) => key(f.v))).size === 1 ? found[0] : null;
}

// ---- English ----

const SCORE = "(?:[4-9](?:[.,][05])?)";
const IELTS_AFTER = new RegExp(`\\bIELTS\\b(?:(?!\\b(?:TOEFL|PTE|Pearson|Duolingo|Cambridge|IELTS)\\b)[^0-9]){0,70}?(${SCORE})(?![\\d.]*\\s*(?:years?|months?|weeks?|%|points|attempts))(?!\\d)`, "gi");
const IELTS_BEFORE = new RegExp(`\\b(?:overall|minimum|band|score)\\b[^0-9.]{0,40}?(${SCORE})(?!\\d)[^0-9.]{0,30}?\\bIELTS\\b`, "gi");
function ielts(text: string[]): Found<number> | null {
  const all: Found<number>[] = [];
  for (const s of text) {
    if (!/\bIELTS\b/.test(s)) continue;
    const at = [...s.matchAll(IELTS_AFTER)].map((m) => m[1]);
    const before = at.length ? [] : [...s.matchAll(IELTS_BEFORE)].map((m) => m[1]);
    for (const x of [...at, ...before]) all.push({ v: Number(x.replace(",", ".")), said: short(s) });
  }
  return agreed(all.filter((f) => f.v >= 5 && f.v <= 9));
}
function toefl(text: string[]): Found<number> | null {
  const all: Found<number>[] = [];
  for (const s of text) {
    for (const m of s.matchAll(/\bTOEFL\b((?:(?!\b(?:IELTS|PTE|Pearson|Duolingo|Cambridge|TOEFL|code)\b).){0,90})/gi)) {
      const n = [...m[1].matchAll(/(?<![\d.])(\d{2,3})(?![\d%.]*\d|%)/g)].map((x) => Number(x[1])).find((x) => x >= 61 && x <= 120);
      if (n) all.push({ v: n, said: short(s) });
    }
  }
  return agreed(all);
}

// a letter that they were taught in English, in place of a test
const TAUGHT = /\bmedium of (instruction|teaching)\b|\b(taught|instruct(ed|ion)|delivered|conducted|completed|studied)\b[^.;]{0,40}\b(entirely |wholly |fully |solely |exclusively )?in (the medium of )?english\b|\benglish[- ](medium|taught)\b/i;
const NO_LETTER = /\b(do(es)? not|don['’]t|cannot|can['’]t|will not|not be|are not|is not|isn['’]t)\b[^.;]{0,40}\b(accept\w*|consider\w*|sufficient|recogni[sz]\w*|enough|replace|substitute|exempt\w*)\b|\bnot accepted\b/i;
const LETTER_OK = /\b(exempt\w*|waive[ds]?|waivers?|accept\w*|sufficient|instead of|in lieu of|in place of|not (be )?(need|require)d?|do(es)? not (need|have)|satisf\w+|prove|proof|evidence|demonstrat\w+|meets?)\b/i;
const SOME_ONLY = /\b(may|might|case[- ]by[- ]case|individual|certain|some|listed|following countr\w+|from (one of )?(the|these)|majority|in (the )?(uk|united kingdom|us|usa|united states|canada|australia|new zealand|ireland)|anglophone|within the (last|past)|recogni[sz]ed countr\w+|approved)\b/i;
function letter(text: string[]): Found<LetterRule> | null {
  const all: Found<LetterRule>[] = [];
  for (const s of text) {
    if (!TAUGHT.test(s) || /\b(this|the|our|all) (programme|program|course|degree|classes|modules)s?\b[^.;]{0,30}\b(is|are|will be) (entirely |fully )?(taught|delivered|conducted)\b/i.test(s)) continue;
    if (NO_LETTER.test(s)) all.push({ v: "not_accepted", said: short(s) });
    else if (LETTER_OK.test(s) && /\b(english|language|proficiency|ielts|toefl|test)\b/i.test(s)) all.push({ v: SOME_ONLY.test(s) || !/\bmedium of (instruction|teaching)\b/i.test(s) ? "case_by_case" : "accepted", said: short(s) });
  }
  // the careful answer when a page says it more than once
  return all.find((f) => f.v === "not_accepted") ? agreed(all) : (all.find((f) => f.v === "case_by_case") ?? all[0] ?? null);
}

// ---- admission tests ----

const GRAD_TEST = /\b(GRE|GMAT|Graduate Record Exam\w*|Graduate Management Admission)\b/;
const COLLEGE_TEST = /\b(SAT|ACT|standardi[sz]ed test(s|ing)?)\b/;
const NOT_NEEDED = /\b(no|without( an?| the)?) (GRE|GMAT|SAT|ACT|standardi[sz]ed)\b|\b(not|no longer|don['’]t|doesn['’]t|isn['’]t|aren['’]t|neither)\b[^.;]{0,45}\b(requir\w+|need\w*|necessary|ask for|consider\w*|accept\w*|used)\b|\btest[- ](free|blind)\b/i;
const FREE_CHOICE = /\b(optional|not mandatory|test[- ]optional|(may|can|could) (also )?(submit|include|provide|strengthen)|recommended|encouraged|welcome|if (available|you have))\b/i;
const WAIVE = /\bwaive[drs]?\b|\bwaivers?\b|\bwaivable\b|\bexempt\w*\b|\bunless\b/i;
const NEEDED = /\b(required?|requires|must|mandatory|compulsory|need to (submit|take|provide)|minimum (score|GMAT|GRE)|valid (GMAT|GRE)|(GMAT|GRE) (score )?(of|requirement))\b/i;
function test(text: string[], undergraduate: boolean): Found<TestRule> | null {
  const names = undergraduate ? COLLEGE_TEST : GRAD_TEST;
  const all: Found<TestRule>[] = [];
  for (const s of text) {
    if (!names.test(s)) continue;
    const v: TestRule | null = WAIVE.test(s) && !/\bno longer\b/i.test(s) ? "waivable" : NOT_NEEDED.test(s) ? "not_required" : FREE_CHOICE.test(s) ? "optional" : NEEDED.test(s) ? "required" : null;
    if (v) all.push({ v, said: short(s) });
  }
  const has = (v: TestRule) => all.find((f) => f.v === v) ?? null;
  // "required" beside "waivers are available" is a test that can be waived. "required" beside "not required" is two answers
  if (has("waivable") && !has("not_required")) return has("waivable");
  if (has("required") && !has("not_required") && !has("optional")) return has("required");
  if (!has("required")) return agreed(all);
  return null;
}

// ---- grades ----

const RULE = /\b(minimum|at least|require\w*|normally|equivalent|or above|or better|or higher|should (have|hold)|must (have|hold)|need|expect\w*|ask for|entry)\b/i;
const NOT_RULE = /\b(average GPA|mean GPA|median|class profile|incoming class|typical(ly)? admitted|admitted students|may be considered|will be considered|also consider\w*|exceptional|maintain|graduat(e|ing) with|to remain|satisfactory progress|scholarship|award\w*|progress(ion)? to)\b/i;
const LETTERS: [RegExp, number][] = [
  [/\bA[-–−](?= |\.|,|$)[^.;]{0,20}(average|standing|grade)|\baverage of (an )?A[-–−]/, 3.7],
  [/\bB\+[^.;]{0,20}(average|standing|grade)|\baverage of (a )?B\+|\bhigh B\b/, 3.3],
  [/\b(mid[- ]|solid )?B (average|standing)\b|\baverage of (a )?B(?![+\-–−\w])|\bB average/, 3],
];
const LOWEST: GradeClass[] = ["third", "lower", "upper", "first"];
// also what the research agent copied from a page ("Second class upper, or GPA 3.0/4.0")
export const ruleIn = (said: string): GradeRule | null => grade([`Minimum degree: ${said}`])?.v ?? null;
function grade(text: string[]): Found<GradeRule> | null {
  const classes: Found<GradeRule>[] = [];
  const numbers: Found<GradeRule>[] = [];
  for (const s of text) {
    if (NOT_RULE.test(s)) continue;
    // "a first or upper second class honours degree": the lower of the two is the rule
    if (/\b(degree|honou?rs|bachelor\w*|undergraduate|classification|equivalent)\b/i.test(s)) {
      const named = s.split(/\bor\b|\/|,|\(|\)|;/i).map(classNamed).filter((c): c is GradeClass => !!c && c !== "third");
      if (named.length && /\b(2[:.]?[12]|first[- ]class|(upper|lower)[- ]second|second[- ]class|2i{1,2})\b/i.test(s)) classes.push({ v: { cls: LOWEST.find((c) => named.includes(c))! }, said: short(s) });
    }
    if (!RULE.test(s)) continue;
    const gpa = /\b(?:C?GPA|grade[- ]point average)\b[^.;\d]{0,45}([2-4](?:\.\d{1,2})?)(?![\d.]*\s*(?:years?|credits?|semesters?))(?:\s*(?:\/|out of|on an?)\s*([45](?:\.\d+)?))?/i.exec(s) ?? /\b([2-4]\.\d{1,2})(?:\s*(?:\/|out of|on an?)\s*([45](?:\.\d+)?))?[^.;\d]{0,25}\b(?:C?GPA|grade[- ]point average)\b/i.exec(s);
    if (gpa && Number(gpa[1]) >= 2 && Number(gpa[1]) <= 4 && (!gpa[2] || Number(gpa[2]) < 4.5)) numbers.push({ v: { four: Number(gpa[1]) }, said: short(s) });
    else {
      const l = LETTERS.find(([re]) => re.test(s));
      if (l) numbers.push({ v: { four: l[1] }, said: short(s) });
    }
  }
  const key = (r: GradeRule) => JSON.stringify(r);
  return agreed(classes, key) ?? (classes.length ? null : agreed(numbers, key));
}

// ---- closing dates ----

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const DAY = "([0-3]?\\d)(?:st|nd|rd|th)?";
const YEAR = "(20[23]\\d)";
const FORMS: [RegExp, (m: RegExpMatchArray) => [string, string, string | null]][] = [
  [new RegExp(`\\b${DAY}(?: of)? ${MONTH}(?:,? ${YEAR})?\\b`, "gi"), (m) => [m[2], m[1], m[3] ?? null]],
  [new RegExp(`\\b${MONTH} ${DAY}(?:,? ${YEAR})?(?![\\d:])`, "gi"), (m) => [m[1], m[2], m[3] ?? null]],
  [/\b(20[23]\d)-(\d{2})-(\d{2})\b/g, (m) => [m[2], m[3], m[1]]],
  // 15.01.2027, and 15/01/2027 when only one order can be right
  [/\b([0-3]?\d)\.([01]?\d)\.(20[23]\d)\b/g, (m) => [m[2], m[1], m[3]]],
  [/\b([0-3]?\d)\/([0-3]?\d)\/(20[23]\d)\b/g, (m) => (Number(m[1]) > 12 ? [m[2], m[1], m[3]] : Number(m[2]) > 12 || m[1] === m[2] ? [m[1], m[2], m[3]] : ["", "", null])],
];
const two = (n: number) => String(n).padStart(2, "0");
const CLOSES = /\b(deadlines?|clos(e|es|ed|ing)|due|last (day|date)|apply (by|before|until)|applications? (must|should|need|are|will|window|period|round|open)|submit\w* (by|before)|no later than|until|round \d|priority)\b/i;
export function datesIn(s: string): { md: string; y: string | null }[] {
  const out = new Map<string, { md: string; y: string | null }>();
  for (const [re, pick] of FORMS) {
    for (const m of s.matchAll(re)) {
      const [mon, day, y] = pick(m);
      const mi = /^\d+$/.test(mon) ? Number(mon) : MONTHS.findIndex((x) => mon && x.startsWith(mon.toLowerCase().replace(".", "").slice(0, 3))) + 1;
      const d = Number(day);
      if (!(mi >= 1 && mi <= 12 && d >= 1 && d <= 31)) continue;
      const md = `${two(mi)}-${two(d)}`;
      // "15 january 2027" is also found as "january 20": the one with its year wins
      if (!out.has(md) || y) out.set(md, { md, y: y ?? out.get(md)?.y ?? null });
    }
  }
  return [...out.values()];
}
// dates beside a word that closes something, in the same line or in the one above it (a table's heading)
function closing(lines: string[]): Printed[] {
  const out = new Map<string, Printed>();
  lines.forEach((l, i) => {
    for (const s of sentences(l)) {
      const here = CLOSES.test(s);
      const above = !here && s.length < 80 ? [lines[i - 1], lines[i - 2]].find((x) => x && x.length < 120 && CLOSES.test(x)) : null;
      if (!here && !above) continue;
      for (const d of datesIn(s)) {
        const key = `${d.md}${d.y ?? ""}`;
        if (!out.has(key)) out.set(key, { ...d, said: short(above ? `${above}: ${s}` : s) });
      }
    }
  });
  return [...out.values()].slice(0, 24);
}
// does the page print this day? "15 January" without a year counts
export const prints = (dates: Pick<Printed, "md" | "y">[], iso: string): boolean => dates.some((d) => d.md === iso.slice(5) && (!d.y || d.y === iso.slice(0, 4)));

export function pageFacts(html: string, undergraduate = false): PageFacts {
  const lines = linesOf(html);
  const text = lines.flatMap(sentences);
  return { ielts: ielts(text), toefl: toefl(text), test: test(text, undergraduate), letter: letter(text), grade: undergraduate ? null : grade(text), dates: closing(lines) };
}
