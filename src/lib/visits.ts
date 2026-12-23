// Every page visit, anonymously (supabase/migrations/0040_visits.sql): what the beacon (components/visit-beacon)
// sends is turned into one row here. Pure functions, so they're tested without a request.

export const VISIT_SESSION_COOKIE = "iv_sid";
export const SESSION_IDLE_S = 30 * 60; // a visit session ends after 30 minutes without a page

// the EU and EEA, the UK and Switzerland: a cookie that isn't needed to run the site takes consent there, so visits are
// counted without one (audit, 23 dec 2026)
const CONSENT_FIRST = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH".split(" "));
export const cookieFree = (country: string | null | undefined) => CONSENT_FIRST.has((country ?? "").toUpperCase());

// crawlers, link previews and uptime checks: not visitors
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternalhit|embedly|pingdom|uptime|monitor|curl|wget|python-requests|axios|node-fetch|go-http/i;
export const isBot = (ua: string) => !ua || BOT.test(ua);

export function deviceOf(ua: string): "mobile" | "tablet" | "desktop" {
  if (/iPad|Tablet|Nexus (7|9|10)|SM-T\d|Kindle|Silk/i.test(ua)) return "tablet";
  if (/Mobi|Android|iPhone|iPod|Opera Mini|IEMobile/i.test(ua)) return "mobile";
  return "desktop";
}

// the app whose built-in browser this is, when its user agent says (Telegram on iPhone opens links in a Safari
// view that looks like Safari, so it shows as "none" there)
export function inAppOf(ua: string): string | null {
  if (/Telegram/i.test(ua)) return "telegram";
  if (/Instagram/i.test(ua)) return "instagram";
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return "facebook";
  if (/musical_ly|BytedanceWebview|TikTok|trill_/i.test(ua)) return "tiktok";
  if (/LinkedInApp/i.test(ua)) return "linkedin";
  if (/Snapchat/i.test(ua)) return "snapchat";
  if (/\bTwitter|TwitterAndroid/i.test(ua)) return "x";
  if (/WhatsApp/i.test(ua)) return "whatsapp";
  if (/; wv\)/.test(ua)) return "android-app";
  return null;
}

// the referring site's host, unless it's this site or empty
export function referrerHost(ref: string | undefined, ownHost: string): string | null {
  if (!ref) return null;
  try {
    const h = new URL(ref).hostname.replace(/^www\./, "").toLowerCase();
    if (!h || h === ownHost.replace(/^www\./, "")) return null;
    if (h === "t.me" || h.endsWith("telegram.org")) return "telegram";
    if (/(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(h)) return "facebook";
    if (/(^|\.)instagram\.com$/.test(h)) return "instagram";
    if (/(^|\.)(t\.co|twitter\.com|x\.com)$/.test(h)) return "x";
    if (/(^|\.)(linkedin\.com|lnkd\.in)$/.test(h)) return "linkedin";
    if (/(^|\.)google\./.test(h)) return "google";
    return h.slice(0, 80);
  } catch {
    return null;
  }
}

// the signed-in user's id from the Supabase session cookie, without a network call: it's only used to link
// visits to the account they belong to, never to authorise anything
export function userIdFromCookies(cookies: { name: string; value: string }[]): string | null {
  const parts = cookies.filter((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (!parts.length) return null;
  let raw = parts.map((c) => c.value).join("");
  try {
    if (raw.startsWith("base64-")) raw = Buffer.from(raw.slice(7), "base64").toString("utf8");
    const session = JSON.parse(raw) as { access_token?: string } | [string];
    const token = Array.isArray(session) ? session[0] : session.access_token;
    if (!token) return null;
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as { sub?: string };
    return payload.sub && /^[0-9a-f-]{36}$/i.test(payload.sub) ? payload.sub : null;
  } catch {
    return null;
  }
}

const clip = (s: unknown, n: number) => (typeof s === "string" && s.trim() ? s.trim().slice(0, n) : null);

export type Beacon = { p?: unknown; r?: unknown; utm_source?: unknown; utm_medium?: unknown; utm_campaign?: unknown };

// the row for one beacon, or null when it isn't a page on this site
export function visitRow(b: Beacon, ctx: { visitor: string; session: string; newSession: boolean; userId: string | null; ua: string; country: string | null; ownHost: string }) {
  const path = clip(b.p, 300);
  if (!path || !path.startsWith("/")) return null;
  const country = ctx.country && /^[A-Z]{2}$/.test(ctx.country) && ctx.country !== "XX" && ctx.country !== "T1" ? ctx.country : null;
  return {
    visitor: ctx.visitor,
    session: ctx.session,
    new_session: ctx.newSession,
    user_id: ctx.userId,
    path,
    referrer: referrerHost(clip(b.r, 500) ?? undefined, ctx.ownHost),
    utm_source: clip(b.utm_source, 60)?.toLowerCase() ?? null,
    utm_medium: clip(b.utm_medium, 60)?.toLowerCase() ?? null,
    utm_campaign: clip(b.utm_campaign, 80) ?? null,
    country,
    device: deviceOf(ctx.ua),
    in_app: inAppOf(ctx.ua),
  };
}
