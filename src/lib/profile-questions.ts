// the profile's own questions, answered by hand on the profile page: one for every gap lib/profile finds, and for the
// lines beside them. saved with no AI call (api/profile/answers), so a profile can be finished while the agents are
// paused. until dec 2026 the only way to fill a gap was the chat, and for a week the chat couldn't answer.
import { CITIZENSHIPS } from "@/lib/open-scholarships";
import { LEVEL_LABEL, parseNumber, REGIONS, type Profile, type StudyLevel } from "@/lib/profile";
import { sharpenQuestions, type SharpenKey } from "@/lib/sharpen";
import { DEGREES, TERMS } from "@/lib/study-choices";

export interface ProfileQuestion {
  key: string;
  label: string; // the line's name on the profile
  ask: string;
  hint?: string;
  // choice: one of the options. choices: any of them. list: several, typed. school: where they last studied.
  // link: answered on a page of its own
  kind: "choice" | "choices" | "list" | "text" | "long" | "money" | "number" | "school" | "link";
  options?: { value: string; label: string }[]; // for text: suggestions
  other?: boolean; // choices: they can add their own
  none?: string; // list: "nothing" is an answer too, in these words
  max?: number; // the largest number, or the most of a list
  must?: boolean; // the search needs it: it can be changed, not emptied or skipped
  href?: string;
}

const opts = (xs: string[]) => xs.map((x) => ({ value: x, label: x }));
const WORDS = 1200;

export function questionFor(key: string, level: StudyLevel | null): ProfileQuestion | null {
  const ug = level === "undergraduate";
  const degree = level === "phd" ? "PhD" : "degree";
  const tapped = (k: SharpenKey) => {
    const q = sharpenQuestions(level).find((x) => x.key === k)!;
    return { ask: q.ask, hint: q.why, options: q.options };
  };
  const q = ((): Omit<ProfileQuestion, "key"> | null => {
    switch (key) {
      case "goals.study_level":
        return { label: "Applying for", ask: "Which level are you applying for?", kind: "choice", must: true, options: Object.entries(LEVEL_LABEL).map(([value, l]) => ({ value, label: l.charAt(0).toUpperCase() + l.slice(1) })) };
      case "goals.fields":
        return { label: "Fields", ask: ug ? "Which subjects do you want to study?" : "Which fields do you want to study?", hint: "Put a comma between them.", kind: "list", max: 8, must: true };
      case "goals.research_interests":
        return { label: "Research", ask: "What do you want to research?", hint: "Questions, methods, or professors you have in mind. Put a comma between them.", kind: "list", max: 12 };
      case "goals.degree_types":
        return { label: "Degree types", ask: "Which degrees would you consider?", hint: "Pick as many as you like.", kind: "choices", options: opts(DEGREES[level ?? "masters"]), other: true, max: 12 };
      case "goals.target_term":
        return { label: "Start", ask: "When do you want to start?", kind: "choice", options: opts(TERMS) };
      case "goals.short_term_goal":
        return { label: "Right after", ask: `What do you want to do right after your ${degree}?`, hint: "The job or work you have in mind. One or two sentences is enough.", kind: "long" };
      case "goals.long_term_goal":
        return { label: "Long term", ask: "Where do you want to be in ten years?", hint: "One or two sentences is enough.", kind: "long" };
      case "goals.why_masters":
        return { label: "Why this degree", ask: `Why this ${degree}, and why now?`, hint: "A few sentences in your own words. Your essays build on this.", kind: "long" };
      case "goals.gmat_gre_plan":
        return { label: "Admissions tests", kind: "choice", ...tapped("tests") };
      case "english.route":
        return { label: "English proof", kind: "choice", ...tapped("english") };
      case "funding.need":
        return { label: "Need", kind: "choice", ...tapped("funding") };
      case "funding.annual_budget_usd":
        return { label: "Can cover a year", ask: "How much can you cover a year, tuition and living?", hint: "In US dollars. A rough figure is fine.", kind: "money", max: 300_000 };
      case "funding.application_fee_budget_usd":
        return { label: "Fee budget", ask: "How much can you spend on application fees in total?", hint: "In US dollars. Put 0 if you only want schools with no fee, or a fee waiver.", kind: "money", max: 20_000 };
      case "identity.citizenship":
        return { label: "Citizenship", ask: "Which passport do you hold?", hint: "Most scholarships are decided by citizenship.", kind: "text", max: 60, options: opts([...CITIZENSHIPS]) };
      case "preferences.regions":
        return { label: "Regions", ask: "Where do you want to study?", hint: "Pick one or several.", kind: "choices", must: true, options: Object.entries(REGIONS).map(([value, label]) => ({ value, label })), max: 9 };
      case "preferences.locations":
        return { label: "Locations", ask: "Which countries or cities would you like most?", hint: "Put a comma between them.", kind: "list", max: 12, none: "No preference" };
      case "preferences.avoid":
        return { label: "Avoid", ask: "Is there anything to leave out?", hint: "Places, or kinds of course. Put a comma between them.", kind: "list", max: 12, none: "Nothing to avoid" };
      case "preferences.stem_preferred":
        return { label: "STEM preferred", ask: "Do you prefer STEM courses?", hint: "Science, technology, engineering and maths.", kind: "choice", options: [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }] };
      case "preferences.max_applications":
        return { label: "Applications", ask: "How many applications do you want to send?", kind: "number", max: 50 };
      case "recommenders.count_lined_up":
        return { label: "Recommenders", ask: "How many people can write you a recommendation?", hint: "Teachers, supervisors or managers. Add their names under All form details.", kind: "number", max: 10 };
      case "education":
        return { label: "Education", ask: ug ? "Which school did you last go to?" : "Where did you last study?", kind: "school" };
      case "education.grade":
        return { label: "Grade", ask: ug ? "What are your exam results, or predicted grades?" : "What was your degree result?", hint: ug ? undefined : "As it's written: Second Class Upper, or 4.2/5.0.", kind: "text", max: 120 };
      case "stories":
        return { label: "Stories", ask: "Tell us about three moments: something you're proud of, a challenge, a time you led", kind: "link", href: "/profile/chapters/story" };
      default:
        return null;
    }
  })();
  return q && { key, ...q };
}

