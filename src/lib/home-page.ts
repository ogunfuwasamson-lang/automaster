// the homepage's prices and questions, for where the visitor is (lib/geo-pricing): everyone sees the free card and
// one paid card, never a list of prices. pure, so the page, its structured data and the tests agree.
import { CREDITS } from "@/lib/credit-prices";
import { FAQ } from "@/lib/faq";
import { PACK_PRICE, PRO_MONTHLY, packPrice, type Pricing } from "@/lib/geo-pricing";

export type PaidCard = { title: string; price: string; per: string; items: string[]; note: string; cta: string };
export type HomePrices = { free: string; paid: PaidCard; where: string | null };

// what the agents do once you pay, the same on every paid card
export const PAID_ITEMS = ["Essays drafted and fact-checked", "Application forms filled in and submitted", "Fee waivers and funding chased"];

// what each thing costs in credits, for the card beside the prices
export const CREDIT_ROWS: [string, string][] = [
  ["An application, written and submitted", String(CREDITS.application)],
  ["Checking a programme or scholarship", String(CREDITS.check)],
  ["A funding request", String(CREDITS.request)],
  ["Planning your move after an admission", "Free"],
];

// "NG" -> "Nigeria"; nothing for a missing or odd code
export function countryName(code: string | null | undefined): string | null {
  if (!code || !/^[a-z]{2}$/i.test(code)) return null;
  try {
    const name = new Intl.DisplayNames(["en"], { type: "region" }).of(code.toUpperCase());
    return name && name !== code.toUpperCase() ? name : null;
  } catch {
    return null;
  }
}

const dollars = (amount: string) => `$${Number(amount).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

export function homePrices(p: Pricing, country: string | null | undefined): HomePrices {
  const where = countryName(country);
  if (p.model === "pack") {
    const symbol = PACK_PRICE[p.currency]?.symbol ?? "$";
    const checks = 10;
    const apps = Math.max(0, Math.floor((p.size - checks * CREDITS.check) / CREDITS.application));
    return {
      free: `${symbol}0`,
      where,
      paid: {
        title: `${p.size} credits`,
        price: packPrice(p),
        per: `for ${CREDITS.packDays} days`,
        items: [...PAID_ITEMS, `${apps} applications and ${checks} checks`],
        note: "No subscription.",
        cta: "Start free",
      },
    };
  }
  return {
    free: "$0",
    where,
    paid: {
      title: "Pro",
      price: dollars(PRO_MONTHLY.amount),
      per: "a month",
      items: [...PAID_ITEMS, `${CREDITS.pro} credits a month`],
      note: "Cancel any time.",
      cta: "Start free, upgrade later",
    },
  };
}

// the cost question, answered with the visitor's own price
export function costAnswer(p: Pricing): string {
  const then =
    p.model === "pack"
      ? `After that, ${packPrice(p)} buys ${p.size} credits that last ${CREDITS.packDays} days, with no subscription.`
      : `After that, Pro is ${dollars(PRO_MONTHLY.amount)} a month for ${CREDITS.pro} credits a month; cancel any time.`;
  return (
    `Starting is free: every new account gets ${CREDITS.welcome} credits, enough for a first application. ${then} ` +
    `An application uses ${CREDITS.application} credits; checking a programme or scholarship, ${CREDITS.check}; a funding request, ${CREDITS.request}. ` +
    `Invite a friend: when they finish setup, you both get ${CREDITS.invite}. Planning your move after an admission costs nothing, and application fees go to schools directly.`
  );
}

// the questions the page opens with; the rest of lib/faq sits under "More questions"
export const FEATURED_QUESTIONS = [
  "What is Ivyward?",
  "Can it apply for scholarships too?",
  "Can Ivyward get my application fees waived?",
  "Does Ivyward help after I'm admitted?",
  "How much does Ivyward cost?",
  "Is it allowed to use AI on university applications?",
];

export function homeFaq(p: Pricing): { featured: [string, string][]; more: [string, string][] } {
  const answer = (q: string, a: string): [string, string] => [q, q === "How much does Ivyward cost?" ? costAnswer(p) : a];
  const featured = FEATURED_QUESTIONS.map((q) => FAQ.find(([x]) => x === q)).filter((x): x is [string, string] => !!x).map(([q, a]) => answer(q, a));
  const more = FAQ.filter(([q]) => !FEATURED_QUESTIONS.includes(q)).map(([q, a]) => answer(q, a));
  return { featured, more };
}
