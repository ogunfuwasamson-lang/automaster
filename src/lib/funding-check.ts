// the quarterly recheck of the funding catalog (agents/funding): the pure parts, kept here so they can be tested.
// a record is re-read on its own source page; an unchanged page (same text hash) costs nothing but a fetch, a changed
// one is read again by the cheap model, and a change that matters on a big award goes to the expert model. nothing is
// changed without the page's own words for it (quoteOnPage), the rule the collectors follow too (scripts/funding).
import { createHash } from "node:crypto";

export const RECHECK_DAYS = 90;
// a change to one of these is worth a second look on a big award
export const KEY_FIELDS = ["amount_min", "amount_max", "currency", "deadline", "still_offered"] as const;
export const BIG_AWARD_USD = 20_000;

const ENTITIES: Record<string, string> = {
  nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", euro: "€", pound: "£", yen: "¥", cent: "¢", copy: "©", reg: "®", deg: "°",
  ndash: "–", mdash: "—", hellip: "…", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", middot: "·", bull: "•",
  eacute: "é", egrave: "è", ecirc: "ê", euml: "ë", aacute: "á", agrave: "à", acirc: "â", auml: "ä", atilde: "ã", aring: "å", ccedil: "ç",
  iacute: "í", igrave: "ì", icirc: "î", iuml: "ï", oacute: "ó", ograve: "ò", ocirc: "ô", ouml: "ö", otilde: "õ", oslash: "ø", uacute: "ú",
  ugrave: "ù", ucirc: "û", uuml: "ü", ntilde: "ñ", szlig: "ß", Eacute: "É", Agrave: "À", Ccedil: "Ç", Ouml: "Ö", Uuml: "Ü", Auml: "Ä",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e] ?? ENTITIES[e.toLowerCase()] ?? m;
  });
}

// a page's readable text: tags, scripts and styles out, entities decoded, whitespace collapsed
export function pageText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

// every string in a JSON document, in order (a data service's answer, or the data a page carries for its scripts)
function jsonStrings(v: unknown, out: string[] = []): string[] {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) for (const x of v) jsonStrings(x, out);
  else if (v && typeof v === "object") for (const x of Object.values(v)) jsonStrings(x, out);
  return out;
}

const decodeAttr = (s: string) => s.replace(/&quot;/g, '"').replace(/&#039;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

// what a source page says, however it's served: a JSON answer (Campus France's data service), an HTML page, and the
// data an HTML page hands its scripts (Study Australia's pages carry the award in a data-page attribute)
export function readable(body: string, contentType = ""): string {
  const t = body.trimStart();
  if (/json/i.test(contentType) || t.startsWith("{") || t.startsWith("[")) {
    try {
      return pageText(jsonStrings(JSON.parse(body)).join(" \n "));
    } catch {
      /* not JSON after all: read it as a page */
    }
  }
  const parts = [pageText(body)];
  for (const m of body.matchAll(/\bdata-page="([^"]+)"/g)) {
    try {
      parts.push(pageText(jsonStrings(JSON.parse(decodeAttr(m[1]))).join(" \n ")));
    } catch {
      /* not JSON */
    }
  }
  return parts.join(" ");
}

