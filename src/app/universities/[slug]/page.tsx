import { landingFaq } from "@/content/landing-faq";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { COUNTRY_NOTES, UNIVERSITIES, university } from "@/content/universities";
import { scholarship } from "@/content";
import { ArticleJsonLd, Script } from "@/components/seo/json-ld";
import { ShareRow } from "@/components/growth/share-row";
import { Band, Body, Cta, Faq, Helper, LibraryShell, Related, ShortAnswer, longDate } from "@/components/library/library";
import { SITE } from "@/lib/site";
import { metaDescription, pageTitle } from "@/lib/meta-text";
import { SIGNUP } from "@/components/site/bits";
import { PhotoCredits } from "@/components/site/shell";
import { CAMPUS_PHOTOS } from "@/content/campus-photos";
import { COUNTRY_PAGES } from "@/lib/country-pages";
import { destinationFor } from "@/lib/destinations";

export const dynamicParams = false;
export function generateStaticParams() {
  return UNIVERSITIES.map((u) => ({ slug: u.slug }));
}

const title = (n: string) => `How to apply to ${n} as an international student`;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const u = university((await params).slug);
  if (!u) return {};
  // where we've checked the school's fee page, lead with the fee answer: it's what "<school> application fee waiver" searches want
  const description = metaDescription(
    u.fees ? `${u.fees.summary} Plus deadlines, funding and visa rules.` : `How graduate applications to ${u.name} work: deadlines, funding, fee waivers and ${u.country} student visa rules for 2026–27.`,
  );
  return {
    title: u.fees
      ? pageTitle(`Apply to ${u.short}: application fee, waivers and deadlines`, `Apply to ${u.short}: fees, waivers and deadlines`, `Apply to ${u.short}: fee waivers and deadlines`)
      : pageTitle(`How to apply to ${u.short}: deadlines, funding, fee waivers`, `Apply to ${u.short}: deadlines, funding, fee waivers`, `Apply to ${u.short}: deadlines and funding`),
    description,
    keywords: [`how to apply to ${u.name}`, `${u.short} application deadline`, `${u.short} graduate admissions`, `${u.short} scholarships for international students`, `${u.short} application fee waiver`, `${u.short} masters`, `${u.short} PhD funding`],
    alternates: { canonical: `/universities/${u.slug}`, types: { "text/markdown": `/md/universities/${u.slug}` } },
    openGraph: { type: "article", title: title(u.name), description, url: `/universities/${u.slug}` },
  };
}