// what's on the profile now, as the box shows it. null = not answered
export function answerOf(p: Profile, key: string): string | string[] | null {
  const [section, field] = key.split(".") as [keyof Profile, string | undefined];
  if (!field || section === "education") return null;
  const v = (p[section] as Record<string, unknown>)[field];
  if (Array.isArray(v)) return v as string[];
  if (typeof v === "boolean") return v ? "yes" : "no";
  return v === null || v === undefined || v === "" ? null : String(v);
}

type Answered = { profile: Profile; error?: undefined } | { profile?: undefined; error: string };
const text = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const without = (p: Profile, key: string) => ({ ...p, skipped_gaps: p.skipped_gaps.filter((k) => k !== key) });
const put = (p: Profile, key: string, v: unknown): Profile => {
  const [section, field] = key.split(".") as [keyof Profile, string];
  return { ...p, [section]: { ...(p[section] as object), [field]: v } };
};
const sameWords = (a: string, b: string) => a.toLowerCase().replace(/-/g, " ") === b.toLowerCase().replace(/-/g, " ");

// one answer into the profile. an empty one clears the line. pure
export function answer(p: Profile, key: string, value: unknown): Answered {
  const level = p.goals.study_level;
  const q = questionFor(key, level);
  if (!q || q.kind === "link") return { error: "That question isn't one we know. Reload the page and try again." };
  const base = without(p, key);
  if (q.kind === "school") {
    const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
    const part = (k: string, max: number) => text(v[k]).slice(0, max) || null;
    const institution = part("institution", 160);
    if (!institution) return { error: "Write the name of the school or university." };
    const added = { institution, degree: part("degree", 80), field: part("field", 120), country: null, start: null, end: part("end", 20), grade: part("grade", 120), gpa: null, gpa_scale: null };
    return { profile: { ...base, education: [...p.education, added] } };
  }
  if (q.kind === "choices" || q.kind === "list") {
    const given = Array.isArray(value) ? value.map(text) : typeof value === "string" ? value.split(/[,;\n]/).map(text) : [];
    const seen = new Set<string>();
    const list = given.filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).map((x) => x.slice(0, 80));
    if (q.kind === "choices" && !q.other && list.some((x) => !q.options!.some((o) => o.value === x))) return { error: "Pick from the list." };
    if (list.length > q.max!) return { error: `That's a lot. Keep it to ${q.max}.` };
    // an empty list is "no preference" only when they say so: [] where the question allows it, null to clear
    if (!list.length) return q.must ? { error: q.kind === "choices" ? "Pick at least one." : "Write at least one." } : { profile: put(base, key, q.none && Array.isArray(value) ? [] : null) };
    return { profile: put(base, key, list) };
  }
  const said = q.kind === "long" && typeof value === "string" ? value.trim() : text(typeof value === "number" ? String(value) : value);
  if (!said) return q.must ? { error: "Pick one." } : key === "education.grade" ? { error: "Write your result." } : { profile: put(base, key, null) };
  switch (q.kind) {
    case "choice": {
      const o = q.options!.find((x) => x.value === said) ?? q.options!.find((x) => sameWords(x.label, said));
      if (!o) return { error: "Pick one from the list." };
      if (key === "preferences.stem_preferred") return { profile: put(base, key, o.value === "yes") };
      const next = put(base, key, o.value);
      // a new level: the degrees picked for the old one don't carry over
      if (key === "goals.study_level" && o.value !== level && next.goals.degree_types) {
        const kept = next.goals.degree_types.filter((d) => DEGREES[o.value].includes(d));
        return { profile: put(next, "goals.degree_types", kept.length ? kept : null) };
      }
      return { profile: next };
    }
    case "money":
    case "number": {
      const n = parseNumber(said);
      if (n === null) return { error: q.kind === "money" ? "Write a number in US dollars, like 15000." : "Write a number, like 3." };
      if (n > q.max!) return { error: `That's more than we can take. The most is ${q.kind === "money" ? "$" : ""}${q.max!.toLocaleString("en-GB")}.` };
      if (key === "preferences.max_applications" && n < 1) return { error: "Write 1 or more." };
      return { profile: put(base, key, n) };
    }
    case "long":
      return said.length > WORDS ? { error: `That's a little long. Keep it under ${WORDS.toLocaleString("en-GB")} characters.` } : { profile: put(base, key, said) };
    default: {
      const short = said.slice(0, q.max ?? 200);
      if (key !== "education.grade") return { profile: put(base, key, short) };
      if (!p.education.length) return { error: "Add where you studied first." };
      // on the most recent degree, where forms and the fit check read it
      const latest = p.education.reduce((a, e, i) => ((e.end || "9999") > (p.education[a].end || "9999") ? i : a), 0);
      return { profile: { ...base, education: p.education.map((e, i) => (i === latest ? { ...e, grade: short } : e)) } };
    }
  }
}

// "skip this": asked and passed over, so neither the page nor the chat asks again. the line stays open to fill later
export function skip(p: Profile, key: string): Answered {
  const q = questionFor(key, p.goals.study_level);
  if (!q || q.must) return { error: "Your agents need this one to search." };
  return { profile: { ...p, skipped_gaps: [...new Set([...p.skipped_gaps, key])] } };
}
