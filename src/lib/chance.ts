// how realistic a programme is for one student, with the reason in words. it took over from a score out of 10 that the agent
// made up when it didn't know: 93% of the programmes it scored were called long shots (31 dec 2026). judged on grades,
// English, admission tests and money, from the school's own rules and what the student has told us. where either isn't known
// it says so, and never guesses. pure: the shortlist, the programme page, the phone apps and the free matcher share it
import type { Band, Chance, Counts, Part, State, Topic } from "@/lib/chance-words";
import { applicantOf, pickDeadline, type Round } from "@/lib/deadline";
import { noTestEntry } from "@/lib/fit";
import { against, gradeOf, ruleName, type GradeRule } from "@/lib/grades";
import { levelOf, TESTS_FOR, type Profile } from "@/lib/profile";
import { selective, type Selective } from "@/lib/selective";
import { tuitionFree, tuitionOf } from "@/lib/tuition";

export type { Band, Chance, Counts, Part, State, Topic } from "@/lib/chance-words";

export interface ChanceFacts {
  name: string;
  degree?: string | null;
  kind?: string | null;
  test_policy?: string | null;
  ielts_min?: number | string | null;
  toefl_min?: number | null;
  tuition_usd?: number | null;
  duration_months?: number | null;
  deadlines?: Round[] | null;
  funding_signals?: { full_funding_realistic?: string | null; english_moi_waiver?: string | null; tuition_basis?: string | null; grade?: GradeRule | null; summary?: string | null } | null;
  school: { name: string; country?: string | null; region?: string | null };
}
// a programmes row, as read from the database with its school, in the shape above
export const CHANCE_COLUMNS = "name, degree, test_policy, ielts_min, toefl_min, tuition_usd, duration_months, deadlines, funding_signals";
export const factsOf = (p: Omit<ChanceFacts, "school"> & { schools: ChanceFacts["school"] | null }): ChanceFacts => ({ ...p, school: p.schools ?? { name: "" } });

type Who = Pick<Profile, "identity" | "education" | "tests" | "english" | "goals" | "funding" | "confirmed_facts">;

const usd = (n: number) => `$${(Math.round(n / 100) * 100).toLocaleString("en-US")}`;
const score = (s: string | null | undefined): number | null => {
  const m = /\d+(\.\d+)?/.exec((s ?? "").replace(",", "."));
  return m ? Number(m[0]) : null;
};
// people raised and schooled in English, whom nearly every school excuses from a test
const SPEAKS = /^(united states|usa|us|american|united kingdom|uk|british|english|scottish|welsh|ireland|irish|australia\w*|new zealand\w*|canada|canadian)$/i;

function english(p: Who, f: ChanceFacts): Part {
  const want = { IELTS: f.ielts_min ? Number(f.ielts_min) : null, TOEFL: f.toefl_min ?? null };
  const need = want.IELTS && want.TOEFL ? `IELTS ${want.IELTS} or TOEFL ${want.TOEFL}` : want.IELTS ? `IELTS ${want.IELTS}` : want.TOEFL ? `TOEFL ${want.TOEFL}` : null;
  const part = (state: State, title: string, detail: string | null = null): Part => ({ topic: "english", state, title, detail });
  const moi = f.funding_signals?.english_moi_waiver;
  const taken = p.tests.filter((t) => t.status === "taken" && score(t.score) !== null);
  for (const name of ["IELTS", "TOEFL"] as const) {
    const t = taken.find((x) => x.name === name), s = t ? score(t.score) : null, min = want[name];
    if (s === null || (name === "TOEFL" && s <= 6)) continue;
    if (!min) {
      if (need) continue;
      return part("open", `You have ${name} ${s}`, "We haven't found the score they want yet.");
    }
    if (s >= min) return part("met", `Your ${name} ${s} is enough`, `They ask for ${min}.`);
    return part(s >= min - (name === "IELTS" ? 0.5 : 8) ? "near" : "short", `They ask for ${name} ${min}`, `Yours is ${s}. You can take it again.`);
  }
  if (SPEAKS.test((p.identity.citizenship ?? "").trim())) return part("met", "No English test for you", "Nearly every school excuses people from your country.");
  if (p.english.route === "waiver" && moi === "accepted") return part("met", "A letter works in place of a test", "From your university, saying you were taught in English.");
  if (p.english.route === "waiver" && moi === "case_by_case") return part("near", "A letter may work in place of a test", need ? `They decide case by case. If not: ${need}.` : "They decide case by case.");
  const planned = p.tests.find((t) => ["IELTS", "TOEFL", "Duolingo"].includes(t.name) && (t.status === "booked" || t.status === "planned"));
  if (need && p.english.route === "waiver" && moi !== "not_accepted" && !planned) return part("near", `${need}, or your letter`, "We don't know yet whether a letter would do. Ask them.");
  if (need) return part("todo", need, p.english.route === "waiver" && moi === "not_accepted" ? "They don't take a letter in place of a test." : planned ? `You've ${planned.status === "booked" ? "booked" : "planned"} your ${planned.name}.` : "You don't have a score yet.");
  if (!p.english.route && !taken.length && !planned) return { ...part("tell", "How will you show your English?", "With a test, or a letter that you were taught in English."), ask: "english" };
  return part("open", "English", "We haven't found the score they want yet.");
}

