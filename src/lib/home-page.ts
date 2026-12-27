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

// what one more pack, or Pro, buys, in a sentence that follows "In Nigeria, "
export function moreCredits(p: Pricing): string {
  const apps = (n: number) => `That’s up to ${n} applications.`;
  return p.model === "pack"
    ? `${p.size} more credits cost ${packPrice(p)} and last ${CREDITS.packDays} days. ${apps(Math.floor(p.size / CREDITS.application))}`
    : `Pro is ${dollars(PRO_MONTHLY.amount)} a month for ${CREDITS.pro} credits. ${apps(Math.floor(CREDITS.pro / CREDITS.application))}`;
}

// what students ask most often on WhatsApp and in chat, in their words: the page opens with these, and every question
// in lib/faq sits under "More questions"
export const STUDENT_QUESTIONS: [string, string][] = [
  ["Is it really free?", `Your first application is. You get ${CREDITS.welcome} credits when you join, with no card. An application uses ${CREDITS.application} and checking a programme uses ${CREDITS.check}. After that you buy credits only if you want more. Planning your move after an admission costs nothing.`],
  ["What is a credit?", `A credit pays for a piece of work. Ten pay for a whole application: the essays, the form and the sending. One pays for a programme or scholarship to be checked on its official page, or for a funding request.`],
  ["My GPA is 3.3. Is that bad?", "No. Many programmes accept it, and some big scholarships, like Chevening and the Swedish Institute’s, set no minimum grade of their own. The university still has its own bar. Ivyward checks it against your transcript before you spend time on it."],
  ["Do I need IELTS or the GRE?", "Not always. Many universities accept a letter saying your degree was taught in English, and many master’s don’t ask for the GRE. Ivyward notes each programme’s rule, so you don’t pay for a test nobody wants."],
  ["How will I know if I’ve been selected?", "The university decides and writes to you. If you connect Gmail, Ivyward reads the reply and tells you on WhatsApp or by email, with the date you need to answer by."],
  ["Can I change my field of study?", "Sometimes. Some programmes take graduates from any field and others ask for specific courses. Ivyward compares each one’s entry rules with your transcript and tells you which is which."],
  ["Am I allowed to use AI for my application?", "It depends on the school. Some limit it and some ask you to say so, so check each one’s policy. Ivyward drafts only from facts you gave it. The final words and the signature are yours."],
  ["I already have an admission. Can you still help?", "Yes. Upload the letter. Ivyward checks it, adds the school, and starts on funding, your visa steps and your travel."],
];

export function homeFaq(p: Pricing): { featured: [string, string][]; more: [string, string][] } {
  return { featured: STUDENT_QUESTIONS, more: FAQ.map(([q, a]) => [q, q === "How much does Ivyward cost?" ? costAnswer(p) : a]) };
}
