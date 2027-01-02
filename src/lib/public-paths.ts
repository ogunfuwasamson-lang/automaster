// the addresses anyone can open without signing in (the middleware sends everyone else to sign in). An entry covers
// itself and what's under it, segment by segment: "/ai" opens /ai and /ai/..., not /aid; "/match" opens /match/...,
// not /matches (review S5, dec 2026). An entry ending in "/" covers only what's under it; a file next to an entry
// ("/icon" -> /icon.svg) counts too. Pure, so it's tested.

// /api/runner authenticates with the extension key itself; it has no session cookie
export const PUBLIC = [
  "/login",
  "/auth",
  "/api/worker",
  "/api/email/news", // the signed "stop these emails" link in news emails (no sign-in)
  "/api/health",
  "/api/auth/email-link", // sends the sign-in link (no session yet, by definition)
  "/api/auth/email-code", // the same for the phone apps, as a six-digit code
  "/api/app/v1/config", // what a phone app needs before anyone signs in: public settings only
  "/api/runner/tasks",
  "/api/runner/sheet",
  "/api/runner/map",
  "/api/runner/file",
  "/api/runner/check",
  "/api/runner/report",
  "/api/runner/work",
  "/api/runner/engine", // the chrome extension's engine calls (extension key, no cookie)
  "/api/runner/panel", // the extension's side panel, history and status checks (extension key, no cookie)
  "/api/billing/webhook", // bachs (signed with our webhook secret, no cookie)
  "/api/billing/apple", // App Store notifications (signed by Apple; lib/apple-store checks every one)
  "/api/billing/google", // Google Play notifications from Pub/Sub (a secret token in the address; lib/google-store asks Google about every one)
  "/api/whatsapp/webhook", // Meta's WhatsApp webhook (signed with the app secret, no cookie)
  "/api/telegram/webhook", // the Telegram bot's messages (a secret word only Telegram has, in a header, no cookie; lib/telegram)
  "/api/mail/push", // Gmail push notifications from Pub/Sub (a secret token in the address, no cookie; lib/gmail-push)
  "/pricing",
  "/how-it-works",
  "/after-admission",
  "/families",
  "/countries",
  "/privacy",
  "/terms",
  "/support", // how to reach a person: the address both stores show on the app's page
  "/delete-account", // how to delete an account, and what goes: Google Play asks for an address anyone can open
  // search engines and AI crawlers: the sitemap, robots rules, llms.txt and the share-card images
  "/robots.txt",
  "/sitemap.xml",
  "/sitemap-pages.xml", // the site's own pages, listed in the sitemap index at /sitemap.xml
  "/llms.txt",
  "/llms-full.txt",
  "/001a4b28caf4a499498bf53b8c331098.txt", // the IndexNow key file (src/lib/indexnow.ts)
  // the public library: guides, scholarship profiles and the about page
  "/guides",
  "/scholarships",
  "/about",
  "/features", // what the agents do, one page per feature (25 nov 2026: was missing here, so visitors and crawlers got the sign-in page)
  "/universities",
  "/schools",
  "/study-abroad",
  "/fr",
  "/es",
  "/pt",
  "/ar",
  "/glossary",
  "/tools",
  "/programmes", // programme lists built from the checked library, and the deadline calendar
  "/deadlines",
  "/funding", // the funding catalog's public pages: awards open to international students, by country and deadline
  "/s/", // a programme an applicant shared with a friend: its page, link preview and status image
  "/p/", // the progress page an applicant shared with family or a sponsor (a revocable token, progress only)
  "/match", // the public programme matcher, and its library lookup (no account, nothing stored)
  "/api/public/",
  "/mcp", // Ivyward's MCP server for ChatGPT, Claude and other assistants (read-only, no sign-in)
  "/ai", // the MCP server's public documentation page
  "/.well-known/",
  "/md/",
  "/alerts",
  "/api/alerts",
  "/api/csp-report", // browsers report script-policy violations here, signed in or not (lib/csp)
  "/embed",
  "/ambassadors",
  "/api/ambassadors",
  "/c/", // a creator's tracked link (lib/creators): counts the visit, then the home page
  "/creator-terms", // the creator partnership's terms, readable before applying
  "/opengraph-image",
  "/twitter-image",
  "/icon",
  "/apple-icon",
];

// the pages behind the sign-in, by their first part. An address that's in neither list doesn't exist, and gets "Page not
// found" instead of the sign-in page. tests/public-paths.test.ts reads src/app and fails when a new page is in neither
export const SIGNED_IN = ["admin", "agents", "applications", "connect-chrome", "creator", "credits", "dashboard", "documents", "get-app", "interview", "journey", "logins", "messages", "move", "onboarding", "practice", "profile", "reports", "settings", "shortlist", "unlock"];
export const isAppPath = (path: string) => SIGNED_IN.includes(path.split("/")[1] ?? "");

export function isPublicPath(path: string): boolean {
  if (path === "/") return true;
  return PUBLIC.some((p) => (p.endsWith("/") ? path.startsWith(p) : path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}.`)));
}
