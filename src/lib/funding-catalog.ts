// matching a student to the funding catalog (founder, 5 dec 2026): the verified records scripts/funding collected
// (migration 0042) come first, before any live web search. the filters are the hard rules (who may apply, the level,
// where they want to study, still open); the score orders what's left (full funding, money, a scholarship meant for
// their country, their field, a deadline they can still meet). awards a university gives its own students are offered
// only for the universities on the student's list. the pure parts are exported for tests.
import { COMMONWEALTH_ELIGIBLE, ORIGINS } from "@/content/countries";
import { wholePot } from "@/lib/funding-pages";
import { fieldScore } from "@/lib/match-rules";
import { searchFields } from "@/lib/profile";

export type Level = "master" | "phd" | "bachelor";
export type Fit = "strong" | "possible" | "long_shot";

// where each region on the profile sends a student: the catalog's host countries (ISO 3166-1 alpha-2)
export const REGION_HOSTS: Record<string, string[]> = {
  us: ["US"],
  canada: ["CA"],
  uk: ["GB"],
  europe: ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "CH", "NO", "IS"],
  asia: ["JP", "KR", "CN", "SG", "HK", "MO", "MY", "TW", "TH", "IN", "ID", "PH", "VN", "BN", "KH", "PK", "BD", "LK", "NP", "MN", "KZ", "UZ"],
  australia_nz: ["AU", "NZ"],
  middle_east: ["AE", "SA", "QA", "TR", "IL", "JO", "KW", "OM", "BH", "LB", "IQ"],
  // every country there: full scholarships at makerere (uganda) and beirut reached nobody while a list named only the usual few
  africa: ["DZ", "AO", "BJ", "BW", "BF", "BI", "CV", "CM", "CF", "TD", "KM", "CG", "CD", "CI", "DJ", "EG", "GQ", "ER", "SZ", "ET", "GA", "GM", "GH", "GN", "GW", "KE", "LS", "LR", "LY", "MG", "MW", "ML", "MR", "MU", "MA", "MZ",
    "NA", "NE", "NG", "RW", "ST", "SN", "SC", "SL", "SO", "ZA", "SS", "SD", "TZ", "TG", "TN", "UG", "ZM", "ZW"],
  latin_america: ["MX", "BR", "AR", "CL", "CO", "PE", "UY", "CR", "EC", "PA", "DO", "CU", "JM", "TT", "BB"],
};

// the catalog's subject groups (ISCED-F broad fields), from the words a student uses for their field
const FIELD_RX: Record<string, RegExp> = {
  education: /\b(education|teach(er|ing)|pedagog)/i,
  arts_humanities: /\b(arts?|humanities|history|philosophy|literature|languages?|music|theat(re|er)|design|architecture|film|linguistics)\b/i,
  social_sciences: /\b(social|economics?|psycholog|politic|sociolog|journalism|communications?|international relations|anthropolog|geograph|criminolog|public policy|development studies)/i,
  business_law: /\b(business|management|commerce|accounting|finance|marketing|law|legal|mba|entrepreneurship|supply chain|human resource)/i,
  natural_sciences: /\b(physics|chemistry|biolog|mathemat|statistics|environment|geolog|earth science|astronomy|ecology|science)/i,
  ict: /\b(computer|computing|software|data|information (technology|systems)|cyber|artificial intelligence|machine learning|ai)\b/i,
  engineering: /\b(engineering|mechatronics|manufacturing|construction)/i,
  agriculture: /\b(agricultur|forestry|fisher|veterinar|food science|agronom|aquaculture)/i,
  health: /\b(health|medic|nursing|pharmac|dental|dentistry|clinical|biomedical|epidemiolog|nutrition)/i,
  services: /\b(hospitality|tourism|sport|transport|social work|logistics|aviation)/i,
};

const LEVELS: Record<string, Level> = { masters: "master", phd: "phd", undergraduate: "bachelor" };

export function isoOf(country: string | null | undefined): string | null {
  if (!country) return null;
  const c = country.trim().toLowerCase();
  if (/^[a-z]{2}$/.test(c)) return c.toUpperCase();
  const hit = ORIGINS.find((o) => o.name.toLowerCase() === c || o.demonym.toLowerCase() === c || o.slug === c.replace(/\s+/g, "-"));
  return hit?.iso ?? null;
}

