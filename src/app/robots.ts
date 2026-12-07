import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

// public pages are open to every crawler, AI assistants' included (that's how Ivyward shows up in their answers).
// the api, admin and sign-in callbacks stay out. the signed-in app isn't blocked here (7 dec 2026: Search Console
// flagged /dashboard as "Blocked by robots.txt"): a crawler that follows a link to it is sent to the sign-in page, and
// every app page says noindex in its headers (next.config.ts), which is how Google wants pages kept out of its index
const PRIVATE = ["/api/", "/admin", "/auth/"];
const AI_CRAWLERS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot", "Applebot-Extended", "Bingbot", "Googlebot", "DuckAssistBot", "meta-externalagent", "Meta-ExternalFetcher", "Amazonbot", "MistralAI-User", "cohere-ai", "YouBot", "CCBot", "Bytespider", "PetalBot"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: PRIVATE }, ...AI_CRAWLERS.map((userAgent) => ({ userAgent, allow: "/", disallow: PRIVATE }))],
    sitemap: [`${SITE.url}/sitemap.xml`, `${SITE.url}/schools/sitemap.xml`, `${SITE.url}/programmes/sitemap.xml`, `${SITE.url}/funding/sitemap.xml`],
    host: SITE.url,
  };
}