export function textHash(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

// the collectors' matching rule (scripts/funding/common.py norm_for_match): letters and digits only, lower case,
// accents dropped, so a quote survives different spacing and punctuation but not different words
export function normForMatch(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// letters and digits in order, spacing ignored: the collectors and this agent join a page's inline pieces differently
export function quoteOnPage(quote: string | null | undefined, text: string): boolean {
  const q = normForMatch(quote ?? "").replace(/ /g, "");
  return q.length > 0 && normForMatch(text).replace(/ /g, "").includes(q);
}

// robots.txt for one user agent, with the * and $ patterns crawlers use; the longest matching rule wins
export function robotsAllows(robots: string, url: string, agent: string): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let cur: { agents: string[]; rules: { allow: boolean; path: string }[] } | null = null;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const i = line.indexOf(":");
    if (i < 0) continue;
    const k = line.slice(0, i).trim().toLowerCase();
    const v = line.slice(i + 1).trim();
    if (k === "user-agent") {
      if (!cur || cur.rules.length) {
        cur = { agents: [], rules: [] };
        groups.push(cur);
      }
      cur.agents.push(v.toLowerCase());
    } else if ((k === "allow" || k === "disallow") && cur) {
      cur.rules.push({ allow: k === "allow", path: v });
    }
  }
  const me = agent.toLowerCase();
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && me.includes(a)));
  const rules = (mine.length ? mine : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  const u = new URL(url);
  const target = u.pathname + u.search;
  let best = -1;
  let allowed = true;
  for (const r of rules) {
    if (!r.path) continue; // "Disallow:" with nothing allows everything
    const end = r.path.endsWith("$");
    const body = (end ? r.path.slice(0, -1) : r.path).replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    if (new RegExp(`^${body}${end ? "$" : ""}`).test(target) && r.path.length > best) {
      best = r.path.length;
      allowed = r.allow;
    }
  }
  return allowed;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

// when to look again: a quarter from now, or the day after a deadline that falls sooner (so its status turns over
// on time and the next round's date can be read)
export function nextCheckAt(deadline: string | null | undefined, now = new Date()): string {
  const quarter = new Date(now.getTime() + RECHECK_DAYS * 86_400_000);
  if (deadline && /^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
    const after = new Date(`${deadline}T00:00:00Z`);
    after.setUTCDate(after.getUTCDate() + 1);
    if (after > now && after < quarter) return after.toISOString();
  }
  return quarter.toISOString();
}

// a record's status from its dates (the collectors' status_for)
export function statusFor(r: { deadline?: string | null; rolling?: boolean | null; opens_on?: string | null; status?: string | null }, now = new Date()): string {
  if (r.status === "discontinued") return "discontinued";
  if (r.rolling) return "rolling";
  const today = iso(now);
  if (r.opens_on && r.opens_on > today) return "upcoming";
  if (!r.deadline) return "unknown";
  return r.deadline >= today ? "open" : "closed";
}

export interface Proposal {
  still_offered: boolean;
  amount_min: number | null;
  amount_max: number | null;
  currency: string | null;
  deadline: string | null;
  evidence: Record<string, string>;
}

// what the re-read changed, field by field, keeping only changes whose quote is on the page
export function verifiedChanges(old: Record<string, unknown>, p: Proposal, text: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const same = (a: unknown, b: unknown) => (a ?? null) === (b ?? null) || (typeof a === "number" && typeof b === "number" && Math.abs(a - b) < 0.5);
  for (const f of ["amount_min", "amount_max", "currency", "deadline"] as const) {
    if (p[f] === null || p[f] === undefined || same(old[f], p[f])) continue;
    const quote = p.evidence[f] ?? (f === "currency" ? (p.evidence.amount_max ?? p.evidence.amount_min) : undefined);
    if (f === "deadline" && !/^\d{4}-\d{2}-\d{2}$/.test(String(p[f]))) continue;
    if (quoteOnPage(quote, text)) out[f] = p[f];
  }
  if (!p.still_offered && quoteOnPage(p.evidence.still_offered, text)) out.still_offered = false;
  return out;
}

// a change that matters (money, dates, the award ending) on an award big enough to be worth the expert's look
export function needsExpert(old: { amount_usd?: number | null; full_funding?: boolean | null }, changes: Record<string, unknown>): boolean {
  const key = Object.keys(changes).some((k) => (KEY_FIELDS as readonly string[]).includes(k));
  if (!key) return false;
  if (changes.still_offered === false) return true;
  return (old.amount_usd ?? 0) >= BIG_AWARD_USD || !!old.full_funding;
}

// a record whose deadline has passed but which lists a later date (a second application window, a later round): the
// next one, so the daily sweep moves the deadline on instead of closing the record. null when none is left
export function nextDeadline(deadlines: { date: string }[] | null | undefined, today: string): string | null {
  const later = (deadlines ?? []).map((d) => d.date).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today).sort();
  return later[0] ?? null;
}