function admissionTest(p: Who, f: ChanceFacts): Part | null {
  const level = levelOf(p), name = TESTS_FOR[level].replace("/", " or ");
  const part = (state: State, title: string, detail: string | null = null): Part => ({ topic: "test", state, title, detail });
  if (noTestEntry(level, { country: f.school.country ?? undefined, region: f.school.region ?? undefined, program_name: f.name })) return part("met", "No admission test");
  const names = level === "undergraduate" ? ["SAT", "ACT"] : level === "phd" ? ["GRE"] : ["GRE", "GMAT"];
  const has = p.tests.find((t) => names.includes(t.name) && t.status === "taken");
  switch (f.test_policy) {
    case "not_required":
      return part("met", `No ${name}`);
    case "optional":
      return part("met", `${name} is optional`, has ? "You can send yours." : null);
    case "waivable":
      return has ? part("met", `You have the ${has.name}`) : part("near", `${name}, unless they waive it`, "You can ask them to.");
    case "required":
      return has ? part("met", `You have the ${has.name}`, "They ask for it.") : part("todo", `The ${name}`, "They ask for it, and you don't have a score yet.");
    default:
      return part("open", name, "We haven't found whether they need it yet.");
  }
}

function grades(p: Who, f: ChanceFacts): { part: Part; how: "met" | "near" | "short" | null; cls: "first" | "upper" | "lower" | "third" | null } {
  const level = levelOf(p), g = gradeOf(p, level), rule = f.funding_signals?.grade ?? null;
  const part = (state: State, title: string, detail: string | null): Part => ({ topic: "grades", state, title, detail });
  if (!g) return { part: { ...part("tell", "Add your grades", rule ? `They ask for ${ruleName(rule)}.` : null), ask: "grades" }, how: null, cls: null };
  const how = rule ? against(g, rule) : null;
  if (!rule || !how) return { part: part("open", `Your grades: ${g.said}`, "We haven't found which grades they want yet."), how: null, cls: g.cls };
  const want = ruleName(rule);
  if (how === "met") return { part: part("met", "Your grades are enough", `They ask for ${want}. Yours: ${g.said}.`), how, cls: g.cls };
  if (how === "near") return { part: part("near", "Your grades are close", `They ask for ${want}. Yours: ${g.said}. Ask them how they'd read it.`), how, cls: g.cls };
  return { part: part("short", `They ask for ${want}`, `Yours: ${g.said}.`), how, cls: g.cls };
}

function money(p: Who, f: ChanceFacts): Part {
  const need = p.funding.need, full = f.funding_signals?.full_funding_realistic ?? null, budget = p.funding.annual_budget_usd ?? null;
  const t = tuitionOf({ tuition_usd: f.tuition_usd ?? null, duration_months: f.duration_months ?? null, degree: f.degree ?? null, funding_signals: f.funding_signals ?? null } as Parameters<typeof tuitionOf>[0]);
  const year = t?.yearUsd ?? null;
  const part = (state: State, title: string, detail: string | null = null): Part => ({ topic: "money", state, title, detail });
  if (tuitionFree({ tuition_usd: f.tuition_usd ?? null, funding_signals: f.funding_signals ?? null } as Parameters<typeof tuitionFree>[0])) return part("met", "No tuition", need === "full" ? "You'd still need money to live on." : "Only a small fee each semester, and your living costs.");
  if (need === "full") {
    if (full === "likely") return part("met", "Full funding is likely");
    if (full === "possible") return part("near", "Full funding is possible", "You'd have to win it.");
    if (full === "rare") return part("short", "Full funding is rare here");
    return part("open", "Full funding", "We haven't found any here yet.");
  }
  if (!need && budget === null) return { ...part("tell", "How will you pay?", year ? `Tuition is ${usd(year)} a year.` : null), ask: "funding" };
  if (!year) return t ? part("open", `Tuition is ${usd(t.usd)}`, "Check whether that's for a year or the whole programme.") : part("open", "Tuition", "We haven't found what it costs yet.");
  if (budget === null) return part(need === "self" ? "met" : "near", `Tuition is ${usd(year)} a year`, need === "self" ? "You said you can pay." : "You said you'd need some funding.");
  if (year <= budget) return part("met", "Within what you can pay", `Tuition is ${usd(year)} a year.`);
  return part(year <= budget * 1.5 ? "near" : "short", "More than you can pay", `Tuition is ${usd(year)} a year. You said about ${usd(budget)}.`);
}

