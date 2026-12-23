import { DETAIL_GROUPS } from "@/lib/portal-fields";
import type { FillSheet } from "@/lib/fillsheet";

// what a school's form is filled from, named and grouped the way a person would read it: shown before signing, and kept
// as the record afterwards. pure. the sheet also holds the same facts cut up for forms (birth month, dialling code):
// those are left out, so each answer is here once
export type Answer = {
  key: string;
  label: string;
  value: string;
  href: string | null; // where they change it. null: it comes from the application itself
  look: boolean; // the agents worked this one out: worth reading before signing
};
export type AnswerGroup = { id: "you" | "studies" | "work" | "money" | "people" | "asked"; title: string; rows: Answer[] };

const PROFILE = "/profile?tab=details";
const EXPERIENCE = "/profile?tab=experience"; // degrees, tests and jobs
// key, what it's called, whether the agents worked it out rather than being told
const YOU: [string, string, boolean?][] = [
  ["first_name", "First name"],
  ["middle_name", "Middle name"],
  ["last_name", "Last name"],
  ["date_of_birth", "Date of birth"],
  ["gender", "Gender"],
  ["citizenship", "Citizenship"],
  ["country_of_birth", "Country of birth"],
  ["country_of_residence", "Lives in"],
  ["email", "Email"],
  ["phone", "Phone"],
];
const PLAN: [string, string, boolean?][] = [
  ["entry_term", "Starting"],
  ["study_mode", "How you'll study"],
  ["visa_required", "Needs a visa", true],
  ["immigration_status", "Will study on", true],
  ["english_route", "English"],
  ["english_evidence", "Studied in English", true],
];
const TESTS: [string, string][] = [["ielts", "IELTS"], ["toefl", "TOEFL"], ["duolingo", "Duolingo"], ["pte", "PTE"], ["gre", "GRE"], ["gmat", "GMAT"], ["sat", "SAT"], ["act", "ACT"]];
const SKIP = new Set(["address_line1", "address_line2", "city", "state", "postal_code", "country", "email", "phone", "date_of_birth", "gender", "country_of_birth", "legal_first_name", "legal_middle_name", "legal_last_name", "preferred_name", "study_mode"]);
const HOME: Record<string, AnswerGroup["id"]> = { contact: "you", address: "you", citizenship: "you", languages: "studies", study_plans: "studies", school_record: "studies", money: "money", support: "you" };

export function answersOf(sheet: Pick<FillSheet, "fields" | "answers">): AnswerGroup[] {
  const f = sheet.fields;
  const groups: Record<AnswerGroup["id"], Answer[]> = { you: [], studies: [], work: [], money: [], people: [], asked: [] };
  const add = (to: AnswerGroup["id"], key: string, label: string, value: string | null | undefined, href: string | null = PROFILE, look = false) => {
    if (value?.trim()) groups[to].push({ key, label, value: value.trim(), href, look });
  };
  for (const [k, label] of YOU) add("you", k, label, f[k]);
  add("you", "address", "Address", ["address_line1", "address_line2", "city", "state", "postal_code", "country"].map((k) => f[k]).filter(Boolean).join(", "));

  for (const [k, label, look] of PLAN) add("studies", k, label, f[k], k === "entry_term" ? "/profile" : PROFILE, look);
  for (let n = 1; n <= 6; n++) {
    const where = f[`edu${n}_institution`];
    if (!where) continue;
    const what = [f[`edu${n}_degree`], f[`edu${n}_major`]].filter(Boolean).join(", ");
    const grade = f[`edu${n}_grade`] || (f[`edu${n}_gpa`] ? `${f[`edu${n}_gpa`]}${f[`edu${n}_gpa_scale`] ? ` out of ${f[`edu${n}_gpa_scale`]}` : ""}` : "");
    add("studies", `edu${n}`, n === 1 ? "Most recent degree" : "Before that", [what, where, years(f, `edu${n}`)].filter(Boolean).join(", "), EXPERIENCE);
    add("studies", `edu${n}_grade`, `Result at ${where}`, grade, EXPERIENCE);
  }
  for (const [k, label] of TESTS) add("studies", `${k}_score`, label, [f[`${k}_score`], f[`${k}_date`]].filter(Boolean).join(", "), EXPERIENCE);

  add("work", "years_of_experience", "Years of full-time work", f.years_of_experience, EXPERIENCE, true);
  for (let n = 1; n <= 6; n++) {
    const where = f[`work${n}_employer`];
    if (where) add("work", `work${n}`, f[`work${n}_title`] || "Job", [where, years(f, `work${n}`)].filter(Boolean).join(", "), EXPERIENCE);
  }

  for (const g of DETAIL_GROUPS) {
    const to = HOME[g.id];
    if (!to) continue; // the story is what the essays are written from: it isn't sent as an answer
    for (const d of g.fields) if (!SKIP.has(d.key)) add(to, d.key, d.label, f[d.key], PROFILE, d.key === "funds_available");
  }
  for (let n = 1; n <= 4; n++) if (f[`rec${n}_name`]) add("people", `rec${n}`, f[`rec${n}_relationship`] || "Referee", [f[`rec${n}_name`], f[`rec${n}_title`], f[`rec${n}_organization`]].filter(Boolean).join(", "), "/profile?tab=details");
  for (const a of sheet.answers ?? []) add("asked", a.key, a.question, f[a.key], "/profile?tab=details");

  const TITLE: Record<AnswerGroup["id"], string> = { you: "About you", studies: "Your studies", work: "Work", money: "Paying for it", people: "Your referees", asked: "Questions you answered" };
  return (Object.keys(groups) as AnswerGroup["id"][]).filter((id) => groups[id].length).map((id) => ({ id, title: TITLE[id], rows: groups[id] }));
}

function years(f: Record<string, string>, k: string): string {
  const from = f[`${k}_start_year`];
  const to = f[`${k}_end_year`] || (f[`${k}_current`] === "yes" || f[`${k}_in_progress`] === "Yes" ? "now" : "");
  return from && to && from !== to ? `${from} to ${to}` : to === "now" ? "" : to || from || "";
}

// the ones to read before signing, three at most: a list of forty is a list nobody reads
export const lookAgain = (groups: AnswerGroup[]) => groups.flatMap((g) => g.rows).filter((r) => r.look).slice(0, 3);
export const countAnswers = (groups: AnswerGroup[]) => groups.reduce((n, g) => n + g.rows.length, 0);
