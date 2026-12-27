import type { Metadata } from "next";
import Link from "next/link";
import { PageLinks } from "@/components/library/programme-page";
import { ItemListJsonLd } from "@/components/seo/json-ld";
import { Closing } from "@/components/site/bits";
import { ClosingNext } from "@/components/site/lists-live";
import { PageTop, SitePage } from "@/components/site/shell";
import { closingNext } from "@/lib/site-content";
import { publicProgrammes, todayISO } from "@/lib/programme-data";
import { DESTINATIONS, FIELD_PAGES, allPages, monthName, monthsAhead, pathOf } from "@/lib/programme-pages";

// read from the database on request (it isn't reachable while the site is built); the library itself is cached for an hour
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Programmes by country and field, with deadlines",
  description: "Master's, PhD and bachelor's programmes for international students by destination and field: deadlines, tuition, test rules and funding, checked.",
  alternates: { canonical: "/programmes" },
};

const LABEL: Record<string, string> = { phd: "PhD", bachelors: "Bachelor's", "without-gre": "Without the GRE", "english-medium-letter": "Without IELTS", "fully-funded": "Full funding realistic" };

// the hub for every programme list (lib/programme-pages): by destination, by field, and the special lists
export default async function Programmes() {
  const today = todayISO();
  const all = await publicProgrammes();
  const pages = allPages(all, today);
  const months = monthsAhead(all, today);
  const countries = new Set(all.map((p) => p.country).filter(Boolean)).size;
  const schools = new Set(all.map((p) => p.school)).size;
  return (
    <SitePage crumbs={[["Programmes", "/programmes"]]}>
      <ItemListJsonLd path="/programmes" name="Programme lists for international students" items={pages.map((p) => [pathOf(p.key), pathOf(p.key)])} />
      <PageTop tone="dark" title="Find a programme that could take you" art="telescope">
        <form className="ask" role="search" action="/match">
          <label className="sr" htmlFor="pr-goal">
            What do you want to study, and where?
          </label>
          <input id="pr-goal" name="goal" placeholder="A master’s in data science, in Canada" autoComplete="off" />
          <button className="btn" type="submit">
            Search
          </button>
        </form>
        <p className="lead" style={{ marginTop: 22 }}>
          {all.length.toLocaleString("en")} programmes at {schools} schools in {countries} countries, each read on the school’s own pages or its country’s official course register.
        </p>
      </PageTop>
      <section className="sec">
        <div className="wrap">
          <h2 style={{ marginBottom: "clamp(22px,2.6vw,38px)" }}>Closing next</h2>
          <ClosingNext rows={closingNext(all, today)} />
        </div>
      </section>
      <section className="mist sec">
        <div className="wrap">
          <h2>Or start from a country</h2>
          <p className="lead" style={{ marginTop: 14 }}>
            Every list links each programme to its official page.
          </p>
        {DESTINATIONS.map((d) => {
          const mine = pages.filter((p) => p.key.dest.slug === d.slug);
          if (!mine.length) return null;
          const main = mine.find((p) => p.key.kind === "masters");
          return (
            <section key={d.slug} className="mt-12">
              <h3 className="group">
                {main ? <Link href={pathOf(main.key)} className="hover:text-brand">{d.name.replace(/^the /, "").replace(/^\w/, (c) => c.toUpperCase())}</Link> : d.name}
                {main ? <small> {main.count} master&apos;s</small> : null}
              </h3>
              <PageLinks title="" links={mine.filter((p) => p.key.kind !== "masters").map((p) => ({ href: pathOf(p.key), label: p.key.kind === "field" ? p.key.field.name : LABEL[p.key.kind], count: p.count }))} />
            </section>
          );
        })}
        <PageLinks title="Application deadlines by month" links={months.map((m) => ({ href: `/deadlines/${m.month}`, label: monthName(m.month), count: m.count }))} />
        <PageLinks
          title="By field, every destination"
          links={FIELD_PAGES.filter((f) => pages.some((p) => p.key.kind === "field" && p.key.field.slug === f.slug)).map((f) => {
            const first = pages.find((p) => p.key.kind === "field" && p.key.field.slug === f.slug)!;
            return { href: pathOf(first.key), label: f.name };
          })}
        />
        </div>
      </section>
      <Closing tone="blush" photo="map" at="20% 40%" title="Tell us what you’d like to study" text="Ivyward goes through the list and brings back the programmes that could take you." />
    </SitePage>
  );
}