const DOWN: Record<Band, Band> = { likely: "possible", possible: "ambitious", ambitious: "ambitious" };
const atMost = (b: Band, cap: Band): Band => (b === "likely" || cap === "ambitious" ? cap : b);
const few = (n: number) => ["", "One", "Two", "Three", "Four"][n] ?? String(n);
const listed = (xs: string[], word = "and") => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} ${word} ${xs[xs.length - 1]}`);

export function chanceOf(p: Who, f: ChanceFacts, today: string): Chance {
  const level = levelOf(p), sel = selective(f.school.name, level);
  const g = grades(p, f), e = english(p, f), t = admissionTest(p, f), m = money(p, f);
  const parts = [g.part, e, ...(t ? [t] : []), m];
  const due = pickDeadline(f.deadlines, today, applicantOf(p), f.school);
  const days = due.state === "open" ? Math.round((Date.parse(`${due.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) : null;

  let band: Band | null = null;
  if (g.cls) {
    const good = g.cls === "first" || g.cls === "upper";
    band = sel === "few" ? "ambitious" : sel === "strong" ? (good ? "possible" : "ambitious") : good ? "likely" : g.cls === "lower" ? "possible" : "ambitious";
    // their own rule says more than a class does
    if (g.how === "met" && sel === null) band = "likely";
    if (g.how === "near") band = atMost(band, "possible");
    if (g.how === "short") band = "ambitious";
    // "likely" needs something of theirs to stand on: with no rule found on grades, English or tests, it isn't said
    if (g.how === null && [e, t].every((x) => !x || x.state === "open" || x.state === "tell")) band = atMost(band, "possible");
    // a PhD is a job with a few places: meeting the rules doesn't make it likely
    if (level === "phd") band = atMost(band, "possible");
    for (const x of [e, t, m]) {
      if (x?.state === "short") band = x.topic === "money" ? "ambitious" : DOWN[band];
      if (x?.state === "near") band = atMost(band, "possible");
    }
    // full funding that nobody has found, for someone who can't go without it
    if (m.state === "open" && p.funding.need === "full") band = atMost(band, "possible");
    // a test takes weeks to sit and to hear back from
    if ([e, t].some((x) => x?.state === "todo") && days !== null && days < 30) band = DOWN[band];
  }

  return { band, line: say(parts, sel, level === "phd", days), few: sel === "few", parts };
}

const TOPIC: Record<Topic, string> = { grades: "grade", english: "English", test: "test", money: "money" };
// what stands against it, as a sentence
const versus = (x: Part): string => (x.topic === "grades" ? `${x.title}, and yours are below it.` : x.topic === "english" ? `${x.title}, and your score is below it.` : x.title === "More than you can pay" ? "It costs more than you can pay." : `${x.title}.`);
const maybe = (x: Part): string => (x.topic === "grades" ? "Your grades are close to what they ask." : x.topic === "money" && x.title === "More than you can pay" ? "It costs a little more than you can pay." : x.topic === "money" && x.title.startsWith("Tuition") ? "You'd need some funding." : x.topic === "test" ? `They ask for the ${x.title.replace(/, unless.*$/, "")}, unless they waive it.` : x.title.startsWith("They ask for") ? `${x.title}, and your score is just below it.` : / or your letter$/.test(x.title) ? `They ask for ${x.title.replace(/, or your letter$/, "")}, unless your letter will do.` : `${x.title}.`);
// what we looked for and haven't found, in one sentence. full funding comes before the rules
const notFound = (open: Part[]): string | null => {
  const rules = open.filter((x) => x.topic !== "money").map((x) => TOPIC[x.topic]);
  const things = [...(open.some((x) => x.topic === "money") ? ["full funding here"] : []), ...(rules.length ? [`their ${listed(rules, "or")} ${rules.length > 1 ? "rules" : "rule"}`] : [])];
  return things.length ? `We haven't found ${listed(things, "or")} yet.` : null;
};

