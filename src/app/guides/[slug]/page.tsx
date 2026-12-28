import type { Metadata } from "next";
import { pageTitle } from "@/lib/meta-text";
import { notFound } from "next/navigation";
import { GUIDES, guide, relatedCards } from "@/content";
import { DESTINATIONS } from "@/lib/programme-pages";
import { UNIVERSITIES } from "@/content/universities";
import { ORIGINS } from "@/content/countries";
import { translationsOfGuide } from "@/content/i18n";

// country guides also point at the university pages in that country
const COUNTRY_OF: Record<string, string> = {
  "apply-to-us-universities-as-an-international-student": "United States",
  "apply-for-masters-in-the-uk": "United Kingdom",
  "apply-for-masters-in-canada": "Canada",
  "study-in-germany-tuition-free": "Germany",
};
import { renderMarkdown, readMinutes } from "@/lib/markdown";
import { AlertSignup } from "@/components/growth/alert-signup";
import { ShareRow } from "@/components/growth/share-row";
import { ArticleJsonLd } from "@/components/seo/json-ld";
import { TranslationLinks } from "@/components/library/translation-links";
import { AboutIvyward, Band, Body, Cta, Faq, Helper, LibraryShell, Related, ShortAnswer, Sources, longDate } from "@/components/library/library";
import { metaDescription } from "@/lib/meta-text";
import Link from "next/link";

export const dynamicParams = false;
export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

// hreflang: point to the French and Spanish versions when they exist
function langs(slug: string) {
  const t = translationsOfGuide(slug);
  return Object.keys(t).length ? { en: `/guides/${slug}`, "x-default": `/guides/${slug}`, ...t } : undefined;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const g = guide((await params).slug);
  if (!g) return {};
  const description = metaDescription(g.description);
  return {
    title: pageTitle(g.seoTitle ?? g.title, g.title),
    description,
    keywords: g.keywords,
    alternates: { canonical: `/guides/${g.slug}`, types: { "text/markdown": `/md/guides/${g.slug}` }, languages: langs(g.slug) },
    openGraph: { type: "article", title: g.title, description, url: `/guides/${g.slug}`, modifiedTime: g.updated },
    twitter: { card: "summary_large_image", title: g.title, description },
  };
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const g = guide((await params).slug);
  if (!g) notFound();
  const { html, toc } = renderMarkdown(g.body);
  const path = `/guides/${g.slug}`;
  return (
    <LibraryShell crumbs={[["Guides", "/guides"], [g.title, path]]}>
      <ArticleJsonLd path={path} title={g.title} description={g.description} updated={g.updated} faq={g.faq} about={g.keywords.slice(0, 5)} />
      <Band
        tone="sky"
        trail={[["Guides", "/guides"], [g.category, `/guides#${g.category.toLowerCase().replace(/\s+/g, "-")}`]]}
        title={g.title}
        meta={
          <p>
            Checked against official sources on {longDate(g.updated)}. {readMinutes(g.body)} minute read.
          </p>
        }
      >
        <p>{g.description}</p>
        <TranslationLinks links={translationsOfGuide(g.slug)} />
      </Band>
      <Body
        aside={
          <>
            <Helper title="Rather have this done for you?" text="Ivyward’s agents do the checking, asking and filling in. You sign.">
              <Link className="link" href="/guides">
                All guides
              </Link>
            </Helper>
            {toc.length > 2 && (
              <nav aria-label="On this page" className="toc">
                <p>On this page</p>
                <ol>
                  {toc.map((t) => (
                    <li key={t.id}>
                      <a href={`#${t.id}`}>{t.text}</a>
                    </li>
                  ))}
                </ol>
              </nav>
            )}
          </>
        }
      >
        <ShortAnswer>{g.answer}</ShortAnswer>
        <div className="prose-iv" dangerouslySetInnerHTML={{ __html: html }} />
        <Faq items={g.faq} />
        <Sources items={g.sources} />
        <AlertSignup source={`guide:${g.slug}`} />
        <ShareRow path={path} title={g.title} />
        <AboutIvyward />
      </Body>
      <Related
              items={[
                ...relatedCards(g.related, g.slug),
                // a country guide points at that country's checked programme list
                ...DESTINATIONS.filter((d) => d.guide === g.slug).map((d) => ({ href: `/programmes/${d.slug}`, title: `Master's programmes in ${d.name}, with deadlines and fees`, kind: "Programmes" })),
                ...ORIGINS.filter((o) => o.guide === g.slug).map((o) => ({ href: `/study-abroad/${o.slug}`, title: `Every scholarship open to ${o.demonym} citizens`, kind: "By home country" })),
                ...UNIVERSITIES.filter((u) => u.country === COUNTRY_OF[g.slug]).map((u) => ({ href: `/universities/${u.slug}`, title: `How to apply to ${u.short}`, kind: u.country })),
              ]}
            />
      <Cta photo="desk" at="56% 50%"
              title="Let the agents do the legwork"
              body="Ivyward builds your shortlist, drafts and fact-checks your essays, asks schools for fee waivers, finds funding and fills in every application form. You review and sign. Start free with a checked shortlist."
            />
    </LibraryShell>
  );
}
