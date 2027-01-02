// the money of a move in one place (redesign, 4 dec 2026): what the first year costs and who covers it, what's due
// and when (the deposit, housing, the visa's fees, the flight, tuition, living costs), and the proof of funds the visa
// asks for. an amount the agents don't know yet says where to find it instead of guessing. pure, so it's tested.
import { destinationFor, ownRule, roughUsd } from "@/lib/destinations";
import type { MovePlan } from "@/lib/move-plan";

export type MoneyRow = { key: string; date: string | null; what: string; note: string; amount: string; done: boolean };
export type MoneyView = {
  year: { tuition: number | null; living: number | null; total: number | null; aid: number; budget: number; pledges: number; gap: number | null };
  rows: MoneyRow[];
  proof: string | null;
};

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const money = (amount: number, currency: string) => (currency.toUpperCase() === "USD" ? usd(amount) : `${currency.toUpperCase()} ${Math.round(amount).toLocaleString("en-US")}`);
const SYMBOL: Record<string, string> = { "£": "GBP", "€": "EUR", $: "USD", US$: "USD", A$: "AUD", C$: "CAD", CA$: "CAD", NZ$: "NZD", "₦": "NGN", "¥": "CNY" };

// "CAD 150", "150 CAD", "£524", "US$185", "AUD 2,000": the amount and its currency
export function parseMoney(s: string | null | undefined): { amount: number; currency: string } | null {
  const t = (s ?? "").replace(/,/g, "").trim(); // a fee noted without its amount
  let m = /\b([A-Z]{3})\s?(\d+(?:\.\d+)?)/.exec(t);
  if (m) return { currency: m[1], amount: Number(m[2]) };
  m = /(\d+(?:\.\d+)?)\s?([A-Z]{3})\b/.exec(t);
  if (m) return { currency: m[2], amount: Number(m[1]) };
  m = /(US\$|CA\$|NZ\$|A\$|C\$|£|€|\$|₦|¥)\s?(\d+(?:\.\d+)?)/.exec(t);
  if (m) return { currency: SYMBOL[m[1]], amount: Number(m[2]) };
  return null;
}

export function moneyView(i: {
  plan: MovePlan;
  country: string | null;
  city: string;
  tuitionUsd: number | null;
  livingUsd: number | null;
  aidUsd: number;
  budgetUsd: number | null;
  pledgesUsd: number;
  years: number | null;
  gapUsd: number | null;
  depositUsd: number | null;
  waiverAsked: boolean;
  visaFees: { what: string; amount: string }[];
  cheapestFlight: { price: number; currency: string } | null;
}): MoneyView {
  const task = (k: string) => i.plan.tasks.find((t) => t.key === k);
  const rows: MoneyRow[] = [];

  const deposit = task("fees.deposit");
  if (deposit) rows.push({ key: "deposit", date: deposit.due, what: "Deposit to hold your place", note: i.waiverAsked ? "Only if the school asks for one. Your agents asked to waive or defer it." : deposit.theirs ? "Only if the school asks for one." : "Only if the school asks for one. Its letter gives the day; this is when to have it ready.", amount: i.depositUsd ? usd(i.depositUsd) : "On your offer", done: deposit.state === "done" });

  const housing = task("travel.housing");
  if (housing?.due) rows.push({ key: "housing", date: housing.due, what: "School housing application", note: housing.theirs ? "Any fee or deposit is on the school's housing page." : "The day it closes, and any fee, are on the school's housing page.", amount: "On the housing page", done: housing.state === "done" });

  // the visa's fees, added up by currency, with a rough dollar figure
  const apply = task("visa.apply") ?? task("visa.form") ?? task("visa.fee");
  const fees = i.visaFees.map((f) => ({ ...f, parsed: parseMoney(f.amount) }));
  const byCurrency = new Map<string, number>();
  for (const f of fees) if (f.parsed) byCurrency.set(f.parsed.currency, (byCurrency.get(f.parsed.currency) ?? 0) + f.parsed.amount);
  const sums = [...byCurrency];
  const rough = sums.length && sums.every(([c]) => c === "USD" || roughUsd(1000, c) != null) ? sums.reduce((s, [c, a]) => s + (c === "USD" ? a : ((roughUsd(a * 100, c) ?? 0) / 100)), 0) : null;
  const word = i.plan.visa.word;
  rows.push({
    key: "visa",
    date: apply?.due ?? i.plan.visa.applyBy,
    what: `The ${word}'s fees`,
    note: fees.length ? `${fees.map((f) => `${f.what} ${f.amount}`).join(", ")}${rough != null && !(sums.length === 1 && sums[0][0] === "USD") ? `, about ${usd(rough < 1000 ? Math.round(rough / 10) * 10 : Math.round(rough / 50) * 50)}` : ""}. Paid on the government's own site.` : "Your agents read the fees on the official pages.",
    amount: sums.length ? sums.map(([c, a]) => money(a, c)).join(" + ") : "Being checked",
    done: apply?.state === "done",
  });

  const flight = task("travel.flight");
  if (flight) rows.push({ key: "flight", date: flight.due, what: "Your flight", note: flight.title === "Book a changeable fare" ? "A fare you can change. Your agents watch prices every day." : "Your agents watch prices every day.", amount: i.cheapestFlight ? `about ${money(i.cheapestFlight.price, i.cheapestFlight.currency)}` : "Being checked", done: flight.state === "done" });

  const tuition = task("fees.tuition");
  if (tuition) rows.push({ key: "tuition", date: tuition.due, what: "Tuition", note: i.tuitionUsd != null && i.aidUsd ? `${usd(i.tuitionUsd)} less ${usd(i.aidUsd)} aid, paid on the school's own page, by the day it gives.` : "Paid on the school's own page, by the day it gives. Keep every receipt.", amount: i.tuitionUsd != null ? `${usd(Math.max(0, i.tuitionUsd - i.aidUsd))} a year` : "On the school's page", done: tuition.state === "done" });

  rows.push({ key: "living", date: i.plan.arriveBy, what: "Living costs start", note: `Rent, food and transit in ${i.city}.`, amount: i.livingUsd ? `about ${usd(i.livingUsd / 12)} a month` : "Being checked", done: false });

  rows.sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));

  const d = destinationFor(i.country, i.city);
  const own = ownRule(d, i.city);
  const proof = own
    ? `Proof of funds isn't a payment: for the ${word}, ${d.name} wants to see your first year's tuition plus money to live on. ${own}: your agents read it on the official page.`
    : d.living
    ? `Proof of funds isn't a payment: for the ${word}, ${d.name} wants to see your first year's tuition plus ${money(d.living.amount, d.living.currency)} to live on (${d.living.note}). Your agents list what counts as proof.`
    : d.key === "us"
      ? `Proof of funds isn't a payment: the school asks for it before it issues your ${d.visaDoc}, usually your first year's costs.`
      : null;

  const total = i.tuitionUsd != null && i.livingUsd != null ? i.tuitionUsd + i.livingUsd : null;
  const pledges = i.years ? i.pledgesUsd / i.years : i.pledgesUsd;
  return { year: { tuition: i.tuitionUsd, living: i.livingUsd, total, aid: i.aidUsd, budget: i.budgetUsd ?? 0, pledges, gap: i.gapUsd }, rows, proof };
}
