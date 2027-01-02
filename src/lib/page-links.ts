// which of a school's pages to read for its rules, and which of their links to follow: the programme's own page, then the
// ones that say who gets in, in which English score, and by when. pure
import { hostOfUrl, sameSite } from "@/lib/site-trust";
import { linesOf } from "@/lib/page-facts";
import { wrongAudience, type Level } from "@/lib/portal-check";

const FILE = /\.(pdf|docx?|xlsx?|pptx?|zip|jpe?g|png|gif|svg|mp4|ics)(\?|#|$)/i;

// the school's own pages among everything the research read, the programme's first. sources are often somebody else's
// listing: only an address on the school's site says the school's rules
export function ownPages(url: string | null | undefined, sources: string[] | null | undefined, sites: string[], most = 3): string[] {
  const home = hostOfUrl(url);
  const hosts = [home, ...sites].filter(Boolean);
  const out: string[] = [];
  for (const u of [url, ...(sources ?? [])]) {
    const host = hostOfUrl(u);
    if (!u || !host || FILE.test(u) || !hosts.some((h) => sameSite(h, host))) continue;
    const bare = u.replace(/#.*$/, "");
    if (!out.includes(bare)) out.push(bare);
    if (out.length >= most) break;
  }
  return out;
}

// the words that make a programme's name its own: "MSc Finance and Technology" -> finance, technology
const PLAIN = new Set("and the of for in with a an to science sciences studies programme program degree master masters bachelor bachelors msc ma mba ms bsc ba phd doctor doctorate full time part honours hons online international year years one two taught research graduate postgraduate undergraduate school faculty department".split(" "));
const ownWords = (s: string) => [...new Set(s.toLowerCase().replace(/\([^)]*\)/g, " ").normalize("NFKD").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !PLAIN.has(w)))];

// is this page about this programme, or about the whole school? its title or a heading says so. an MBA's page says "MBA"
export function aboutIt(html: string, programme: string): boolean {
  const heads = [...html.matchAll(/<(title|h1|h2)\b[^>]*>([\s\S]*?)<\/\1>/gi)].slice(0, 12).map((m) => linesOf(m[2]).join(" ")).join(" ").toLowerCase();
  const mba = /\bmba\b|business administration/i;
  if (mba.test(programme)) return mba.test(heads);
  const words = ownWords(programme);
  return words.length > 0 && words.every((w) => heads.includes(w));
}

const GOOD: [RegExp, number][] = [
  [/\b(entry|admissions?|academic|eligibility) (requirements?|criteria)\b|\brequirements?\b|\beligibility\b/i, 6],
  [/\benglish( language)?( proficiency| requirements?| tests?)?\b|\blanguage requirements?\b/i, 5],
  [/\b(deadlines?|key dates|important dates|application dates|when to apply|closing dates?)\b/i, 6],
  [/\bhow to apply\b|\bapplication process\b|\badmissions?\b/i, 3],
  [/\b(graduate|postgraduate|master'?s|undergraduate|international)\b/i, 1],
];
const BAD = /\b(news|events?|blog|podcast|webinars?|open days?|visit|tours?|faq|brochure|prospectus|accommodation|housing|jobs?|careers?|staff|alumni|donate|giving|privacy|cookies?|accessibility|sitemap|log ?in|sign ?in|visa|refunds?|scholarships?|fees?|tuition)\b/i;

// the links on a page that lead to its rules, best first, on the same site
export function ruleLinks(html: string, base: string, level: Level, seen: string[], most = 2): string[] {
  const here = hostOfUrl(base), found = new Map<string, number>();
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = /href\s*=\s*["']([^"']+)["']/i.exec(m[1])?.[1];
    if (!href || /^(mailto:|tel:|javascript:|#)/i.test(href)) continue;
    let url: string;
    try {
      url = new URL(href.replace(/&amp;/g, "&"), base).toString().replace(/#.*$/, "");
    } catch {
      continue;
    }
    if (!/^https?:/i.test(url) || FILE.test(url) || seen.includes(url) || !sameSite(hostOfUrl(url), here)) continue;
    const text = linesOf(m[2]).join(" ").slice(0, 100);
    if (!text || BAD.test(text) || wrongAudience(`${text} ${new URL(url).pathname}`, level)) continue;
    const score = GOOD.reduce((a, [re, n]) => a + (re.test(text) ? n : 0), 0);
    if (score >= 3) found.set(url, Math.max(found.get(url) ?? 0, score));
  }
  return [...found].sort((a, b) => b[1] - a[1]).slice(0, most).map(([u]) => u);
}
