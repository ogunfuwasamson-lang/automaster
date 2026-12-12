import { describe, it, expect } from "vitest";
import { CHILD_SITEMAPS, pageEntries, sitemapIndexXml, urlsetXml } from "@/lib/sitemap-pages";
import { isPublicPath } from "@/lib/public-paths";

// the sitemap index and the site's own pages (Semrush site audit, 12 dec 2026)
describe("sitemaps", () => {
  it("index lists the pages sitemap and the three database-built ones", () => {
    const xml = sitemapIndexXml();
    expect(xml).toContain("<sitemapindex");
    for (const p of CHILD_SITEMAPS) expect(xml).toContain(`${p}</loc>`);
  });
  it("never stamps the build time as lastmod", () => {
    // every lastmod comes from a content date ("2026-11-30" -> noon UTC), never from new Date()
    const built = pageEntries().filter((e) => e.lastModified && !new Date(e.lastModified).toISOString().endsWith("T12:00:00.000Z"));
    expect(built.map((e) => e.url)).toEqual([]);
  });
  it("leaves lastmod out when there is no date", () => {
    expect(urlsetXml([{ url: "https://x.test/a" }, { url: "https://x.test/b", lastModified: "2026-11-30" }])).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>https://x.test/a</loc></url>\n<url><loc>https://x.test/b</loc><lastmod>2026-11-30</lastmod></url>\n</urlset>\n',
    );
  });
  it("every sitemap opens without signing in", () => {
    expect(["/sitemap.xml", ...CHILD_SITEMAPS].filter((p) => !isPublicPath(p))).toEqual([]);
  });
});
