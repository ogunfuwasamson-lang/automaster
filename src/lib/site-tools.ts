// the sums behind the public site's small tools: what a season of applying takes, the scholarship calendar, the move
// planner and the price receipt. pure, so the pages and the tests agree. examples only: the app works out the real ones
import { CREDITS } from "@/lib/credit-prices";
import { PACK_PRICE, PRO_MONTHLY, type Pricing } from "@/lib/geo-pricing";

const DAY = 86_400_000;
export const shiftDay = (iso: string, days: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);
export const dayText = (iso: string, o: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...o }).replace(/\bSept\b/, "Sep");
export const grouped = (n: number) => Math.round(n).toLocaleString("en-US");

// ---------- the library, in round numbers ----------

// what a visitor can find on /programmes, rounded well down so it stays true between counts: 7,133 programmes at 550
// schools in 54 countries on 27 dec 2026 (the database holds more, but the public lists leave out duplicates, online
// courses and entries without a clear name). fees: 1,164 programmes publish one and the middle one is $118
export const LIBRARY = { programmes: 7000, universities: 500, countries: 50, feeCount: 1164, middleFee: 118 } as const;

// what applying to a number of schools takes, and what Ivyward does about each part
export function loadRows(schools: number): [string, string, string][] {
  return [
    [String(schools), "application forms", "Filled in for you"],
    [String(schools), "different essays", "Drafted from your own stories"],
    [String(schools * 2), "reference letters", "Requested for you"],
    [String(schools), "closing dates", "Kept on one calendar"],
    [`$${grouped(schools * LIBRARY.middleFee)}`, "in application fees", "Waivers asked for first"],
  ];
}

// ---------- when the big scholarships usually take applications ----------

