import { SITE } from "@/lib/site";
import { publicFunding } from "@/lib/funding-public";
import { countrySlug, fundingPath } from "@/lib/funding-pages";

// the funding catalog's own sitemap (thousands of pages, read from the database), listed in robots.txt. Built on
// request (the build can't reach the database) from the catalog kept in memory for an hour
export const dynamic = "force-dynamic";

export async function GET() {
  const all = await publicFunding();
  // publicFunding() gives [] when the catalog query fails or times out (12 dec 2026: the live sitemap listed only the
  // two hub pages). say the sitemap is unavailable instead, so crawlers keep the last good copy and retry
  if (!all.length) return new Response("funding catalog unavailable, try again shortly\n", { status: 503, headers: { "retry-after": "600" } });
  const countries = [...new Set(all.flatMap((r) => r.host_countries ?? []))];
  const urls: [string, string][] = [
    ["/funding", ""],
    ["/funding/deadlines", ""],
    ...countries.map((c) => [`/funding/in/${countrySlug(c)}`, ""] as [string, string]),
    ...all.map((r) => [fundingPath(r.slug), (r.checked_at ?? "").slice(0, 10)] as [string, string]),
  ];
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(([p, d]) => `<url><loc>${esc(SITE.url + p)}</loc>${d ? `<lastmod>${d}</lastmod>` : ""}</url>`)
    .join("\n")}\n</urlset>\n`;
  return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
