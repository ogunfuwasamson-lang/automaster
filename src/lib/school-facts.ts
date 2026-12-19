import data from "@/content/us-school-facts.json";
import type { DirSchool } from "@/lib/directory";

// figures for US school pages from IPEDS, the U.S. Department of Education's college survey (scripts/hed/us_school_facts.py).
// only what IPEDS reports for the school: a missing figure is absent, never estimated, and the page leaves its line off.

export type Requirement = "required" | "considered";
export interface SchoolFacts {
  admissions?: {
    rate?: number;
    applied?: number;
    open?: boolean;
    satRW?: [number, number];
    satMath?: [number, number];
    act?: [number, number];
    satSubmitting?: number;
    toefl?: Requirement;
    essay?: Requirement;
    recommendations?: Requirement;
    tests?: Requirement;
    transcript?: Requirement;
  };
  cost?: { tuition?: number; roomBoard?: number; books?: number; total?: number };
  campus?: { housing?: boolean; housingRequired?: boolean };
  students?: { undergrads?: number; international?: number; perTeacher?: number };
  outcomes?: { retention?: number; graduation?: number; graduationYears?: number };
  majors?: { bachelor?: string[]; associate?: string[] };
}

// majors are stored as CIP 2020 codes, with each official title once
type Stored = Omit<SchoolFacts, "majors"> & { majors?: { bachelor?: number[]; associate?: number[] } };
const CIP = data.cip as Record<string, string>;
const SCHOOLS = data.schools as unknown as Record<string, Stored>;
const titles = (codes?: number[]) => codes?.map((c) => CIP[String(c)]).filter(Boolean);
export const FACTS_SOURCE = data.source as { name: string; year: string; requirementsYear: string };

export function schoolFacts(s: Pick<DirSchool, "country" | "registry" | "registryId">): SchoolFacts | null {
  const f = s.country === "US" && s.registry === "ipeds" ? SCHOOLS[s.registryId] : undefined;
  if (!f) return null;
  const { majors, ...rest } = f;
  return majors ? { ...rest, majors: { bachelor: titles(majors.bachelor), associate: titles(majors.associate) } } : rest;
}

export const pct = (v: number) => `${Math.round(v * 100)}%`;
export const usd = (v: number) => `$${v.toLocaleString("en-US")}`;
export const range = ([lo, hi]: [number, number]) => `${lo} to ${hi}`;
export const majorCount = (f: SchoolFacts) => (f.majors?.bachelor?.length ?? 0) + (f.majors?.associate?.length ?? 0);

// the headline figures in a sentence or two, for the short answer
export function factsSentence(name: string, f: SchoolFacts): string | null {
  const out: string[] = [];
  if (f.admissions?.open) out.push(`${name} has open admission.`);
  else if (f.admissions?.rate != null) out.push(`${name} admitted ${pct(f.admissions.rate)} of first-year applicants in fall 2023.`);
  const who = out.length ? "It" : name;
  const size = f.students?.undergrads ? `has ${f.students.undergrads.toLocaleString("en-US")} undergraduates${f.students.international ? `, ${pct(f.students.international)} of them from outside the US` : ""}` : null;
  const cost = f.cost?.total ? `costs about ${usd(f.cost.total)} a year including housing` : f.cost?.tuition ? `charges ${usd(f.cost.tuition)} a year in tuition and fees` : null;
  if (size && cost) out.push(`${who} ${size}, and ${cost} (${FACTS_SOURCE.year}).`);
  else if (size) out.push(`${who} ${size}.`);
  else if (cost) out.push(`${who} ${cost} (${FACTS_SOURCE.year}).`);
  return out.length ? out.join(" ") : null;
}

// questions the figures answer, for the page's faq
export function factsFaq(name: string, f: SchoolFacts): [string, string][] {
  const out: [string, string][] = [];
  const a = f.admissions;
  if (a?.open) out.push([`What is the acceptance rate at ${name}?`, `${name} reports an open admission policy to the U.S. Department of Education: it admits students who meet its basic entry requirements. International applicants may still have English and document requirements.`]);
  else if (a?.rate != null) out.push([`What is the acceptance rate at ${name}?`, `${name} admitted ${pct(a.rate)} of ${a.applied ? a.applied.toLocaleString("en-US") + " " : ""}first-year applicants in fall 2023, according to IPEDS.`]);
  if (a?.toefl) out.push([`Does ${name} require the TOEFL?`, a.toefl === "required" ? `${name} tells the U.S. Department of Education that TOEFL scores are required for admission from applicants whose first language isn't English. Its international admissions page lists any other English tests it accepts and the minimum scores.` : `${name} tells the U.S. Department of Education that it considers TOEFL scores but doesn't require them. Check its international admissions page for the English tests and minimum scores it accepts.`]);
  if (f.cost?.total || f.cost?.tuition)
    out.push([
      `How much does ${name} cost per year?`,
      f.cost.total
        ? `For ${FACTS_SOURCE.year}, ${name} reported tuition and fees of ${usd(f.cost.tuition!)} and a total cost of about ${usd(f.cost.total)} for a student living on campus, including room, board, books and other costs.`
        : `For ${FACTS_SOURCE.year}, ${name} reported tuition and fees of ${usd(f.cost.tuition!)} a year.`,
    ]);
  const n = majorCount(f);
  if (n) out.push([`What majors does ${name} offer?`, `${name} awarded degrees in ${n} fields in ${FACTS_SOURCE.year}, including ${[...(f.majors?.bachelor ?? []), ...(f.majors?.associate ?? [])].slice(0, 4).join(", ")}. The full list is on this page.`]);
  return out;
}
