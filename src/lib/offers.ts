// comparing the offers an applicant holds, before they accept one: what each costs them a year after aid, over the
// whole programme, when they must reply, and what the country allows (work, the visa). facts only, never a push:
// the choice is theirs (lib/policy decide.offer). pure, so it's tested.
import { destinationFor, roughUsd, type Destination } from "@/lib/destinations";

export type Offer = {
  id: string;
  school: string;
  programme: string;
  country: string | null;
  city: string | null;
  status: string; // admitted | accepted | declined
  verified: boolean; // backed by the school's email or the letter
  aidUsd: number; // a year
  tuitionUsd: number | null; // a year
  livingUsd: number | null; // a year, from the school's own figure when the agents found one
  months: number | null; // programme length
  acceptBy: string | null; // YYYY-MM-DD
  startDate: string | null;
  usBlocked: boolean; // new US student visas suspended for their nationality
};

export type OfferRow = Offer & {
  dest: Destination;
  years: number;
  living: number | null; // a year: the school's figure, else twelve months at the government's rate
  livingSource: "school" | "government" | null;
  netYearUsd: number | null; // tuition + living - aid, a year; null until both are known
  totalUsd: number | null; // over the programme
  replyDays: number | null; // days left to reply
  flags: string[];
};

const days = (from: string, to: string) => Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
export const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

export function offerRow(o: Offer, today: string): OfferRow {
  const dest = destinationFor(o.country, o.city || o.school);
  const years = Math.max(1, Math.round(((o.months ?? 12) / 12) * 2) / 2);
  const gov = dest.living ? roughUsd(dest.living.year, dest.living.currency) : null;
  const living = o.livingUsd ?? gov;
  const livingSource = o.livingUsd != null ? "school" : gov != null ? "government" : null;
  // both or nothing: with the tuition left out, a year at $30,000 read as $6,600, "your first year is covered" followed from
  // it, and that school was named the cheapest (rehearsal, 2 jan 2027)
  const netYearUsd = o.tuitionUsd == null || living == null ? null : Math.max(0, o.tuitionUsd + living - o.aidUsd);
  const replyDays = o.acceptBy && o.status === "admitted" ? days(today, o.acceptBy) : null;
  const flags: string[] = [];
  if (o.usBlocked && dest.key === "us") flags.push("New US student visas are suspended for your nationality");
  if (!o.verified && o.status === "admitted") flags.push("Not confirmed yet: upload the letter or connect your email");
  if (replyDays != null && replyDays >= 0 && replyDays <= 7) flags.push(replyDays === 0 ? "Reply due today" : `Reply due in ${replyDays} day${replyDays === 1 ? "" : "s"}`);
  if (replyDays != null && replyDays < 0) flags.push("The reply date has passed: check with the school");
  if (o.tuitionUsd == null) flags.push("Tuition still being checked");
  if (living == null) flags.push("Living costs still being checked");
  return { ...o, dest, years, living, livingSource, netYearUsd, totalUsd: netYearUsd == null ? null : Math.round(netYearUsd * years), replyDays, flags };
}

// the offers side by side, most affordable first (unknown costs last), and one plain sentence on what stands out
export function compareOffers(offers: Offer[], today: string): { rows: OfferRow[]; cheapest: string | null; line: string } {
  const rows = offers.filter((o) => o.status === "admitted" || o.status === "accepted").map((o) => offerRow(o, today));
  rows.sort((a, b) => (a.totalUsd ?? Infinity) - (b.totalUsd ?? Infinity) || (a.acceptBy ?? "9999").localeCompare(b.acceptBy ?? "9999"));
  const could = rows.filter((r) => !(r.usBlocked && r.dest.key === "us")), priced = could.filter((r) => r.totalUsd != null);
  // the least of all of them is only known once each has a cost
  const all = priced.length === could.length, cheapest = all && priced.length > 1 ? priced[0] : null;
  const soonest = rows.filter((r) => r.replyDays != null && r.replyDays >= 0).sort((a, b) => a.replyDays! - b.replyDays!)[0];
  const parts: string[] = [];
  const low = priced[0];
  if (low && priced.length > 1) parts.push(`${all ? "" : "Of those priced so far, "}${short(low.school)} costs you the least: about ${usd(low.netYearUsd!)} a year after aid.`);
  else if (low) parts.push(`${short(low.school)}: about ${usd(low.netYearUsd!)} a year after aid.`);
  if (soonest) parts.push(`${short(soonest.school)} needs your reply ${soonest.replyDays === 0 ? "today" : `in ${soonest.replyDays} day${soonest.replyDays === 1 ? "" : "s"}`}.`);
  return { rows, cheapest: cheapest?.id ?? null, line: parts.join(" ") };
}

export const short = (school: string) => school.split(",")[0].replace(/\s*\([^)]*\)/g, "").trim();

// what's still to find each year: the net cost, less what the applicant can cover (their budget) and what sponsors
// pledged (a pledge is for the whole programme, spread over its years). null while the costs aren't known
export function fundingGap(o: { netYearUsd: number | null; budgetUsd: number | null; pledgesUsd: number; years: number }): number | null {
  if (o.netYearUsd == null) return null;
  const perYear = o.pledgesUsd / Math.max(1, o.years);
  return Math.max(0, Math.round(o.netYearUsd - (o.budgetUsd ?? 0) - perYear));
}
