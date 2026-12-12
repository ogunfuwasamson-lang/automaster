import { XML_HEADERS, pageEntries, urlsetXml } from "@/lib/sitemap-pages";

// the site's own pages: library, features, legal (the database-built pages have their own sitemaps)
export const dynamic = "force-static";

export function GET() {
  return new Response(urlsetXml(pageEntries()), { headers: XML_HEADERS });
}
