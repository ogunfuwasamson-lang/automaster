import type { Metadata } from "next";
import { ORIGINS } from "@/content/countries";
import { ItemListJsonLd } from "@/components/seo/json-ld";
import { Band, Body, Cta, LibraryShell, LinkList } from "@/components/library/library";

export const metadata: Metadata = {
  title: "Study abroad by home country: scholarships, visas",
  description: "Pick your country to see the fully funded scholarships open to you, the 2026–27 visa rules for your nationality, and how to apply for a degree abroad.",
  alternates: { canonical: "/study-abroad" },
};

export default function StudyAbroad() {
  const regions = [...new Set(ORIGINS.map((o) => o.region))];
  return (
    <LibraryShell crumbs={[["Study abroad", "/study-abroad"]]}>
      <ItemListJsonLd path="/study-abroad" name="Study abroad by home country" items={ORIGINS.map((o) => [`Study abroad from ${o.name}`, `/study-abroad/${o.slug}`])} />
      <Band tone="blush" title="Where are you applying from?" art="globe">
        <p>Scholarship rules and visa rules depend on your citizenship. Pick your country to see what&apos;s open to you.</p>
      </Band>
      <Body wide>
        <div className="space-y-14">
          {regions.map((r) => (
            <section key={r} id={r.toLowerCase().replace(/\s+/g, "-")} className="scroll-mt-24" aria-labelledby={`r-${r}`}>
              <h2 id={`r-${r}`}>
                {r}
              </h2>
              <LinkList items={ORIGINS.filter((o) => o.region === r).map((o) => ({ href: `/study-abroad/${o.slug}`, label: o.name }))} />
            </section>
          ))}
        </div>
      </Body>
      <Cta photo="walk" title="Your country isn't listed?" body="Ivyward checks every scholarship against your citizenship whatever country you're from. Start free." />
    </LibraryShell>
  );
}