// one or two short sentences: what stands out against it, or what they already meet, and then what's missing
function say(parts: Part[], sel: Selective, phd: boolean, days: number | null): string {
  const by = (s: State, ...order: Topic[]) => parts.filter((x) => x.state === s).sort((a, b) => order.indexOf(a.topic) - order.indexOf(b.topic));
  if (parts.some((x) => x.topic === "grades" && x.state === "tell")) return "Add your grades, and we'll say how likely it is.";
  const short = by("short", "grades", "money", "english", "test"), todo = by("todo", "english", "test"), near = by("near", "money", "grades", "english", "test"), tell = by("tell", "english", "money");
  // full funding nobody has found comes before rules the page leaves out
  const open = by("open", "money", "grades", "english", "test").filter((x) => x.topic !== "money" || x.title === "Full funding");
  const rules = by("met", "grades", "english", "test").filter((x) => x.topic !== "money" && !(x.topic === "test" && !x.title.startsWith("You have"))).map((x) => TOPIC[x.topic]);
  const first = sel === "few" ? "They take few of the people who apply." : short.length ? versus(short.shift()!) : rules.length ? `You meet the ${listed(rules)} ${rules.length > 1 ? "rules" : "rule"}.` : null;
  const soon = days !== null && days >= 0 && days < 30 ? `, and it closes ${days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}` : "";
  const second = [
    ...short.map(versus),
    ...(todo.length ? [`${few(todo.length)} ${todo.length > 1 ? "things are" : "thing is"} missing: ${listed(todo.map((x) => x.title.replace(/^The /, "the ")))}${soon}.`] : []),
    ...near.map(maybe),
    ...tell.map((x) => (x.topic === "english" ? "Tell us how you'll show your English." : "Tell us how you'll pay.")),
    notFound(open),
    // everything is in order, and it still isn't likely: say why
    sel === "strong" ? "Most who get in have very good grades." : phd && sel !== "few" ? "A PhD has only a few places." : null,
  ];
  return [first, ...second].filter((x): x is string => !!x).slice(0, 2).join(" ") || "Nothing stands in the way.";
}

// ---- a balanced list ----

// the order a list is read in: what's likely first, and in each kind what closes soonest. no band yet: last
const ORDER: Record<Band | "none", number> = { likely: 0, possible: 1, ambitious: 2, none: 3 };
export const bandOrder = (a: { band: Band | null; days: number | null }, b: { band: Band | null; days: number | null }): number => {
  const gone = (x: { days: number | null }) => Number(x.days !== null && x.days < 0);
  return gone(a) - gone(b) || ORDER[a.band ?? "none"] - ORDER[b.band ?? "none"] || (a.days ?? 9999) - (b.days ?? 9999);
};

export const countBands = (xs: (Band | null)[]): Counts => ({ likely: xs.filter((b) => b === "likely").length, possible: xs.filter((b) => b === "possible").length, ambitious: xs.filter((b) => b === "ambitious").length });

// what the list is short of, in words. nothing when it's balanced, or too short to say
export function balanceLine(c: Counts): string | null {
  const n = c.likely + c.possible + c.ambitious;
  if (n < 3) return null;
  if (!c.likely) return c.possible ? "No likely ones yet. Add two or three, so you're not waiting on luck." : "All of these are ambitious. Add a few that are likely.";
  if (c.ambitious > (c.likely + c.possible) * 2) return "Most of these are ambitious. Add a few more that are likely.";
  return null;
}

// what to tell the agent that searches: what the list has, and what to look for most
export function shortOf(c: Counts): string {
  const n = c.likely + c.possible + c.ambitious;
  if (!n) return "a third likely, a third possible, a third ambitious.";
  const has = `their list already has ${c.likely} likely, ${c.possible} possible and ${c.ambitious} ambitious.`;
  if (c.likely * 3 < n) return `${has} find mostly likely ones this time, a few possible, and nothing ambitious.`;
  if (c.ambitious * 5 < n) return `${has} a third likely, a third possible, a third ambitious this time.`;
  return `${has} find mostly likely and possible ones, and at most one that's ambitious.`;
}

// from a ranked list, a mix: of every six, two likely, two possible and two ambitious, best first in each. ones we can't
// judge fill what's left, and when a kind runs out the others take its places
export function mix<T>(ranked: T[], band: (x: T) => Band | null, limit: number): T[] {
  const pool: Record<"likely" | "possible" | "ambitious" | "none", T[]> = { likely: [], possible: [], ambitious: [], none: [] };
  for (const x of ranked) pool[band(x) ?? "none"].push(x);
  if (!pool.likely.length && !pool.possible.length && !pool.ambitious.length) return ranked.slice(0, limit);
  const out: T[] = [];
  const turn: (keyof typeof pool)[] = ["likely", "possible", "ambitious"];
  for (let i = 0; out.length < limit && turn.some((k) => pool[k].length); i++) {
    const x = pool[turn[i % 3]].shift();
    if (x !== undefined) out.push(x);
  }
  return [...out, ...pool.none].slice(0, limit);
}
