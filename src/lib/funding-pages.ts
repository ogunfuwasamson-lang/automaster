// the funding catalog's public pages (/funding): the awards that say international students can apply (founder, 7 dec
// 2026: international-eligible only, so every page is one an applicant from abroad can use). Pure: the words and
// numbers each page shows, worked out from a record's own fields. Tested in tests/funding-pages.test.ts.

export interface PublicFunding {
  slug: string;
  name: string;
  category: string | null;
  sponsor: string | null;
  institution: string | null;
  provider_type: string | null;
  host_countries: string[] | null;
  levels: string[] | null;
  deadline: string | null;
  status: string | null;
  amount_min: number | string | null;
  amount_max: number | string | null;
  currency: string | null;
  amount_period: string | null;
  amount_note: string | null;
  full_funding: boolean | null;
  checked_at: string | null;
}

// the same award loaded from two lists (name, giver and official page all the same) has one page: the record with a date
// ahead, then a stated date, then the longer list of levels. Returns each spare record's slug and the slug that stays
export function twins(rows: readonly (PublicFunding & { url?: string | null })[], today: string): Map<string, string> {
  const by = new Map<string, (PublicFunding & { url?: string | null })[]>();
  for (const r of rows) {
    const page = (r.url ?? "").toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[#?].*$/, "").replace(/\/+$/, "");
    if (!page) continue;
    const key = [r.name, r.institution ?? r.sponsor ?? "", page].map((x) => x.toLowerCase().replace(/\s+/g, " ").trim()).join("|");
    by.set(key, [...(by.get(key) ?? []), r]);
  }
  const worth = (r: PublicFunding) => (r.deadline ? (r.deadline >= today ? 200 : 100) : 0) + (r.full_funding ? 20 : 0) + (r.amount_max != null ? 10 : 0) + (r.levels?.length ?? 0);
  const spare = new Map<string, string>();
  for (const group of by.values()) {
    if (group.length < 2) continue;
    const [keep, ...rest] = [...group].sort((a, b) => worth(b) - worth(a) || a.slug.localeCompare(b.slug));
    for (const r of rest) spare.set(r.slug, keep.slug);
  }
  return spare;
}

export const fundingPath = (slug: string) => `/funding/${slug}`;

// a record a public page may show: open to international students, checked (not waiting for a person, not rejected)
// and not discontinued
export function isPublic(r: { slug?: string | null; intl_eligible?: boolean | null; review_state?: string | null; status?: string | null }): boolean {
  return !!r.slug && r.intl_eligible === true && (r.review_state === "auto_verified" || r.review_state === "reviewed") && r.status !== "discontinued";
}

const CATEGORY: Record<string, string> = {
  scholarship: "Scholarship",
  grant: "Grant",
  bursary: "Bursary",
  fellowship: "Fellowship",
  assistantship: "Assistantship",
  studentship: "Studentship",
  tuition_discount: "Tuition discount",
  fee_waiver: "Fee waiver",
  deposit_waiver: "Deposit waiver",
  loan: "Loan",
  apprenticeship: "Apprenticeship",
  research_grant: "Research grant",
  travel_grant: "Travel grant",
  prize: "Prize",
  sponsorship: "Sponsorship",
  work_study: "Work-study",
  other: "Funding",
};
export const categoryText = (c: string | null | undefined) => CATEGORY[c ?? ""] ?? "Funding";

const LEVEL: Record<string, string> = { school: "School", vocational: "Vocational", bachelor: "Bachelor's", master: "Master's", phd: "PhD", postdoc: "Postdoctoral" };
const LEVEL_ORDER = Object.keys(LEVEL);
export function levelText(levels: string[] | null | undefined): string | null {
  const known = [...new Set(levels ?? [])].filter((l) => LEVEL[l]).sort((a, b) => LEVEL_ORDER.indexOf(a) - LEVEL_ORDER.indexOf(b));
  return known.length ? known.map((l) => LEVEL[l]).join(", ") : null;
}

let regionNames: Intl.DisplayNames | null = null;
export function countryName(code: string): string {
  try {
    regionNames ??= new Intl.DisplayNames(["en"], { type: "region" });
    return regionNames.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}
export const countrySlug = (code: string) =>
  countryName(code)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const PERIOD: Record<string, string> = { per_year: " a year", per_semester: " a semester", per_month: " a month", per_week: " a week", per_hour: " an hour", total: " in total" };

function money(n: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
  } catch {
    return `${n.toLocaleString("en")} ${currency}`;
  }
}

// a figure this large is the whole pot a school shares out, not what one student gets: the University of Manitoba's
// awards system lists "$750,000.00" for entrance scholarships worth a few thousand each (audit, dec 2026). Shown as the
// award it would mislead, and we don't know the real share, so the page says to check. In the currencies where a
// year's study costs tens of thousands; a yen or naira figure this size is ordinary
const POT = 200_000;
const POT_CURRENCY = new Set(["USD", "CAD", "GBP", "EUR", "AUD", "NZD", "CHF", "SGD"]);
export const wholePot = (amount: number | string | null | undefined, currency: string | null | undefined) => POT_CURRENCY.has(currency ?? "") && Number(amount ?? 0) >= POT;

// "Up to €10,000 a year", "$5,000 to $8,000", "Full funding", or the page's own words when it gives no figure
export function amountText(r: Pick<PublicFunding, "amount_min" | "amount_max" | "currency" | "amount_period" | "amount_note" | "full_funding">): string | null {
  const lo = r.amount_min == null ? null : Number(r.amount_min);
  const hi = r.amount_max == null ? null : Number(r.amount_max);
  const cur = r.currency && /^[A-Z]{3}$/.test(r.currency) ? r.currency : null;
  if (!r.full_funding && (wholePot(hi, cur) || wholePot(lo, cur))) return null;
  const per = PERIOD[r.amount_period ?? ""] ?? "";
  let figure: string | null = null;
  if (cur && hi != null && Number.isFinite(hi) && hi > 0) {
    if (lo != null && Number.isFinite(lo) && lo > 0 && lo < hi) figure = `${money(lo, cur)} to ${money(hi, cur)}${per}`;
    else if (lo != null && lo === hi) figure = `${money(hi, cur)}${per}`;
    else figure = `Up to ${money(hi, cur)}${per}`;
  } else if (cur && lo != null && Number.isFinite(lo) && lo > 0) {
    figure = `From ${money(lo, cur)}${per}`;
  }
  if (r.full_funding) return figure ? `Full funding (${figure})` : "Full funding";
  if (figure) return figure;
  const note = (r.amount_note ?? "").replace(/\s+/g, " ").trim();
  return note ? (note.length > 90 ? `${note.slice(0, 87).trimEnd()}…` : note) : null;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function dayText(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

// "12 January 2027", "Rolling", "Closed for this round", or null when the page gives no date
export function deadlineText(r: Pick<PublicFunding, "deadline" | "status">, today: string): string | null {
  if (r.deadline) return r.deadline < today && r.status !== "rolling" ? `${dayText(r.deadline)} (passed)` : dayText(r.deadline);
  if (r.status === "rolling") return "Rolling";
  if (r.status === "closed") return "Closed for this round";
  return null;
}

// who may apply, in words: a list of nationalities is a limit however long it is. more than eight used to read
// "International students", as if anyone could (65 awards, dec 2026)
export function whoText(nationalities: string[] | null | undefined): string {
  const from = (nationalities ?? []).map(countryName);
  if (!from.length) return "International students";
  return from.length <= 8 ? `Citizens of ${listText(from)}` : `Citizens of ${from.length} countries, including ${listText(from.slice(0, 5))}`;
}

// the page's title says only what the page has
export function titleFor(r: Pick<PublicFunding, "name" | "amount_min" | "amount_max" | "currency" | "amount_period" | "amount_note" | "full_funding" | "deadline" | "status">, today: string): string {
  const has = [amountText(r) ? "amount" : null, r.deadline && r.deadline >= today ? "deadline" : null, "who can apply"].filter((x): x is string => !!x);
  return `${r.name}: ${listText(has)}`;
}

// the one-line answer at the top of a page, from the record's own fields
export function summaryLine(r: PublicFunding & { nationalities?: string[] | null }): string {
  const what = categoryText(r.category).toLowerCase();
  const who = r.sponsor || r.institution;
  const hosts = (r.host_countries ?? []).map(countryName);
  const level = levelText(r.levels);
  const words = level ? listText(level.split(", ").map((l) => (l === "PhD" ? l : l.toLowerCase()))) : null;
  const parts = [
    `${r.name} is ${/^[aeiou]/i.test(what) ? "an" : "a"} ${what}${who && who !== r.name ? ` from ${who}` : ""}`,
    words ? ` for ${words} students` : "",
    hosts.length ? ` studying in ${listText(hosts)}` : "",
  ];
  const from = (r.nationalities ?? []).map(countryName);
  const open = !from.length ? " It is open to international students." : from.length <= 6 ? ` It is open to applicants from ${listText(from)}.` : ` It is open to applicants from ${from.length} countries, including ${listText(from.slice(0, 4))}.`;
  return `${parts.join("")}.${open}`;
}

export function listText(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

// the upcoming deadlines, soonest first, grouped by month ("2027-01")
export function byMonth<T extends { deadline: string | null }>(rows: T[], today: string, months = 12): { month: string; rows: T[] }[] {
  const [y, m] = today.split("-").map(Number);
  const end = new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 10);
  const due = rows.filter((r) => r.deadline && r.deadline >= today && r.deadline < end).sort((a, b) => a.deadline!.localeCompare(b.deadline!));
  const out: { month: string; rows: T[] }[] = [];
  for (const r of due) {
    const k = r.deadline!.slice(0, 7);
    if (out.at(-1)?.month !== k) out.push({ month: k, rows: [] });
    out.at(-1)!.rows.push(r);
  }
  return out;
}
export const monthText = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

// the requirements a record states, in words (only the ones its page gave)
export function requirementLines(req: Record<string, unknown> | null | undefined): string[] {
  const r = req ?? {};
  const out: string[] = [];
  if (typeof r.place_by === "string") out.push(`Your application for the place itself, by ${dayText(r.place_by)}. The scholarship comes after it`);
  if (typeof r.only_for === "string") out.push(`Only for ${r.only_for}`);
  if (typeof r.age_min === "number" && typeof r.age_max === "number") out.push(`Aged ${r.age_min} to ${r.age_max}`);
  else if (typeof r.age_max === "number") out.push(`Aged ${r.age_max} or under`);
  else if (typeof r.age_min === "number") out.push(`Aged ${r.age_min} or over`);
  if (typeof r.gpa_min === "number") out.push(`A grade point average of at least ${r.gpa_min}`);
  if (typeof r.ielts_min === "number") out.push(`IELTS ${r.ielts_min} or higher`);
  if (typeof r.toefl_min === "number") out.push(`TOEFL ${r.toefl_min} or higher`);
  if (Array.isArray(r.tests) && r.tests.length) out.push(`Tests named: ${listText(r.tests.map(String))}`);
  if (typeof r.work_years_min === "number") out.push(`At least ${r.work_years_min} year${r.work_years_min === 1 ? "" : "s"} of work experience`);
  if (r.need_based === true) out.push("Financial need is considered");
  return out;
}

const COVERS: Record<string, string> = {
  tuition: "Tuition",
  stipend: "A living allowance",
  living: "Living costs",
  travel: "Travel",
  insurance: "Health insurance",
  housing: "Housing",
  family: "Support for family members",
  language_course: "A language course",
  research: "Research costs",
  visa: "Visa costs",
};
export const coverLines = (covers: string[] | null | undefined) => [...new Set(covers ?? [])].map((c) => COVERS[c]).filter(Boolean) as string[];

const MODE: Record<string, string> = {
  direct: "You apply directly to the funder.",
  via_university: "You apply through the university, usually with or after your admission application.",
  nomination: "Candidates are nominated: ask your university or the funder's office how nominations work.",
  automatic: "Admitted students are considered automatically; there is no separate application.",
  via_employer: "You apply through the employer.",
};
export const modeText = (m: string | null | undefined) => MODE[m ?? ""] ?? null;

const PLURAL: Record<string, [string, string]> = {
  scholarship: ["scholarship", "scholarships"],
  grant: ["grant", "grants"],
  bursary: ["bursary", "bursaries"],
  fellowship: ["fellowship", "fellowships"],
  assistantship: ["assistantship", "assistantships"],
  studentship: ["studentship", "studentships"],
  tuition_discount: ["tuition discount", "tuition discounts"],
  fee_waiver: ["fee waiver", "fee waivers"],
  deposit_waiver: ["deposit waiver", "deposit waivers"],
  loan: ["loan", "loans"],
  apprenticeship: ["apprenticeship", "apprenticeships"],
  research_grant: ["research grant", "research grants"],
  travel_grant: ["travel grant", "travel grants"],
  prize: ["prize", "prizes"],
  sponsorship: ["sponsorship", "sponsorships"],
  work_study: ["work-study place", "work-study places"],
  other: ["other award", "other awards"],
};
// "1 bursary", "2,140 scholarships"
export function countText(category: string | null | undefined, n: number): string {
  const [one, many] = PLURAL[category ?? ""] ?? PLURAL.other;
  return `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
}
