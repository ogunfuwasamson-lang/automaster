import { XML_HEADERS, sitemapIndexXml } from "@/lib/sitemap-pages";

// the sitemap index (listed in robots.txt): points to the site's pages and the school, programme and funding
// sitemaps, so each file stays small and a slow database query can't hold up the rest
export const dynamic = "force-static";

export function GET() {
  return new Response(sitemapIndexXml(), { headers: XML_HEADERS });
}
