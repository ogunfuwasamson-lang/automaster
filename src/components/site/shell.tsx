import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { BreadcrumbJsonLd } from "@/components/seo/json-ld";
import { Pic } from "@/components/site/bits";
import { CAMPUS_PHOTOS } from "@/content/campus-photos";
import { UNIVERSITIES } from "@/content/universities";

// a public page in the site's look: header, breadcrumbs for search engines, the page, footer
export function SitePage({ crumbs, over, children }: { crumbs: [string, string][]; over?: boolean; children: ReactNode }) {
  return (
    <div className="site page">
      <BreadcrumbJsonLd items={[["Ivyward", "/"], ...crumbs]} />
      <SiteHeader signedIn={false} light over={over} />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

// the top of a list page: the title beside one illustration
export function PageTop({ tone = "", title, art, wide, children }: { tone?: "" | "sky" | "blush" | "dark"; title: string; art: string; wide?: boolean; children?: ReactNode }) {
  return (
    <section className={`plain ${tone}`}>
      <div className="wrap">
        <div className="withobj">
          <h1>{title}</h1>
          <Pic src={`art/${art}`} className={wide ? "wideobj" : undefined} eager />
        </div>
        {children}
      </div>
    </section>
  );
}

// the credit each campus photo's licence asks for
export function PhotoCredits({ slugs }: { slugs: string[] }) {
  const list = slugs.flatMap((s) => (CAMPUS_PHOTOS[s] ? [{ ...CAMPUS_PHOTOS[s], name: UNIVERSITIES.find((u) => u.slug === s)?.name ?? s }] : []));
  if (!list.length) return null;
  return (
    <details className="credits">
      <summary>Photo credits</summary>
      <ul>
        {list.map((c) => (
          <li key={c.name}>
            {c.name}: {c.author},{" "}
            {c.licenseUrl ? (
              <a href={c.licenseUrl} target="_blank" rel="noopener noreferrer">
                {c.license}
              </a>
            ) : (
              c.license
            )}
            ,{" "}
            <a href={c.page} target="_blank" rel="noopener noreferrer">
              Wikimedia Commons
            </a>
            , cropped
          </li>
        ))}
      </ul>
    </details>
  );
}
