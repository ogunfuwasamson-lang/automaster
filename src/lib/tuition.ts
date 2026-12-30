// what a programme's stored fee is: a year, or the whole programme. programs.tuition_usd holds both. fees read from
// university pages are mostly a year's; Australia's register gives the whole course, DAAD's list adds up the semesters,
// and Aalto and KTH publish a total. every screen used to call all of them "a year", so a four-year Australian PhD at
// $96,088 showed as $96,088 a year instead of about $24,000 (about 3,500 programmes, found 22 dec 2026). the words saved
// with each fee say which it is; where they don't, nothing is claimed. pure, so it's tested.

export type FeeRow = {
  tuition_usd?: number | null;
  duration_months?: number | null;
  funding_signals?: { summary?: string | null; tuition_basis?: string | null } | null;
};
export type Tuition = {
  usd: number; // as stored
  per: "year" | "programme" | "unknown";
  yearUsd: number | null; // what one year costs, when that can be told
};

const YEARLY = /about \$[\d,]+ a year\b|\ba year for (international|overseas) students\b/i;
const WHOLE = /\bfor the whole (course|programme|program)\b|about \$[\d,]+ (in )?total\b|\bfull (programme|program) fee\b|per semester \(DAAD\b/i;

export function tuitionOf(p: FeeRow): Tuition | null {
  const usd = p.tuition_usd;
  if (typeof usd !== "number" || !Number.isFinite(usd) || usd <= 0) return null;
  // a year read as a price ("2027: EUR 13,400" once saved $2,027)
  if (Number.isInteger(usd) && usd >= 2024 && usd <= 2032) return null;
  const words = p.funding_signals?.summary ?? "";
  const basis = p.funding_signals?.tuition_basis ?? null;
  const months = p.duration_months && p.duration_months > 0 ? p.duration_months : null;
  if (basis === "a_year" || (!basis && YEARLY.test(words))) return { usd, per: "year", yearUsd: usd };
  if (months && months <= 12) return { usd, per: "programme", yearUsd: usd };
  if (basis === "whole_programme" || (!basis && WHOLE.test(words))) return { usd, per: "programme", yearUsd: months ? Math.round(usd / (months / 12) / 100) * 100 : null };
  return { usd, per: "unknown", yearUsd: null };
}

// germany's public universities: the DAAD's list says "No tuition fees (a semester contribution for services still applies)"
export const tuitionFree = (p: Pick<FeeRow, "funding_signals">): boolean => /^No tuition fees\b/i.test(p.funding_signals?.summary ?? "");

const money = (n: number) => `$${(n >= 1000 ? Math.round(n / 100) * 100 : Math.round(n)).toLocaleString("en-US")}`;

// "about $24,000 a year ($96,100 for the whole programme)"
export function tuitionText(p: FeeRow): string | null {
  if (tuitionFree(p)) return "none to pay, only a contribution each semester";
  const t = tuitionOf(p);
  if (!t) return null;
  if (t.per === "year") return `about ${money(t.usd)} a year`;
  if (t.per === "unknown") return `about ${money(t.usd)}; check whether that's a year or the whole programme`;
  return t.yearUsd && t.yearUsd !== t.usd ? `about ${money(t.yearUsd)} a year (${money(t.usd)} for the whole programme)` : `about ${money(t.usd)} for the whole programme`;
}

// a price in the words of a university page: the first number that isn't a year
export function feeNumber(s: string): number | null {
  const all = (s.replace(/\b20\d\d\s*[/–-]\s*\d{2,4}\b/g, " ").replace(/(\d)[,\s](?=\d{3}\b)/g, "$1").match(/\d+(\.\d+)?/g) ?? []).map(Number);
  const pick = all.find((n) => !(Number.isInteger(n) && n >= 2020 && n <= 2035)) ?? null;
  return pick == null ? null : Math.round(pick);
}