export default async function UniversityPage({ params }: { params: Promise<{ slug: string }> }) {
  const u = university((await params).slug);
  if (!u) notFound();
  const path = `/universities/${u.slug}`;
  const cn = COUNTRY_NOTES[u.country];
  const awards = (u.scholarships ?? []).map((s) => scholarship(s)).filter((s) => !!s);
  const answer = `${u.how} ${u.deadlines} ${u.funding[0]}.${u.fees ? ` ${u.fees.summary}` : ""}`;
  const faq: [string, string][] = [
    [`What is the application deadline for ${u.short}?`, `${u.deadlines} Deadlines differ by programme, so check the programme page on ${u.short}'s admissions site.`],
    [`Can international students get funding at ${u.short}?`, `${u.funding.join(". ")}.`],
    [`How do I apply to ${u.short}?`, u.how],
    ...(u.fees
      ? ([
          [`How much is the ${u.short} application fee?`, u.fees.fee],
          [`Does ${u.short} waive the application fee?`, u.fees.waiver],
        ] as [string, string][])
      : []),
    ...landingFaq(path),
    [`What visa do I need to study at ${u.short}?`, cn.visa],
    [`Can Ivyward apply to ${u.short} for me?`, `Yes. You make your account on ${u.short}'s application form with the link, email and password your agents give you, which takes about two minutes. They sign in, fill in every page from your profile, upload your documents and submit once you've signed. They also ask for an application fee waiver first where ${u.short} allows one.`],
  ];
  const place = COUNTRY_PAGES.find((c) => c.name === u.country);
  const peers = UNIVERSITIES.filter((x) => x.slug !== u.slug && x.country === u.country)
    .slice(0, 4)
    .map((x) => ({ href: `/universities/${x.slug}`, title: `How to apply to ${x.short}`, kind: x.country }));
  return (
    <LibraryShell crumbs={[["Universities", "/universities"], [u.name, path]]}>
      <ArticleJsonLd path={path} title={title(u.name)} description={answer} updated={u.updated} faq={faq} about={[u.name, `${u.short} admissions`, `${u.country} universities`]} />
      <Script
        data={{
          "@context": "https://schema.org",
          "@type": "CollegeOrUniversity",
          name: u.name,
          alternateName: u.short,
          url: new URL(u.applyUrl).origin,
          address: { "@type": "PostalAddress", addressLocality: u.city, addressCountry: u.country },
          subjectOf: { "@id": `${SITE.url}${path}#article` },
        }}
      />
      <Band tone="wine" trail={[["Universities", "/universities"], [u.country, `/universities#${u.country.toLowerCase().replace(/\s+/g, "-")}`]]} title={<>{title(u.name)}</>} meta={<><p>{u.city}, {u.country}. Checked on {longDate(u.updated)}</p></>} photo={CAMPUS_PHOTOS[u.slug]?.photo} actions={<><Link className="btn white" href={SIGNUP}>Apply with Ivyward</Link><a className="btn line" href={u.applyUrl} target="_blank" rel="noopener">Official admissions page</a></>} />
      <Body aside={<Helper title="Applying here with Ivyward" points={["Checks your course’s own page for rules and dates", "Asks for the fee waiver first, if you qualify", "Drafts the essays, fills in the form, sends it after you sign"]}>{place ? <Link className="link" href={`/countries/${place.slug}`}>Studying in {destinationFor(place.name).name}</Link> : null}<Link className="link" href="/universities">All universities</Link></Helper>}>
        <ShortAnswer>{answer}</ShortAnswer>

        <div className="prose-iv mt-10">
          <h2 id="how">How applications work</h2>
          <p>{u.how}</p>
          <h2 id="deadlines">Deadlines</h2>
          <p>{u.deadlines} Apply well before the last date if you want scholarship consideration or need time for a visa.</p>
          <h2 id="funding">Funding and scholarships</h2>
          <ul>
            {u.funding.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          {awards.length > 0 && (
            <p>
              Scholarships you can hold here:{" "}
              {awards.map((a, i) => (
                <span key={a.slug}>
                  {i > 0 && ", "}
                  <Link href={`/scholarships/${a.slug}`}>{a.name}</Link>
                </span>
              ))}
              .
            </p>
          )}
          <h2 id="tips">What to know before you apply</h2>
          <ul>
            {u.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          <h2 id="documents">What you&apos;ll usually need</h2>
          <ul>
            <li>Transcripts and degree certificate</li>
            <li>A statement of purpose or personal statement (see our <Link href="/guides/statement-of-purpose-guide">statement of purpose guide</Link>)</li>
            <li>Two or three references</li>
            <li>English test scores or an accepted exemption, and any tests the programme requires</li>
            <li>A CV, and a passport copy</li>
          </ul>
          <h2 id="visa">Visa and money</h2>
          <p>
            {cn.visa} More in our <Link href={cn.guide}>country guide</Link> and the <Link href="/guides/student-visa-proof-of-funds">proof of funds guide</Link>.
          </p>
          <h2 id="fees">Application fees</h2>
          {u.fees ? (
            <>
              <p>{u.fees.fee}</p>
              <p>
                <strong>Fee waivers:</strong> {u.fees.waiver}
              </p>
              <p>
                Checked on{" "}
                <a href={u.fees.source} target="_blank" rel="noopener">
                  {u.short}&apos;s fee page
                </a>{" "}
                on {new Date(u.fees.checked).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}. Other schools that charge nothing are in our <Link href="/guides/universities-with-no-application-fee">no-fee list</Link>, and the <Link href="/guides/how-to-get-application-fee-waivers">fee waiver guide</Link> has a request template.
              </p>
            </>
          ) : (
            <p>
              Fees vary by programme. Look for a fee waiver before you pay: event attendance, financial hardship and partner programmes are the usual routes. Our <Link href="/guides/how-to-get-application-fee-waivers">fee waiver guide</Link> has a request template.
            </p>
          )}
        </div>

        <Faq items={faq} />
        <ShareRow path={path} title={title(u.name)} />
        <p className="mt-10 text-[13.5px] leading-relaxed text-muted">Deadlines, fees and requirements differ by programme and change each cycle. Confirm on {u.short}&apos;s official pages. Ivyward is not affiliated with {u.name}.</p>
        <PhotoCredits slugs={[u.slug]} />
      </Body>
      <Related items={peers} />
      <Cta
        photo="shelf"
        title={`Let Ivyward apply to ${u.short} for you`}
        body={`The agents find the right ${u.short} programme's application form and give you what you need to make your account there. They fill in every page, upload your documents and ask for a fee waiver first. You review and sign before anything is submitted.`}
      />
    </LibraryShell>
  );
}
