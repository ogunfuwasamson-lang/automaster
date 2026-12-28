import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SIGNUP } from "@/components/site/bits";
import { Band, Body, Cta, Faq, LibraryShell, Related } from "@/components/library/library";
import { ORG, Script } from "@/components/seo/json-ld";
import { FeatureDemo } from "@/components/landing/feature-demo";
import { AddToChrome } from "@/components/landing/connect-demos";
import { FEATURES, featureBySlug } from "@/lib/features";
import { CHROME_STORE_URL } from "@/lib/chrome-store";
import { SHARE_IMAGE, SITE } from "@/lib/site";
import { metaDescription, pageTitle } from "@/lib/meta-text";

// one page per thing the agents do (lib/features): what it is, a demo of it working, how it works, what stays with
// you, and the questions people ask. linked from the landing page's tour and cards, and the footer.

export const dynamicParams = false;
export function generateStaticParams() {
  return FEATURES.map((f) => ({ slug: f.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const f = featureBySlug((await params).slug);
  if (!f) return {};
  return { title: pageTitle(f.metaTitle), description: metaDescription(f.description), alternates: { canonical: `/features/${f.slug}`, types: { "text/markdown": `/md/features/${f.slug}` } }, openGraph: { title: f.metaTitle, description: metaDescription(f.description), url: `/features/${f.slug}`, images: SHARE_IMAGE } };
}

export default async function FeaturePage({ params }: { params: Promise<{ slug: string }> }) {
  const f = featureBySlug((await params).slug);
  if (!f) notFound();
  const url = `${SITE.url}/features/${f.slug}`;
  const others = FEATURES.filter((x) => x.slug !== f.slug);

  return (
    <LibraryShell crumbs={[["Features", "/features"], [f.nav, `/features/${f.slug}`]]}>
      <Script
        data={{
          "@context": "https://schema.org",
          "@graph": [
            ORG,
            { "@type": "WebPage", "@id": `${url}#page`, url, name: f.metaTitle, description: f.description, isPartOf: { "@id": `${SITE.url}/#site` }, about: f.store ? { "@type": "Thing", name: "Ivyward runner (Chrome extension)", url: CHROME_STORE_URL } : { "@id": `${SITE.url}/#service` }, inLanguage: "en" },
            { "@type": "FAQPage", "@id": `${url}#faq`, mainEntity: f.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
          ],
        }}
      />

      <Band tone="blush" trail={[["Features", "/features"]]} title={f.title} actions={
          <>
            {f.store ? <AddToChrome /> : null}
            <Link className={f.store ? "btn line" : "btn"} href={SIGNUP}>
              Start free
            </Link>
            {!f.store && f.second ? (
              <Link className="btn line" href={f.second.href}>
                {f.second.label}
              </Link>
            ) : null}
          </>
        } meta={<p>{f.store ? "Free on the Chrome Web Store. Works in Chrome, Edge and Brave." : "Start free. No application goes to a school until you sign it."}</p>} beside={<FeatureDemo demo={f.demo} />}>
        <p>{f.lead}</p>
      </Band>

      <section className="sec" aria-labelledby="how-h">
        <div className="wrap">
          <h2 id="how-h">How it works</h2>
          <ol className="three big">
            {f.steps.map(([t, d]) => (
              <li key={t}>
                <h3>{t}</h3>
                <p>{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mist sec" aria-labelledby="know-h">
        <div className="wrap">
          <h2 id="know-h">Good to know</h2>
          <div className="three big">
            {f.notes.map(([t, d]) => (
              <div key={t}>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Body>
        <Faq items={f.faq} />
      </Body>
      <Related title="More of what the agents do" items={others.map((x) => ({ href: `/features/${x.slug}`, title: x.nav, kind: x.lead }))} />
      {f.store ? (
          <Cta title="Add Ivyward to Chrome" body="Free, and only needed when a school's application form only works in your own browser." href={CHROME_STORE_URL} label="Add to Chrome" />
        ) : (
          <Cta title="Start with a free shortlist" body="Tell Ivyward what you want to study. The agents take it from there, and no application goes to a school until you sign it." />
        )}
    </LibraryShell>
  );
}
