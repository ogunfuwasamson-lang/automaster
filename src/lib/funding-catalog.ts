// matching a student to the funding catalog (founder, 5 dec 2026): the verified records scripts/funding collected
// (migration 0042) come first, before any live web search. the filters are the hard rules (who may apply, the level,
// where they want to study, still open); the score orders what's left (full funding, money, a scholarship meant for
// their country, their field, a deadline they can still meet). awards a university gives its own students are offered
// only for the universities on the student's list. the pure parts are exported for tests.
import { ORIGINS } from "@/content/countries";
import { wholePot } from "@/lib/funding-pages";
import { searchFields } from "@/lib/profile";

export type Level = "master" | "phd" | "bachelor";
export type Fit = "strong" | "possible" | "long_shot";

// where each region on the profile sends a student: the catalog's host countries (ISO 3166-1 alpha-2)
export const REGION_HOSTS: Record<string, string[]> = {
  us: ["US"],
  canada: ["CA"],
  uk: ["GB"],
  europe: ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "CH", "NO", "IS"],
  asia: ["JP", "KR", "CN", "SG", "HK", "MY", "TW", "TH", "IN", "ID", "PH", "VN"],
  australia_nz: ["AU", "NZ"],
  middle_east: ["AE", "SA", "QA", "TR", "IL", "JO", "KW", "OM", "BH"],
  africa: ["ZA", "EG", "MA", "RW", "GH", "KE", "NG", "MU", "BW", "TN"],
  latin_america: ["MX", "BR", "AR", "CL", "CO", "PE", "UY", "CR"],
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
  schools: string[]; // names of the universities on the student's list, lower case
  today: string; // YYYY-MM-DD
}

// no field named: their latest degree's subject counts, as it does for programmes (lib/profile searchFields)
export function wantsOf(
  p: {
    identity: { citizenship: string | null; other_citizenship?: string | null };
    goals: { study_level: string | null; fields: string[] | null };
    preferences: { regions: string[] | null };
    education?: { field?: string | null; end?: string | null }[] | null;
  },
  schools: string[] = [],
  today = new Date().toISOString().slice(0, 10),
): Wants {
  const citizenship = [isoOf(p.identity.citizenship), isoOf(p.identity.other_citizenship ?? null)].filter((x): x is string => !!x);
  const hosts = [...new Set((p.preferences.regions ?? []).flatMap((r) => REGION_HOSTS[r] ?? []))];
  return { citizenship, level: LEVELS[p.goals.study_level ?? "masters"] ?? "master", hosts, fields: fieldsOf(searchFields(p)), schools: schools.map((s) => s.toLowerCase()), today };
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
  details: Record<string, unknown> | null;
}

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

// how good a match it is, and why, in words the student can read
export function scoreMatch(r: CatalogRow, w: Wants): { score: number; fit: Fit; why: string } {
  let score = 0;
  const why: string[] = [];
  if (r.full_funding) {
    score += 4;
    why.push("fully funded");
  } else if (r.amount_usd && !wholePot(r.amount_usd, "USD")) {
    score += r.amount_usd >= 20_000 ? 3 : r.amount_usd >= 5_000 ? 2 : 1;
    // amount_usd is a year's worth when the award is paid by the month, term or year; otherwise it's the whole of it
    const yearly = !!r.amount_period?.startsWith("per_");
    why.push(`${yearly ? "" : "worth "}about $${(Math.round(r.amount_usd / 100) * 100).toLocaleString("en-US")}${yearly ? " a year" : ""}`);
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
    why.push("applications any time");
  }
  const fit: Fit = score >= 6 ? "strong" : score >= 3 ? "possible" : "long_shot";
  return { score, fit, why: why.join("; ") || "matches your citizenship, level and destination" };
}

export const CATALOG_COLUMNS =
  "id, name, sponsor, category, provider_type, institution, amount_max, amount_usd, amount_period, currency, full_funding, deadline, status, host_countries, levels, fields, nationalities, nationalities_excluded, intl_eligible, domestic_only, details";
