import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GUIDES, SCHOLARSHIPS, scholarship } from "@/content";
import { ArticleJsonLd } from "@/components/seo/json-ld";
import { AlertSignup } from "@/components/growth/alert-signup";
import { translationsOfScholarship } from "@/content/i18n/scholarships";
import { TranslationLinks } from "@/components/library/translation-links";
import { ShareRow } from "@/components/growth/share-row";
import { Band, Body, Cta, Faq, Helper, LibraryShell, Related, ShortAnswer, longDate } from "@/components/library/library";
import { WhatsAppChannel } from "@/components/growth/whatsapp-channel";
import { metaDescription, pageTitle, nameForms } from "@/lib/meta-text";
import { SIGNUP } from "@/components/site/bits";
import { OneCalendar, PhotoCredits } from "@/components/site/shell";
import { awardPhoto, awardStatus } from "@/lib/site-content";

export const dynamicParams = false;
export function generateStaticParams() {
  return SCHOLARSHIPS.map((s) => ({ slug: s.slug }));
}

const metaTitle = (s: { name: string; levels: string[]; country: string }) => `${s.name}: eligibility, what it covers and how to apply`;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = scholarship((await params).slug);
  if (!s) return {};
  const description = metaDescription(`${s.summary.split(". ")[0]}. Who can apply, what it pays for, the usual deadline and how to apply.`);
  return {
    title: pageTitle(...nameForms(s.name).flatMap((n) => [`${n}: eligibility and how to apply`, `${n}: how to apply`])),
    description,
    keywords: [s.name, `${s.name} eligibility`, `${s.name} deadline`, `${s.country} scholarship`, `${s.funding.toLowerCase()} scholarship ${s.country}`, ...s.levels.map((l) => `${l} scholarship ${s.country}`)],
    alternates: {
      canonical: `/scholarships/${s.slug}`,
      types: { "text/markdown": `/md/scholarships/${s.slug}` },
      languages: { en: `/scholarships/${s.slug}`, "x-default": `/scholarships/${s.slug}`, ...translationsOfScholarship(s.slug) },
    },
    openGraph: { type: "article", title: metaTitle(s), description, url: `/scholarships/${s.slug}` },
  };
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <section className="mt-10">
      <h2 className="font-serif text-[27px] leading-tight">{title}</h2>
      <ul className="prose-iv mt-3">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </section>
  );
}

export default async function ScholarshipPage({ params }: { params: Promise<{ slug: string }> }) {
  const s = scholarship((await params).slug);
  if (!s) notFound();
  const path = `/scholarships/${s.slug}`;
  const status = awardStatus(s.slug);
  const photo = awardPhoto(s.slug, s.country);
  const similar = SCHOLARSHIPS.filter((x) => x.slug !== s.slug && (x.country === s.country || x.levels.some((l) => s.levels.includes(l))))
    .sort((a, b) => Number(b.country === s.country) - Number(a.country === s.country))
    .slice(0, 4)
    .map((x) => ({ href: `/scholarships/${x.slug}`, title: x.name, kind: `Scholarship, ${x.country}` }));
  // guides written about this scholarship (they list it in their related links): link back so readers and crawlers find them
  const guides = GUIDES.filter((g) => g.related?.includes(`scholarships/${s.slug}`))
    .slice(0, 3)
    .map((g) => ({ href: `/guides/${g.slug}`, title: g.title, kind: g.category }));
  return (
    <LibraryShell crumbs={[["Scholarships", "/scholarships"], [s.name, path]]}>
      <ArticleJsonLd path={path} title={metaTitle(s)} description={s.summary} updated={s.updated} faq={s.faq} about={[s.name, `${s.country} scholarships`, ...s.levels.map((l) => `${l} funding`)]} />
      <Band tone="ox" trail={[["Scholarships", "/scholarships"], [s.country, `/scholarships#${s.country.toLowerCase().replace(/\s+/g, "-")}`]]} title={<>{s.name}</>} meta={<><p>Checked against the official page on {longDate(s.updated)}</p></>} photo={photo.photo} tags={<><span className={`tag ${status.tone}`}>{status.text}</span>{s.funding.length < 40 ? <span className="tag">{s.funding}</span> : null}</>} actions={<><Link className="btn white" href={SIGNUP}>{status.open ? "Apply with Ivyward" : "Get ready for the next round"}</Link><a className="btn line" href={s.url} target="_blank" rel="noopener">Official page</a></>}>
        <TranslationLinks links={translationsOfScholarship(s.slug)} />
      </Band>
      <Body aside={<Helper title="How Ivyward helps with this one" points={["Checks you against the rules on this page", "Drafts the essays from your own story", "Reminds you before it closes"]} label="Draft my essays" facts={[["Paid by", s.funder], ["Level", s.levels.join(", ")], ["Last checked", longDate(s.updated)]]}><Link className="link" href="/scholarships">All scholarships</Link></Helper>}>
        <ShortAnswer>{s.summary}</ShortAnswer>
        <OneCalendar slug={s.slug} text={s.deadline} />

        <List title="What it covers" items={s.covers} />
        <List title="Who is eligible" items={s.eligibility} />
        <List title="How to apply" items={s.howToApply} />
        <List title="How to make your application stronger" items={s.tips} />

        <WhatsAppChannel variant="compact" className="mt-8" />
        <Faq items={s.faq} />
        <AlertSignup source={`scholarship:${s.slug}`} />
        <ShareRow path={path} title={s.name} />
        <p className="mt-10 text-[13.5px] leading-relaxed text-muted">Rules, amounts and dates change every cycle. Confirm everything on the official page before you apply. Ivyward is not affiliated with {s.funder}.</p>
        <PhotoCredits slugs={photo.credit ? [photo.credit] : []} />
      </Body>
      <Related items={[...guides, ...similar, { href: "/guides/fully-funded-masters-scholarships-international-students", title: "Fully funded master's scholarships for international students", kind: "Funding" }]} />
      <Cta
        photo="red"
        title={`Apply for ${s.name.replace(/ Scholarships?$/, "")} with Ivyward`}
        body="Ivyward matches you to scholarships you're eligible for, drafts your essays from your own record and checks every claim, keeps track of each deadline, and applies to the universities the scholarship needs. You review and sign everything."
      />
    </LibraryShell>
  );
}
