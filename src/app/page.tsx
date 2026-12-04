import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { SiteJsonLd } from "@/components/seo/json-ld";
import { AlwaysOn, Closing, Compare, Control, Facts, Hero, HowItWorks, Pricing, Questions, Scholarships } from "@/components/landing/home-sections";
import { requireUser } from "@/lib/supabase/server";
import { pricingFor } from "@/lib/geo-pricing";
import { submissionAmounts } from "@/lib/fx";
import { countryFrom } from "@/lib/setup-steps";
import { countryName, homeFaq, homePrices } from "@/lib/home-page";
import { COUNTRIES } from "@/lib/scholarship-countries";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: SITE.title },
  description: SITE.description,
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
  return (
    <div className="relative min-h-dvh overflow-x-clip">
      <SiteJsonLd faq={[...featured, ...more]} />
      <SiteHeader signedIn={signedIn} />
      <main id="main" tabIndex={-1}>
        <Hero countries={COUNTRIES} defaultCountry={here && COUNTRIES.includes(here) ? here : "Nigeria"} invite={invite} />
        <Facts />
        <HowItWorks />
        <Scholarships />
        <AlwaysOn />
        <Compare />
        <Control />
        <Pricing prices={homePrices(pricing, country)} />
        <Questions featured={featured} more={more} />
        <Closing invite={invite} />
      </main>
      <SiteFooter />
    </div>
  );
}
