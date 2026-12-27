import type { Metadata } from "next";
import { headers } from "next/headers";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { BreadcrumbJsonLd, SiteJsonLd } from "@/components/seo/json-ld";
import { Answers, Closing, SiteMark } from "@/components/site/bits";
import { PriceReceipt } from "@/components/site/pricing-live";
import { GUIDES } from "@/content";
import { requireUser } from "@/lib/supabase/server";
import { pricingFor } from "@/lib/geo-pricing";
import { submissionAmounts } from "@/lib/fx";
import { countryFrom } from "@/lib/setup-steps";
import { countryName } from "@/lib/home-page";
import { CREDITS } from "@/lib/credit-prices";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Start free with 25 credits, enough for your first application. An application uses 10. ₦10,000 buys 60 in Africa; Pro is $20 a month for 160 elsewhere.",
  alternates: { canonical: "/pricing" },
};

// one country for each currency a pack is sold in (lib/geo-pricing), one for the rest of Africa, and everywhere else
const PLACES: [string, string][] = [["Nigeria", "NG"], ["Ghana", "GH"], ["Kenya", "KE"], ["Uganda", "UG"], ["Tanzania", "TZ"], ["Rwanda", "RW"], ["Zambia", "ZM"], ["Malawi", "MW"], ["Senegal", "SN"], ["Cameroon", "CM"], ["Ethiopia", "ET"]];

const PAYING: [string, string][] = [
  ["Do I need a card to start?", `No. You get ${CREDITS.welcome} credits when you join, enough for a first application.`],
  ["What if a school waives its fee?", "You pay the school nothing. Your credits only pay for the work on the application."],
  ["Do credits expire?", `A pack of ${CREDITS.pack} lasts ${CREDITS.packDays} days. Pro adds ${CREDITS.pro} every month until you cancel. The credits you get for joining and for inviting a friend don’t expire.`],
  ["Why does the price depend on my country?", "So it’s fair where you live. In African countries you buy a small pack when you need it, instead of a monthly plan."],
  ["What if I’m not admitted?", "The university decides, so we can’t promise a place and credits aren’t refunded for a no. Your profile and essays stay, ready for the next school."],
  ["How do I pay?", "On a secure payment page run by Bachs, in the currency shown for your country. Your card details never reach us."],
];

export default async function Pricing() {
  const signedIn = !!(await requireUser().catch(() => null));
  const amounts = await submissionAmounts().catch(() => null);
  const code = countryFrom(await headers());
  const mine = countryName(code);
  const places = [...PLACES, ["Another African country", "ZA"], ["Anywhere else", "US"]].map(([name, c]) => ({ name, pricing: pricingFor(c, amounts) }));
  // the visitor's own country first, at its own price
  if (mine && !places.some((p) => p.name === mine)) places.unshift({ name: mine, pricing: pricingFor(code, amounts) });
  return (
    <div className="site page">
      <SiteJsonLd />
      <BreadcrumbJsonLd items={[["Ivyward", "/"], ["Pricing", "/pricing"]]} />
      <SiteHeader signedIn={signedIn} light />
      <main id="main" tabIndex={-1}>
        <PriceReceipt places={places} here={mine ?? "Nigeria"} mark={<SiteMark />} />
        <section className="sec">
          <div className="wrap">
            <h2 style={{ maxWidth: "12em" }}>What’s free, and stays free</h2>
            <div className="three big">
              <div>
                <h3>Your first application</h3>
                <p>{CREDITS.welcome} credits when you join. No card, and nothing to cancel.</p>
              </div>
              <div>
                <h3>The whole move</h3>
                <p>Visa steps, dates, fares, city guide and interview practice, once you’ve been admitted.</p>
              </div>
              <div>
                <h3>Everything to read</h3>
                <p>{GUIDES.length} guides, every scholarship date and every university page on this site.</p>
              </div>
            </div>
            <p className="say" style={{ marginTop: "clamp(30px,4vw,56px)" }}>
              Invite a friend. When they finish setting up, you both get {CREDITS.invite} credits. That’s an application each.
            </p>
          </div>
        </section>
        <section className="dark sec">
          <div className="wrap two" style={{ alignItems: "start" }}>
            <div>
              <h2>What we’ll never charge you for</h2>
              <p className="lead" style={{ marginTop: 16 }}>
                You pay these yourself, on their own pages. Your card details never reach us.
              </p>
            </div>
            <div className="quad one">
              <div>
                <h3>The school’s application fee</h3>
                <p>Ivyward asks for a waiver first. If the school says no, you pay the school.</p>
              </div>
              <div>
                <h3>Tuition, visa fees and flights</h3>
                <p>They go to the university, the government and the airline.</p>
              </div>
              <div>
                <h3>A share of your scholarship</h3>
                <p>What you win is yours. We take no commission from universities either, so your list isn’t steered.</p>
              </div>
            </div>
          </div>
        </section>
        <section className="mist sec faq">
          <div className="wrap">
            <h2 style={{ marginBottom: 30 }}>About paying</h2>
            <Answers list={PAYING} />
          </div>
        </section>
        <Closing tone="" photo="walk" at="60% 30%" title="Try it on one school first" text={`${CREDITS.welcome} credits, no card. See the finished application before you decide to pay for more.`} />
      </main>
      <SiteFooter />
    </div>
  );
}