export function fieldsOf(words: string[] | null | undefined): string[] {
  const text = (words ?? []).join(" ; ");
  return Object.entries(FIELD_RX)
    .filter(([, rx]) => rx.test(text))
    .map(([k]) => k);
}

export interface Wants {
  citizenship: string[]; // ISO codes of every passport
  level: Level;
  hosts: string[]; // empty = anywhere
  fields: string[];
  subjects?: string[]; // the same, in the student's own words
  schools: string[]; // names of the universities on the student's list, lower case
  languages?: string[]; // besides english, lower case, when they've said so
  workYears?: number | null; // paid work since their first job, from the CV; null when we don't know
  today: string; // YYYY-MM-DD
}

// years with a job on them, counting each month once however many jobs it held. null when no job has dates
export function yearsWorked(work: { start?: string | null; end?: string | null }[] | null | undefined, today: string): number | null {
  const month = (s: string | null | undefined, last: boolean): number | null => {
    const m = /(?:19|20)\d{2}/.exec(s ?? "");
    if (!m) return null;
    const rest = /(?:19|20)\d{2}[-/](\d{1,2})/.exec(s!)?.[1];
    return Number(m[0]) * 12 + (rest ? Math.min(12, Math.max(1, Number(rest))) - 1 : last ? 11 : 0);
  };
  const now = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1;
  const months = new Set<number>();
  for (const w of work ?? []) {
    const a = month(w.start, false);
    if (a === null) continue;
    const b = w.end && !/present|current|now|date/i.test(w.end) ? (month(w.end, true) ?? a) : now;
    for (let i = a; i <= Math.min(b, now) && i - a < 720; i++) months.add(i);
  }
  return months.size ? Math.round((months.size / 12) * 10) / 10 : null;
}

// no field named: their latest degree's subject counts, as it does for programmes (lib/profile searchFields)
export function wantsOf(
  p: {
    identity: { citizenship: string | null; other_citizenship?: string | null };
    goals: { study_level: string | null; fields: string[] | null };
    preferences: { regions: string[] | null };
    education?: { field?: string | null; end?: string | null }[] | null;
    work?: { start?: string | null; end?: string | null }[] | null;
    skills?: string[] | null;
  },
  schools: string[] = [],
  today = new Date().toISOString().slice(0, 10),
): Wants {
  const citizenship = [isoOf(p.identity.citizenship), isoOf(p.identity.other_citizenship ?? null)].filter((x): x is string => !!x);
  const hosts = [...new Set((p.preferences.regions ?? []).flatMap((r) => REGION_HOSTS[r] ?? []))];
  return { citizenship, level: LEVELS[p.goals.study_level ?? "masters"] ?? "master", hosts, fields: fieldsOf(searchFields(p)), subjects: searchFields(p) ?? [], schools: schools.map((s) => s.toLowerCase()), languages: ["french", "german", "spanish", "arabic"].filter((x) => (p.skills ?? []).some((s) => s.toLowerCase().includes(x))), workYears: yearsWorked(p.work, today), today };
}

export interface CatalogRow {
  id: string;
  name: string;
  sponsor: string | null;
  category: string | null;
  provider_type: string | null;
  institution: string | null;
  amount_max: number | null;
  amount_usd: number | null;
  amount_period?: string | null;
  application_mode?: string | null;
  currency: string | null;
  full_funding: boolean | null;
  deadline: string | null;
  status: string | null;
  host_countries: string[];
  levels: string[];
  fields: string[];
  nationalities: string[];
  nationalities_excluded: string[];
  intl_eligible: boolean | null;
  domestic_only: boolean | null;
  requirements?: Record<string, unknown> | null;
  details: Record<string, unknown> | null;
}

