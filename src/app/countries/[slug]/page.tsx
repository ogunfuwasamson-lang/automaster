import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GUIDES, SCHOLARSHIPS } from "@/content";
import { Closing, Pic } from "@/components/site/bits";
import { SchoolGrid } from "@/components/site/lists-live";
import { PhotoCredits, SitePage } from "@/components/site/shell";
import { COUNTRY_PAGES, countryPage } from "@/lib/country-pages";
import { destinationFor } from "@/lib/destinations";
import { awardCalendar, moneyText, schoolRows } from "@/lib/site-content";

export const revalidate = 86400;
export const dynamicParams = false;
export const generateStaticParams = () => COUNTRY_PAGES.map((c) => ({ slug: c.slug }));

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = countryPage((await params).slug);
  if (!c) return {};
  const d = destinationFor(c.name);
  return {
    title: `Study in ${d.name}: visa, money and work`,
    description: `Studying in ${d.name} from abroad: ${d.living ? `${moneyText(d.living.amount, d.living.currency)} to show for living costs` : "the money your school sets"}, a visa in about ${d.visaWeeks.wait + d.visaWeeks.processing} weeks, and what you can work.`,
    alternates: { canonical: `/countries/${c.slug}` },
  };
}

const Out = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {children}
  </a>
);

export default async function Country({ params }: Props) {
  const c = countryPage((await params).slug);
  if (!c) notFound();
  const d = destinationFor(c.name);
  const us = c.name === "United States";
  const guide = GUIDES.find((g) => g.slug === c.guide);
  const visa = GUIDES.find((g) => g.slug === c.visaGuide);
  const when = new Map(awardCalendar().awards.map((a) => [a.slug, a.when]));
  const schools = schoolRows(c.name);
  const facts: [string, string, boolean][] = [
    ["Money to show", d.living ? moneyText(d.living.amount, d.living.currency) : "Set by your school", true],
    ["Visa, start to finish", `About ${d.visaWeeks.wait + d.visaWeeks.processing} weeks`, true],
    ["Work while you study", d.work, false],
    ["After you finish", d.postStudy, false],
  ];
  return (
    <SitePage crumbs={[["Countries", "/countries"], [c.name, `/countries/${c.slug}`]]} over>
      <section className="photo hero place">
        <Pic src={`img/${c.photo}`} eager />
        <div className="wrap">
          <h1>Study in {d.name}</h1>
        </div>
      </section>
      <section>
        <div className="wrap">
          <dl className="facts4">
            {facts.map(([t, v, big]) => (
              <div key={t}>
                <dt>{t}</dt>
                <dd style={big ? undefined : { font: "500 17px/1.4 var(--sans)" }}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <section className="sec">
        <div className="wrap side">
          <article className="prose">
            <h2 style={{ marginTop: 0 }}>The visa, step by step</h2>
            <ol>
              <li>Get your {d.visaDoc} from the school</li>
              {d.living ? (
                <li>
                  Show {moneyText(d.living.amount, d.living.currency)} for living costs, {d.living.note}. <Out href={d.living.url}>Official page</Out>
                </li>
              ) : (
                <li>Show the amount on your I-20, which the school sets</li>
              )}
              {us ? (
                <>
                  <li>
                    Pay the <Out href="https://www.fmjfee.com">SEVIS I-901 fee</Out>
                  </li>
                  <li>
                    Fill in the <Out href="https://ceac.state.gov/genniv/">DS-160 form</Out>, then go to your interview
                  </li>
                </>
              ) : (
                <>
                  <li>
                    Apply on the <Out href={d.visaUrl}>official visa page</Out>
                  </li>
                  <li>Go to your appointment</li>
                </>
              )}
              <li>Wait about {d.visaWeeks.processing} weeks for the decision, then book your flight</li>
            </ol>
            <p>{d.health}</p>
            {visa && (
              <p>
                <Link href={`/guides/${visa.slug}`}>{visa.title}</Link>
              </p>
            )}
            <h2>Scholarships to look at</h2>
            <ul className="rows">
              {c.awards.flatMap((slug) => SCHOLARSHIPS.filter((s) => s.slug === slug)).map((s) => (
                <li key={s.slug}>
                  <Link className="r" href={`/scholarships/${s.slug}`}>
                    <span className="n">
                      {s.name}
                      <small>{when.get(s.slug)}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </article>
          <aside>
            {guide && (
              <>
                <h3>Read the full guide</h3>
                <p>{guide.description}</p>
                <Link className="btn" href={`/guides/${guide.slug}`}>
                  Open the guide
                </Link>
              </>
            )}
            {c.programmes && (
              <Link className="link" href={c.programmes}>
                Programmes and closing dates
              </Link>
            )}
            <Link className="link" href="/after-admission">
              Work out your visa dates
            </Link>
            <Link className="link" href="/countries">
              All countries
            </Link>
          </aside>
        </div>
      </section>
      {schools.length > 0 && (
        <section className="mist sec">
          <div className="wrap">
            <h2 style={{ marginBottom: "clamp(24px,3vw,44px)" }}>How to apply, by university</h2>
            <SchoolGrid list={schools} />
            <PhotoCredits slugs={schools.filter((s) => s.photo).map((s) => s.slug)} />
          </div>
        </section>
      )}
      <Closing tone="ox" photo="walk" at="60% 30%" title="Not sure it’s the one?" text="Tell Ivyward your grades, your budget and what you want. It will say which countries make sense, and why." />
    </SitePage>
  );
}
