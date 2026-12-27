import type { Metadata } from "next";
import Link from "next/link";
import { CATEGORIES, GUIDES, SCHOLARSHIPS, guidesIn } from "@/content";
import { ItemListJsonLd } from "@/components/seo/json-ld";
import { Closing, Pic } from "@/components/site/bits";
import { GuideIndex } from "@/components/site/lists-live";
import { PageTop, SitePage } from "@/components/site/shell";

export const metadata: Metadata = {
  title: "Guides: scholarships, fee waivers, applying abroad",
  description:
    "Plain, checked answers on studying abroad: application fee waivers, fully funded scholarships, assistantships, statements of purpose and student visas.",
  alternates: { canonical: "/guides", types: { "application/rss+xml": "/guides/feed.xml" }, languages: { en: "/guides", fr: "/fr", es: "/es", pt: "/pt", ar: "/ar", "x-default": "/guides" } },
};

// three to start with, with a photo: [guide, title on the photo, photo, where to crop]
const FIRST: [string, string, string, string][] = [
  ["scholarships-closing-january-to-march-2027", "Scholarships you can still apply for before March", "papers", "50% 60%"],
  ["how-to-get-application-fee-waivers", "How to get out of paying application fees", "write", "60% 40%"],
  ["masters-abroad-with-low-gpa", "A master’s abroad with a low GPA", "book", "70% 20%"],
];
const LANGUAGES: [string, string][] = [["fr", "Guides en français"], ["es", "Guías en español"], ["pt", "Guias em português"], ["ar", "أدلة بالعربية"]];

export default function Guides() {
  const topics = CATEGORIES.map((c) => c.name).filter((n) => guidesIn(n).length);
  const list = topics.flatMap((t) => guidesIn(t)).map((g) => ({ slug: g.slug, title: g.title, text: g.description, topic: g.category as string }));
  return (
    <SitePage crumbs={[["Guides", "/guides"]]}>
      <ItemListJsonLd path="/guides" name="Ivyward admissions guides" items={GUIDES.map((g) => [g.title, `/guides/${g.slug}`])} />
      <PageTop title="Free guides for the hard parts" art="fallen" wide>
        <p className="lead">
          {GUIDES.length} of them: fee waivers, funding, what to write, and this year’s visa rules. Written plainly, checked against official pages and dated.
        </p>
        <div className="feature">
          {FIRST.filter(([slug]) => GUIDES.some((g) => g.slug === slug)).map(([slug, title, photo, at]) => (
            <Link key={slug} href={`/guides/${slug}`}>
              <Pic src={`img/${photo}`} at={at} />
              <h2>{title}</h2>
            </Link>
          ))}
        </div>
      </PageTop>
      <section className="mist sec">
        <div className="wrap">
          <GuideIndex guides={list} topics={topics} />
          <p style={{ marginTop: 34, display: "flex", flexWrap: "wrap", gap: "10px 24px" }}>
            <Link className="link" href="/scholarships">
              Browse {SCHOLARSHIPS.length} scholarship profiles
            </Link>
            {LANGUAGES.map(([lang, label]) => (
              <Link key={lang} className="link" href={`/${lang}`} hrefLang={lang} lang={lang}>
                {label}
              </Link>
            ))}
          </p>
        </div>
      </section>
      <Closing tone="ox" photo="desk" at="56% 50%" title="Read it, or have it done" text="Everything in these guides, Ivyward’s agents do for you. You sign." />
    </SitePage>
  );
}
