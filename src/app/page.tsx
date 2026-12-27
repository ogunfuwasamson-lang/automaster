import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { SiteJsonLd } from "@/components/seo/json-ld";
import { After, FirstFree, Hero, Join, Load, OnWhatsApp, Proof, Questions, Real, Scholarships, YearSection } from "@/components/site/home";
import { GUIDES, SCHOLARSHIPS } from "@/content";
import { requireUser } from "@/lib/supabase/server";
import { pricingFor } from "@/lib/geo-pricing";
import { submissionAmounts } from "@/lib/fx";
import { countryFrom } from "@/lib/setup-steps";
import { countryName, homeFaq, homePrices, moreCredits } from "@/lib/home-page";
import { COUNTRIES } from "@/lib/scholarship-countries";
import { awardCalendar, homeGuides } from "@/lib/site-content";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: SITE.title },
  description: SITE.meta,
  alternates: { canonical: "/" },
};

export default async function Home() {
  // signed in already: the header takes you back into the app instead of offering sign-in
  const signedIn = !!(await requireUser().catch(() => null));
  const invite = (await cookies()).get("iv_ref")?.value ?? null;
  // prices for where the visitor is (the country header): a credit pack in Africa, in the local currency; Pro elsewhere
  const country = countryFrom(await headers());
  const pricing = pricingFor(country, await submissionAmounts().catch(() => null));
  const { featured, more } = homeFaq(pricing);
  const here = countryName(country);
  const guides = homeGuides();
  return (
    <div className="site page">
      <SiteJsonLd faq={[...featured, ...more]} />
      <SiteHeader signedIn={signedIn} over />
      <main id="main" tabIndex={-1}>
        <Hero countries={COUNTRIES} country={here && COUNTRIES.includes(here) ? here : "Nigeria"} invite={invite} />
        <Proof scholarships={SCHOLARSHIPS.length} guides={GUIDES.length} />
        <Load />
        <Scholarships {...awardCalendar()} from={guides} country={here && guides.some((g) => g.name === here) ? here : "Another country"} />
        <YearSection />
        <OnWhatsApp invite={invite} />
        <After />
        <Real />
        <FirstFree prices={homePrices(pricing, country)} more={moreCredits(pricing)} />
        <Questions featured={featured} more={more} />
        <Join invite={invite} />
      </main>
      <SiteFooter />
    </div>
  );
}
