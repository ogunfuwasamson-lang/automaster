import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import { GUIDES, SCHOLARSHIPS } from "@/content";
import { UNIVERSITIES } from "@/content/universities";
import { ORIGINS, ORIGINS_UPDATED } from "@/content/countries";
import { allLocalUrls } from "@/content/i18n";
import { COUNTRY_PAGES } from "@/lib/country-pages";
import { FEATURES } from "@/lib/features";

// the site's own pages (served at /sitemap-pages.xml, listed in the sitemap index at /sitemap.xml). everything behind
// sign-in stays out (see robots.ts). lastmod is a real last-edited date or nothing: the old sitemap stamped most pages
// with the time it was built, so every crawl saw them all as changed and search engines learn to ignore lastmod
// (Semrush site audit, 12 dec 2026). library pages carry their content's `updated` date; app pages carry none.
export function pageEntries(): MetadataRoute.Sitemap {
  const latest = [...GUIDES.map((g) => g.updated), ...SCHOLARSHIPS.map((s) => s.updated)].sort().pop();
  const libDate = latest ? new Date(`${latest}T12:00:00Z`) : undefined;
  return [
    { url: `${SITE.url}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE.url}/pricing`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE.url}/how-it-works`, changeFrequency: "monthly", priority: 0.85 },
    { url: `${SITE.url}/after-admission`, changeFrequency: "monthly", priority: 0.85 },
    { url: `${SITE.url}/countries`, changeFrequency: "monthly", priority: 0.85 },
    ...COUNTRY_PAGES.map((c) => ({ url: `${SITE.url}/countries/${c.slug}`, changeFrequency: "monthly" as const, priority: 0.8 })),
    { url: `${SITE.url}/families`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE.url}/about`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE.url}/ai`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE.url}/features`, changeFrequency: "monthly", priority: 0.8 },
    ...FEATURES.map((f) => ({ url: `${SITE.url}/features/${f.slug}`, changeFrequency: "monthly" as const, priority: 0.8 })),
    { url: `${SITE.url}/guides`, lastModified: libDate, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE.url}/scholarships`, lastModified: libDate, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE.url}/universities`, lastModified: libDate, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE.url}/alerts`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE.url}/ambassadors`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE.url}/creator-terms`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${SITE.url}/glossary`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE.url}/tools/scholarship-finder`, lastModified: libDate, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE.url}/match`, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE.url}/programmes`, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE.url}/deadlines`, changeFrequency: "daily", priority: 0.85 },
    { url: `${SITE.url}/scholarships/deadlines`, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE.url}/funding`, changeFrequency: "daily", priority: 0.85 },
    { url: `${SITE.url}/funding/deadlines`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE.url}/study-abroad`, lastModified: new Date("2026-11-01T12:00:00Z"), changeFrequency: "weekly", priority: 0.85 },
    ...allLocalUrls().map((p) => ({ url: `${SITE.url}${p}`, lastModified: new Date("2026-11-01T12:00:00Z"), changeFrequency: "monthly" as const, priority: p.split("/").length <= 2 ? 0.85 : 0.75 })),
    ...ORIGINS.map((o) => ({ url: `${SITE.url}/study-abroad/${o.slug}`, lastModified: new Date(`${ORIGINS_UPDATED}T12:00:00Z`), changeFrequency: "monthly" as const, priority: 0.75 })),
    ...UNIVERSITIES.map((u) => ({ url: `${SITE.url}/universities/${u.slug}`, lastModified: new Date(`${u.updated}T12:00:00Z`), changeFrequency: "monthly" as const, priority: 0.7 })),
    ...GUIDES.map((g) => ({ url: `${SITE.url}/guides/${g.slug}`, lastModified: new Date(`${g.updated}T12:00:00Z`), changeFrequency: "monthly" as const, priority: 0.8 })),
    ...SCHOLARSHIPS.map((s) => ({ url: `${SITE.url}/scholarships/${s.slug}`, lastModified: new Date(`${s.updated}T12:00:00Z`), changeFrequency: "monthly" as const, priority: 0.7 })),
    { url: `${SITE.url}/privacy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE.url}/terms`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE.url}/support`, changeFrequency: "yearly", priority: 0.4 },
    { url: `${SITE.url}/delete-account`, changeFrequency: "yearly", priority: 0.2 },
  ];
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const day = (d: string | Date | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : "");

// one <urlset>, lastmod only where there is a real date
export function urlsetXml(entries: { url: string; lastModified?: string | Date }[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries
    .map((e) => `<url><loc>${esc(e.url)}</loc>${day(e.lastModified) ? `<lastmod>${day(e.lastModified)}</lastmod>` : ""}</url>`)
    .join("\n")}\n</urlset>\n`;
}

// the sitemap index at /sitemap.xml: the site's pages plus the three database-built sitemaps
export const CHILD_SITEMAPS = ["/sitemap-pages.xml", "/schools/sitemap.xml", "/programmes/sitemap.xml", "/funding/sitemap.xml"];

export function sitemapIndexXml(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${CHILD_SITEMAPS.map(
    (p) => `<sitemap><loc>${esc(SITE.url + p)}</loc></sitemap>`,
  ).join("\n")}\n</sitemapindex>\n`;
}

export const XML_HEADERS = { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" };