const num = (x: unknown) => (typeof x === "number" && x > 0 ? x : null);
const FULL_YEAR = 1_800; // hours of full-time work in a year
const workAsked = (r: Pick<CatalogRow, "requirements">) => num(r.requirements?.work_years_min) ?? (num(r.requirements?.work_hours_min) ? num(r.requirements?.work_hours_min)! / FULL_YEAR : null);
// what an award asks for that we can't tick off for the student, in words: work already done, an age limit (never the
// number: it's often a different one for each level)
export function asksFor(r: Pick<CatalogRow, "requirements">, w: Pick<Wants, "workYears">): string | null {
  const [work, years, hours, age] = [workAsked(r), num(r.requirements?.work_years_min), num(r.requirements?.work_hours_min), num(r.requirements?.age_max)];
  const amount = years ? `${years} year${years === 1 ? "" : "s"}` : `${hours?.toLocaleString("en-US")} hours`;
  const out = [work && (w.workYears ?? 0) < work ? `at least ${amount} of work experience` : "", age ? "an age limit you'll need to check" : ""].filter(Boolean);
  return out.length ? out.join(" and ") : null;
}
// what it's for, when that's narrower than a level and a field: "programmes with a thesis". it can't be ticked off for them
// "40% off tuition", for an award stated that way
// a lower fee that comes with the passport: anyone from a listed country who gets a place has it ("no tuition")
export const paysOnly = (r: Pick<CatalogRow, "details">): string | null => (typeof r.details?.pays === "string" && r.details.pays ? r.details.pays : null);
// something about applying that only holds for a while (a college's aid form is switched off), and the last day to say it
export function headsUp(r: Pick<CatalogRow, "details">, today: string): string | null {
  const h = r.details?.heads_up as { text?: unknown; until?: unknown } | null | undefined;
  return typeof h?.text === "string" && typeof h.until === "string" && today <= h.until ? h.text : null;
}
export const percentOff = (r: Pick<CatalogRow, "details">): number | null => (typeof r.details?.percent_off === "number" ? r.details.percent_off : null);
export const onlyFor = (r: Pick<CatalogRow, "requirements">): string | null => (typeof r.requirements?.only_for === "string" ? r.requirements.only_for : null);
// the last day to apply for the place itself, when the award wants that first and its own form closes later: sweden's
// scholarships close from february to april, and are only for people who applied for the master's by 15 january
export const placeBy = (r: Pick<CatalogRow, "requirements">): string | null => (typeof r.requirements?.place_by === "string" && /^\d{4}-\d\d-\d\d$/.test(r.requirements.place_by) ? r.requirements.place_by : null);

// the hard rules a row must pass for this student (the database query applies most of them; this repeats them all,
// so a row is never offered on the strength of a loose query)
// the award is at a university on their list
const listed = (r: CatalogRow, w: Wants) => {
  const inst = (r.institution ?? r.sponsor ?? "").toLowerCase();
  return !!inst && w.schools.some((s) => s && (inst.includes(s) || s.includes(inst)));
};

export function eligible(r: CatalogRow, w: Wants): boolean {
  if (r.details && r.details.closed_to_new_applicants) return false;
  if (r.status === "closed" || r.status === "discontinued") return false;
  if (r.deadline && r.deadline < w.today) return false;
  const place = placeBy(r);
  if (place && place < w.today && !listed(r, w)) return false; // too late to start on it: only for someone who already applied there
  const home = r.host_countries.some((h) => w.citizenship.includes(h));
  if ((r.domestic_only || r.intl_eligible === false) && !home) return false;
  if (r.nationalities.length && !r.nationalities.some((n) => w.citizenship.includes(n))) return false;
  if (r.nationalities_excluded.some((n) => w.citizenship.includes(n)) && !w.citizenship.some((c) => !r.nationalities_excluded.includes(c))) return false;
  if (r.levels.length && !r.levels.includes(w.level)) return false;
  if (w.hosts.length && r.host_countries.length && !r.host_countries.some((h) => w.hosts.includes(h))) return false;
  // a university's own awards (open to its students, international or not unstated) only for universities on the list
  if (r.provider_type === "university" && r.intl_eligible !== true && !listed(r, w)) return false;
  return true;
}