// the usual window of each profile in src/content, as months of the year (0 = 1 January, 11.5 = mid-December). a window
// that runs into the next year ends above 12. from content/scholarship-calendar and each profile's own dates: re-check
// them together
export const WINDOWS: Record<string, [number, number][]> = {
  "gates-cambridge": [[8, 12.2]],
  clarendon: [[11, 12.9]],
  "eiffel-excellence": [[10, 12.2]],
  "erasmus-mundus": [[9, 13.9]],
  "mastercard-foundation": [[10, 14.9]],
  "stipendium-hungaricum": [[11.3, 12.5]],
  "swedish-institute-global-professionals": [[11.6, 13.85]],
  "chinese-government-scholarship": [[0, 3.9]],
  "turkiye-burslari": [[0.3, 1.7]],
  "joint-japan-world-bank": [[0.6, 1.9], [2.95, 4.7]],
  "global-korea-scholarship": [[1, 2.9]],
  "fulbright-foreign-student": [[1, 9.9]],
  mext: [[3, 4.9]],
  rhodes: [[6, 9.9]],
  "knight-hennessy": [[6.5, 9.2]],
  "commonwealth-masters": [[7, 9.65]],
  daad: [[7, 9.9]],
  chevening: [[7.1, 9.2]],
  "lester-b-pearson": [[8.5, 10.2]],
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export type Bar = { from: number; to: number; now: boolean }; // months from the start of this month, 0 to 12

// the twelve months from this one, and where today falls in them
export function calendarMonths(today: string): { months: string[]; now: number } {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;
  const inMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return {
    months: Array.from({ length: 12 }, (_, i) => `${MONTHS[(m + i) % 12]}${i === 0 || (m + i) % 12 === 0 ? ` ${y + Math.floor((m + i) / 12)}` : ""}`),
    now: (Number(today.slice(8, 10)) - 1) / inMonth,
  };
}

// one scholarship's windows inside those twelve months; what has already finished this month is left out
export function windowBars(slug: string, today: string): Bar[] {
  const m = Number(today.slice(5, 7)) - 1;
  const { now } = calendarMonths(today);
  return (WINDOWS[slug] ?? [])
    .flatMap(([a, b]) => [-12, 0, 12].map((year) => ({ from: a + year - m, to: b + year - m })))
    .filter((w) => w.to > now && w.from < 12)
    .map((w) => ({ from: Math.max(0, w.from), to: Math.min(12, w.to), now: w.from <= now && w.to >= now }))
    .filter((w) => w.to - w.from > 0.05)
    .sort((x, y) => x.from - y.from);
}

// ---------- the move, worked back from the first day ----------

export type Trip = { name: string; city: string; air: string; visaDoc: string; visaUrl: string; living: string | null; wait: number; processing: number };
export type TripStep = { date: string; who: "you" | "ivy" | "sch" | "emb"; what: string; key?: boolean; href?: string };
export type TripPlan = { apply: string; appointment: string; decision: string; land: string; first: string; left: number; state: "late" | "soon" | "fine"; steps: TripStep[] };

const SETTLE: Record<string, string> = {
  "United Kingdom": "Register with a doctor",
  "United States": "Check in with the international office",
  Canada: "Get your Social Insurance Number",
  Germany: "Register your address",
  Australia: "Get your Tax File Number",
  France: "Validate your visa online",
  Ireland: "Register with immigration",
  Netherlands: "Register with the city",
};

// land three days before the first day, the visa decided a month before that, then the usual weeks for a decision and
// for an appointment
export function tripPlan(t: Trip, first: string, today: string): TripPlan | null {
  if (!/^\d{4}-\d\d-\d\d$/.test(first) || Number.isNaN(Date.parse(first))) return null;
  const land = shiftDay(first, -3);
  const decision = shiftDay(land, -30);
  const appointment = shiftDay(decision, -t.processing * 7);
  const apply = shiftDay(appointment, -t.wait * 7);
  const us = t.name === "United States";
  const steps: TripStep[] = [
    { date: shiftDay(apply, -35), who: "you", what: "Compare your offers and accept one" },
    { date: shiftDay(apply, -33), who: "ivy", what: "Ask the school for more aid, and to defer the deposit" },
    { date: shiftDay(apply, -28), who: "you", what: "Check your passport lasts the whole course" },
    { date: shiftDay(apply, -21), who: "you", what: "Ask for a room on campus" },
    { date: shiftDay(apply, -14), who: "ivy", what: "Look for scholarships only admitted students can get" },
    { date: shiftDay(apply, -7), who: "sch", what: `Send your ${t.visaDoc.split(" (")[0]}` },
    { date: shiftDay(apply, -7), who: "you", what: t.living ? `Have proof of funds: ${t.living} for living costs` : "Have proof of funds for the amount on your I-20" },
    ...(us ? [{ date: shiftDay(apply, -2), who: "you" as const, what: "Pay the SEVIS fee and fill in the DS-160 form" }] : []),
    { date: apply, who: "you", what: "Apply for the visa on the official page", key: true, href: t.visaUrl },
    { date: shiftDay(apply, 4), who: "ivy", what: "Set up interview practice, and check your answers" },
    { date: appointment, who: "you", what: us ? "Go to your visa interview" : "Go to your visa appointment" },
    { date: shiftDay(appointment, 14), who: "ivy", what: "Write to people who might help with the cost" },
    { date: decision, who: "emb", what: "Decide on your visa", key: true },
    { date: shiftDay(decision, 3), who: "you", what: "Book the flight" },
    { date: shiftDay(land, -21), who: "ivy", what: "Find your first nights near campus" },
    { date: shiftDay(first, -14), who: "you", what: "Pay tuition on the school’s own page" },
    { date: shiftDay(land, -14), who: "ivy", what: `Bring you a guide to ${t.city}` },
    { date: shiftDay(land, -7), who: "you", what: "Plan your arrival: airport pickup, a local SIM" },
    { date: land, who: "you", what: `Land in ${t.city}`, key: true },
    { date: first, who: "you", what: "First day", key: true },
    { date: shiftDay(first, 7), who: "you", what: SETTLE[t.name] ?? "Check in with the international office" },
    { date: shiftDay(first, 14), who: "ivy", what: "Suggest career fairs and student groups" },
  ];
  return {
    apply,
    appointment,
    decision,
    land,
    first,
    left: Math.round((Date.parse(first) - Date.parse(today)) / DAY),
    state: apply < today ? "late" : apply < shiftDay(today, 21) ? "soon" : "fine",
    steps: steps.sort((a, b) => a.date.localeCompare(b.date)),
  };
}

// ---------- the price receipt ----------

export type ReceiptLine = { label: string; value: string; tone?: "free" | "sum" };
export type Receipt = { lines: ReceiptLine[]; note: string };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// what a season would come to, for one country's price (lib/geo-pricing)
export function receiptFor(p: Pricing, want: { apps: number; checks: number; requests: number }): Receipt {
  const need = want.apps * CREDITS.application + want.checks * CREDITS.check + want.requests * CREDITS.request;
  const free = Math.min(CREDITS.welcome, need);
  const buy = need - free;
  const pack = p.model === "pack";
  const size = pack ? p.size : CREDITS.pro;
  const times = Math.ceil(buy / size);
  const amount = pack ? Number(p.amount) : Number(PRO_MONTHLY.amount);
  const symbol = pack ? (PACK_PRICE[p.currency]?.symbol ?? "$") : "$";
  const show = (x: number) => `${symbol}${x % 1 ? x.toFixed(2) : grouped(x)}`;
  const lines: ReceiptLine[] = [{ label: `${plural(want.apps, "application")}, written and sent`, value: String(want.apps * CREDITS.application) }];
  if (want.checks) lines.push({ label: `${want.checks} checked`, value: String(want.checks * CREDITS.check) });
  if (want.requests) lines.push({ label: plural(want.requests, "funding request"), value: String(want.requests * CREDITS.request) });
  lines.push({ label: "Planning your move after an admission", value: "0" }, { label: "Free when you join", value: `−${free}`, tone: "free" }, { label: "Credits to buy", value: String(buy) });
  if (times) lines.push({ label: pack ? `${plural(times, "pack")} of ${size} credits` : `${plural(times, "month")} of Pro, ${size} credits a month`, value: `${show(amount)}${times > 1 ? " each" : ""}` });
  lines.push({ label: "Total", value: times ? show(times * amount) : "Free", tone: "sum" });
  return {
    lines,
    note: `${pack ? `Each pack lasts ${CREDITS.packDays} days. No subscription. The price follows the exchange rate.` : "Pro renews each month until you cancel."} Schools’ own application fees aren’t included. Ivyward asks for a waiver on each one.`,
  };
}

// the planner opens on the next September start that still leaves time for a visa: 7 September this year until the end
// of March, then next year's
export const nextStart = (today: string) => `${Number(today.slice(0, 4)) + (today.slice(5) > "03-31" ? 1 : 0)}-09-07`;
