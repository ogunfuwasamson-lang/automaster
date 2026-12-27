import type { Metadata } from "next";
import Link from "next/link";
import { ItemListJsonLd } from "@/components/seo/json-ld";
import { Closing, Pic } from "@/components/site/bits";
import { PageTop, PhotoCredits, SitePage } from "@/components/site/shell";
import { COUNTRY_PAGES } from "@/lib/country-pages";
import { destinationFor } from "@/lib/destinations";
import { moneyText } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "Where to study abroad: eight countries compared",
  description: "The UK, US, Canada, Germany, Australia, France, Ireland and the Netherlands compared: money to show for the visa, how long it takes, work, and staying on.",
  alternates: { canonical: "/countries" },
};

export default function Countries() {
  return (
    <SitePage crumbs={[["Countries", "/countries"]]}>
      <ItemListJsonLd path="/countries" name="Countries to study in" items={COUNTRY_PAGES.map((c) => [`Study in ${destinationFor(c.name).name}`, `/countries/${c.slug}`])} />
      <PageTop title="Where could you go?" art="globe">
        <p className="lead">Eight countries, compared on the things that decide it: money, visa, work, and whether you can stay on.</p>
      </PageTop>
      <section style={{ paddingBottom: "var(--sec)" }}>
        <div className="wrap">
          <div className="places">
            {COUNTRY_PAGES.map((c) => {
              const { living } = destinationFor(c.name);
              return (
                <Link key={c.slug} href={`/countries/${c.slug}`}>
                  <figure>
                    <Pic src={`img/${c.photo}`} />
                  </figure>
                  <h2>{c.name}</h2>
                  <p>
                    {living ? `${moneyText(living.amount, living.currency)} to show for living costs` : "Your school sets the money to show"}. {c.stay}.
                  </p>
                </Link>
              );
            })}
          </div>
          <PhotoCredits slugs={["cambridge", "stanford", "university-of-toronto", "tum"]} />
        </div>
      </section>
      <Closing tone="ox" photo="walk" at="60% 30%" title="Not sure where to go?" text="Tell Ivyward your grades, your budget and what you want. It will say which countries make sense, and why." />
    </SitePage>
  );
}
