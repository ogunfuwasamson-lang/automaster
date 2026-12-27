import type { Metadata } from "next";
import Link from "next/link";
import { GUIDES, SCHOLARSHIPS, scholarshipCountries } from "@/content";
import { ItemListJsonLd } from "@/components/seo/json-ld";
import { Closing } from "@/components/site/bits";
import { AwardFinder } from "@/components/site/lists-live";
import { PageTop, SitePage } from "@/components/site/shell";
import { WhatsAppChannel } from "@/components/growth/whatsapp-channel";
import { awardCalendar } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "Fully funded scholarships for international study",
  description:
    "The major fully funded scholarships for international students, from Chevening to MEXT: who can apply, what each covers and when it closes.",
  alternates: { canonical: "/scholarships" },
};

export const revalidate = 3600; // the calendar starts at this month

const idOf = (c: string) => c.toLowerCase().replace(/\s+/g, "-");
const DOUBTS = ["scholarship-eligibility-low-gpa-gap-field-change", "scholarship-age-limits", "admission-first-or-scholarship-first", "how-to-write-a-scholarship-essay", "scholarship-and-admission-scams"];

export default function Scholarships() {
  const countries = scholarshipCountries();
  return (
    <SitePage crumbs={[["Scholarships", "/scholarships"]]}>
      <ItemListJsonLd path="/scholarships" name="Fully funded scholarships for international students" items={SCHOLARSHIPS.map((s) => [s.name, `/scholarships/${s.slug}`])} />
      <PageTop tone="sky" title={`${SCHOLARSHIPS.length} scholarships worth planning a year around`} art="medal">
        <p className="lead" style={{ color: "#27343f" }}>
          When each one usually takes applications, for the next twelve months. Open one for who can apply, what it pays and how to do it.
        </p>
        <AwardFinder {...awardCalendar()} />
        <p className="small" style={{ marginTop: 16, color: "#27343f" }}>
          Bars show the usual months. Your country or university may set an earlier date, so check the official page.{" "}
          <Link className="link" href="/scholarships/deadlines">
            See this cycle’s dates
          </Link>
        </p>
      </PageTop>
      <section className="sec">
        <div className="wrap two" style={{ alignItems: "start" }}>
          <div>
            <h2>Not sure you’d qualify?</h2>
            <p className="lead" style={{ marginTop: 16 }}>
              Many people rule themselves out too early. A gap or an average grade doesn’t close every door.
            </p>
            <p style={{ marginTop: 26, display: "flex", flexWrap: "wrap", gap: 12 }}>
              <Link className="btn" href="/tools/scholarship-finder">
                Find the ones open to you
              </Link>
              <Link className="btn quiet" href="/study-abroad">
                Pick your home country
              </Link>
            </p>
          </div>
          <ul className="rows two-c">
            {DOUBTS.flatMap((slug) => GUIDES.filter((g) => g.slug === slug)).map((g) => (
              <li key={g.slug}>
                <Link className="r" href={`/guides/${g.slug}`}>
                  <span className="n">{g.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="mist sec">
        <div className="wrap">
          <h2 style={{ maxWidth: "12em" }}>Every one, by where you’d study</h2>
          <nav aria-label="Countries" className="chips" style={{ marginTop: 24 }}>
            {countries.map((c) => (
              <a key={c} href={`#${idOf(c)}`} className="chip">
                {c}
              </a>
            ))}
          </nav>
          {countries.map((c) => (
            <section key={c} id={idOf(c)} aria-labelledby={`h-${idOf(c)}`} style={{ marginTop: "clamp(34px,4vw,56px)" }}>
              <h3 id={`h-${idOf(c)}`} className="group">
                {c}
              </h3>
              <ul className="rows">
                {SCHOLARSHIPS.filter((s) => s.country === c).map((s) => (
                  <li key={s.slug}>
                    <Link href={`/scholarships/${s.slug}`} className="r">
                      <span className="n">{s.name}</span>
                      <span>{s.forWhom}</span>
                      <span className="small">
                        {s.levels.join(", ")}. {s.funding}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <WhatsAppChannel className="mt-14 max-w-3xl" />
        </div>
      </section>
      <Closing tone="" photo="red" at="60% 30%" title="Let someone else watch the dates" text="Pick the ones you want. Ivyward drafts the essays from your own record and reminds you before each one closes." />
    </SitePage>
  );
}