// an award can be open to someone and still not belong on their list unasked: who it's for is often only in its name.
// these stay in the library for a search or a person to find, and never go on a list by themselves (28 dec 2026: a fund
// for refugees, "GREAT Scholarship 2027 - Spain" and funds for people already living in Japan were about to go on
// hundreds of lists)
const NOT_A_SCHOLARSHIP = new Set(["loan", "apprenticeship", "prize", "travel_grant", "other"]);
// groups the profile doesn't record
const GROUP = /\b(refugees?|asylum|displaced|humanitarian scholarship|indigenous|aboriginal|torres strait|first nations|m[āa]ori|pasifika|disabilit(y|ies)|veterans?|wom[ae]n|girls|sports?|sporting|athletes?|rural|boarding|alumn[ia]e?|alumnus|onshore|current students?|equity|inclusion|autism|carers?|first in family|hardship)\b/i;
// a stay, a course or a job, not a degree: a term abroad, a summer school, a placement, a researcher's visit
const NOT_A_DEGREE = /\b(exchange|mobility|traineeships?|internships?|summer (schools?|courses?)|short courses?|start-?up|residential fellowships?|study visits?|research (stays?|visits?)|travel(ling)?|accommodation|camp|cotutelle|teaching assistants?|flta|paired early|humboldt research|postdoc\w*|study in canada scholarships|stipendium for students|foundation (year|academic|studies)|pathway|pre-?sessional|general english|academic english|ielts|school leavers?|piano|cello|violin|choral|music award|theology)\b/i;
// only for people already studying in that country (the german talent foundations; the japanese ones are marked below)
const LOCAL = /studienwerk|cusanuswerk|federal training assistance|deutschlandstipendium|german academic scholarship foundation|hanns seidel|foundation of german business/i;
const RESEARCH = /\b(research training program|a?g?rtp|hdr|higher degrees? by research|graduate research|research (stipend|student|scholar|degree|award)s?|phd|ph\.d|doctoral|doctorate)\b/i;
const AWARD = /scholar|studentships?(?!:| in | on )|award|fellow|bursar|stipend|grant|prize|discount|waiver|reduction|fund|program|excellence|assistan|erasmus mundus|master/i;
const NAMELESS = /^((a|the|general|merit|academic|international|scholarship|charitable) )*(foundation|trust|association|scholarships?( programs?)?)$/i;
// one master's programme's own scholarship, or one named degree's: only for someone in that subject
const ONE_COURSE = /erasmus mundus|\b(master|bachelor|doctor)(['’]?s)?( degree)? (of|in)\b/i;
const NAMED_LEVEL: [RegExp, Level][] = [
  [/\b(undergraduate|bachelor)/i, "bachelor"],
  [/\b(masters?|mba|llm|postgraduate)\b/i, "master"],
  [/\b(phd|doctoral|doctorate|postgraduate research)\b/i, "phd"],
];
const SOUTH_ASIA = ["IN", "PK", "BD", "NP", "LK", "BT", "MV", "AF"];
const ASEAN = ["BN", "KH", "ID", "LA", "MY", "MM", "PH", "SG", "TH", "TL", "VN"];
const from = (region: string) => ORIGINS.filter((o) => o.region === region).map((o) => o.iso);
const NAMED_PLACE: [RegExp, string[]][] = [
  [/\bafricans?\b|\bafrica\b/i, from("Africa")],
  [/\bsouth asian?\b/i, SOUTH_ASIA],
  [/\basean\b|\bsouth[- ]?east asian?\b/i, ASEAN],
  [/(?<!south |east )\basian?\b(?! pacific|-pacific)/i, from("Asia")],
  [/\blatin americans?\b|\blatin america\b/i, from("Latin America")],
  [/\bmiddle east(ern)?\b/i, from("Middle East")],
  [/\bcommonwealth\b/i, ORIGINS.filter((o) => COMMONWEALTH_ELIGIBLE.has(o.name)).map((o) => o.iso)],
  [/\beu(ropean union)?\b|\beuropeans\b/i, from("Europe")],
  [/\bpacific island/i, from("Oceania")],
];
const word = (w: string) => new RegExp(`(?<![\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}])`, "u");
const PEOPLES = ORIGINS.map((o) => ({ iso: o.iso, rx: [word(o.name), word(o.demonym)] }));

// an award's name without the name of whoever gives it ("University of Georgia" isn't about Georgians)
const bareName = (r: Pick<CatalogRow, "name" | "institution" | "sponsor">) => [r.institution, r.sponsor].reduce<string>((n, own) => (own ? n.replaceAll(own, " ") : n), r.name);

// the people an award's name says it's for, when its record doesn't list them: null when the name says nothing
export function namedPeople(r: Pick<CatalogRow, "name" | "institution" | "sponsor" | "host_countries">): string[] | null {
  const name = bareName(r);
  const out = new Set<string>();
  for (const p of PEOPLES) if (!r.host_countries.includes(p.iso) && p.rx.some((x) => x.test(name))) out.add(p.iso);
  for (const [rx, isos] of NAMED_PLACE) if (rx.test(name)) for (const i of isos) out.add(i);
  return out.size ? [...out] : null;
}

export function belongs(r: CatalogRow, w: Wants): boolean {
  if (r.category && NOT_A_SCHOLARSHIP.has(r.category)) return false;
  if (r.details?.pamphlet_no) return false; // the japanese list for students who already live there
  const erasmus = /erasmus mundus/i.test(r.name);
  if (NAMELESS.test(r.name.trim()) || LOCAL.test(r.name) || (!erasmus && (GROUP.test(r.name) || NOT_A_DEGREE.test(r.name)))) return false;
  if (r.requirements?.personal === true) return false; // the same, for one whose name doesn't show it: its record says so
  // one course's award, or one department's: their own subject has to be among its words, not just the same broad field
  if (typeof r.requirements?.course === "string" && !r.requirements.course.split(",").some((c) => fieldScore(c, w.subjects) >= 40)) return false;
  const org = r.details?.organisation_type; // australia's own list holds schools and training colleges too
  if (typeof org === "string" && !/universit|higher education/i.test(org)) return false;
  const enrolled = r.details?.enrolment_status; // "Future UQ student, Current UQ student"
  if (typeof enrolled === "string" && !/future/i.test(enrolled)) return false;
  // small and paid once, or paid we don't know how: not worth a place on a short list
  if (!r.full_funding && !r.amount_period?.startsWith("per_") && r.amount_usd !== null && r.amount_usd < 2_000) return false;
  if (!r.levels.length) {
    const named = NAMED_LEVEL.filter(([rx]) => rx.test(r.name)).map(([, l]) => l);
    if (named.length && !named.includes(w.level)) return false;
  }
  if (r.provider_type === "university" || r.provider_type === "foundation") {
    const people = r.nationalities.length ? null : namedPeople(r);
    if (people && !people.some((p) => w.citizenship.includes(p))) return false;
    const about = r.fields.length || erasmus ? [] : fieldsOf([bareName(r)]);
    if (about.length && !about.some((f) => w.fields.includes(f))) return false;
  }
  // most courses there aren't in english, and nothing says they speak the language
  if (typeof r.details?.taught_in === "string" && !w.languages?.includes(r.details.taught_in.toLowerCase())) return false;
  // DAAD pays for these at universities in africa, whatever the record's host says
  if (/in-country|in-region/i.test(r.name) && w.hosts.length && !w.hosts.some((h) => REGION_HOSTS.africa.includes(h))) return false;
  if (w.level !== "phd") {
    // "MSc and PhD students in biology" is for a master's student too
    if (RESEARCH.test(r.name) && !/\b(master|m\.?a?sc\b)/i.test(r.name)) return false;
    // australian universities pay a yearly living stipend to research students only
    if (r.provider_type === "university" && r.levels.includes("phd") && r.host_countries.includes("AU") && r.amount_period?.startsWith("per_") && (r.amount_usd ?? 0) >= 15_000) return false;
  }
  // their CV is on file and shows they haven't worked long enough for it
  const work = workAsked(r);
  if (work && typeof w.workYears === "number" && w.workYears + 1 < work) return false;
  // meant for certain subjects, and not (as far as we know) theirs
  if (r.fields.length && !r.fields.includes("any") && !r.fields.some((f) => w.fields.includes(f))) return false;
  // one course's scholarship, or a research project listed under its title. not asked of an award read on its own page: its
  // record says who it's for (fields, course), and it can be called "Graduate Support Scheme"
  if (r.details?.open_call !== true && (ONE_COURSE.test(r.name) || !AWARD.test(r.name)) && fieldScore(r.name, w.subjects) < 40) return false;
  // erasmus mundus programmes are taught at universities in europe; their records can't name one host country
  if (erasmus && !r.host_countries.length && w.hosts.length && !w.hosts.some((h) => REGION_HOSTS.europe.includes(h))) return false;
  return true;
}

// how good a match it is, and why, in words the student can read
export function scoreMatch(r: CatalogRow, w: Wants): { score: number; fit: Fit; why: string } {
  let score = 0;
  const why: string[] = [];
  if (r.full_funding) {
    score += 4;
    why.push("fully funded");
  } else if (paysOnly(r)) {
    score += 3.5;
    why.push(`you'd pay ${paysOnly(r)}`);
  } else if (percentOff(r) === 100) {
    // the whole fee, and sometimes an allowance beside it: worth more than the allowance alone would say
    score += 3.5;
    why.push("can pay the whole tuition fee");
  } else if (r.amount_usd && !wholePot(r.amount_usd, "USD")) {
    score += r.amount_usd >= 20_000 ? 3 : r.amount_usd >= 5_000 ? 2 : 1;
    // amount_usd is a year's worth when the award is paid by the month, term or year; otherwise it's the whole of it
    const yearly = !!r.amount_period?.startsWith("per_");
    why.push(`${yearly ? "" : "worth "}about $${(Math.round(r.amount_usd / 100) * 100).toLocaleString("en-US")}${yearly ? " a year" : ""}`);
  } else if (percentOff(r)) {
    const off = percentOff(r)!;
    score += off >= 50 ? 3 : off >= 25 ? 2 : 1;
    why.push(`up to ${off}% off tuition`);
  }
  if (r.nationalities.length && r.nationalities.some((n) => w.citizenship.includes(n))) {
    score += 2;
    why.push("meant for applicants from your country");
  }
  const fieldHit = r.fields.includes("any") || r.fields.some((f) => w.fields.includes(f));
  if (r.fields.length && fieldHit) {
    score += 1;
    if (!r.fields.includes("any")) why.push("in your field");
  } else if (r.fields.length && w.fields.length) {
    score -= 2;
  }
  if (r.host_countries.some((h) => w.hosts.includes(h))) score += 1;
  if (r.provider_type === "university" && listed(r, w)) {
    score += 1;
    why.push(`at ${r.institution ?? r.sponsor}, on your list`);
  }
  if (r.status === "open" && r.deadline) {
    score += 1;
    why.push(`open now, closes ${r.deadline}`);
  } else if (r.status === "upcoming") {
    why.push("opens soon");
  } else if (r.status === "rolling") {
    why.push(r.application_mode === "automatic" ? "decided from your application for a place" : "applications any time");
  }
  const place = placeBy(r);
  if (place) why.push(place >= w.today ? `apply for the place itself by ${place} first` : `only if you applied for the place by ${place}`);
  // it wants years of work, and nothing on file says they have them: behind the ones that don't ask
  const needs = asksFor(r, w);
  if (needs) why.push(`has ${needs}`.replace("has at least", "asks for at least"));
  const work = workAsked(r);
  if (work && (w.workYears ?? 0) < work) score -= 2;
  // the same for one that's only for some programmes: behind the ones we know fit
  const only = onlyFor(r);
  if (only) {
    score -= 1;
    why.push(`only for ${only}`);
  }
  const fit: Fit = score >= 6 ? "strong" : score >= 3 ? "possible" : "long_shot";
  return { score, fit, why: why.join("; ") || "matches your citizenship, level and destination" };
}

export const CATALOG_COLUMNS =
  "id, name, sponsor, category, provider_type, institution, amount_max, amount_usd, amount_period, currency, full_funding, deadline, status, application_mode, host_countries, levels, fields, nationalities, nationalities_excluded, intl_eligible, domestic_only, requirements, details";
