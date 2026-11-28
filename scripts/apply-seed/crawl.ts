// for each school in the list: where its master's and doctoral applications start (the same crawler and page check
// the form-filling agent uses, src/lib/apply-crawl and portal-check), which application system it runs, and what its
// own how-to-apply pages say the application asks for. plain http, no browser, no model. one JSON line per school.
// run: npx tsx --conditions=react-server scripts/apply-seed/crawl.ts schools.json results.jsonl [concurrency]
import { appendFileSync, readFileSync, existsSync } from "node:fs";
import { crawlForApply, fetchPageWithStatus, scoreLinks } from "@/lib/apply-crawl";
import { portalVerdict, type Level } from "@/lib/portal-check";
import { platformOf } from "@/lib/portal-platforms";

type School = { key: string; country: string; name: string; website: string; admissions_url?: string | null; application_url?: string | null };

const [listPath, outPath, conc = "12"] = process.argv.slice(2);
const schools = JSON.parse(readFileSync(listPath, "utf8")) as School[];
const done = new Set(existsSync(outPath) ? readFileSync(outPath, "utf8").split("\n").filter(Boolean).map((l) => (JSON.parse(l) as { key: string }).key) : []);

// where graduate admissions usually live, by country. tried first; the ones that answer become crawl starts
const PATHS: Record<string, { master: string[]; doctoral: string[] }> = {
  US: { master: ["/graduate", "/admissions/graduate", "/graduate-admissions", "/academics/graduate", "/grad"], doctoral: ["/graduate", "/admissions/graduate", "/graduate-admissions"] },
  GB: { master: ["/study/postgraduate", "/postgraduate", "/study/postgraduate-taught", "/study/postgraduate/apply", "/postgraduate/apply", "/study/postgraduate/how-to-apply"], doctoral: ["/study/postgraduate-research", "/research-degrees", "/postgraduate/research", "/study/research-degrees", "/study/postgraduate/research"] },
  CA: { master: ["/graduate-studies", "/gradstudies", "/graduate", "/future-students/graduate", "/admissions/graduate"], doctoral: ["/graduate-studies", "/gradstudies", "/graduate"] },
  AU: { master: ["/study/how-to-apply", "/study/postgraduate", "/international/apply", "/study/international/apply", "/study/apply", "/future-students/postgraduate"], doctoral: ["/research/degrees", "/study/research", "/research/higher-degree-research", "/study/research-degrees", "/graduate-research"] },
  DE: { master: ["/en/studies/applying", "/en/study/application", "/en/studies/application", "/en/study/applying", "/en/international/study", "/en/studium/bewerbung"], doctoral: ["/en/research/doctorate", "/en/research/early-career-researchers", "/en/doctoral-candidates", "/en/phd"] },
  FR: { master: ["/en/admissions", "/en/education/admissions", "/en/study/admission", "/en/international/admission", "/en/programmes/admissions"], doctoral: ["/en/research/doctorate", "/en/doctorate", "/en/phd", "/en/research/phd"] },
};
const GENERIC = { master: ["/admissions", "/en/admissions", "/apply", "/study/apply", "/graduate", "/en/study", "/en/education/master", "/masters"], doctoral: ["/phd", "/en/phd", "/doctoral", "/en/research/phd", "/graduate"] };
const SUBS: Record<string, string[]> = { US: ["grad", "graduate", "gradschool", "gradadmissions", "apply"], CA: ["grad", "gradstudies", "graduate"] };

const strip = (h: string) =>
  h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;|&rsquo;/g, "'").replace(/\s+/g, " ").trim();

const sentences = (t: string, re: RegExp, max = 3) => {
  const out: string[] = [];
  for (const m of t.matchAll(new RegExp(`[^.!?]{0,160}${re.source}[^.!?]{0,160}[.!?]?`, re.flags.includes("g") ? re.flags : `${re.flags}g`))) {
    const s = m[0].trim().replace(/\s+/g, " ").slice(0, 260);
    if (!out.includes(s)) out.push(s);
    if (out.length >= max) break;
  }
  return out;
};

// what a how-to-apply page says the application asks for. each item keeps the sentence it came from
function requirements(text: string) {
  const has = (re: RegExp) => re.test(text);
  const docs: Record<string, boolean> = {
    transcripts: has(/\btranscripts?\b|academic records?|mark ?sheets?/i),
    degree_certificate: has(/degree certificates?|diploma (certificate|copy)|proof of (your )?degree/i),
    cv: has(/\b(CV|curriculum vitae|r[ée]sum[ée])\b/),
    statement_of_purpose: has(/statement of purpose|statement of intent|purpose statement/i),
    personal_statement: has(/personal statement/i),
    motivation_letter: has(/motivation(al)? letter|letter of motivation/i),
    research_proposal: has(/research proposal/i),
    writing_sample: has(/writing sample/i),
    portfolio: has(/\bportfolio\b/i),
    references: has(/letters? of (recommendation|reference)|recommendation letters?|\breferees?\b|\breferences?\b|recommenders?/i),
    english_test: has(/\b(IELTS|TOEFL|Duolingo|PTE Academic|Cambridge (C1|C2|English))\b/i),
    gre_gmat: has(/\b(GRE|GMAT)\b/),
    passport: has(/\bpassport\b/i),
    financial_proof: has(/proof of (funds|financial)|financial (statement|guarantee|documents?)|bank statement|affidavit of support|blocked account/i),
    interview: has(/\binterviews?\b/i),
    video: has(/video (essay|interview|statement)|kira/i),
    aps_certificate: has(/\bAPS\b|Akademische Prüfstelle/),
    uni_assist: has(/uni-assist|\bVPD\b/i),
  };
  const fee = [...text.matchAll(/(application|processing|apply|applicant) fee[^.]{0,90}?((?:US|CA|C|A|NZ|AU|S|HK)?\$|£|€|CHF|CAD|AUD|USD|EUR|GBP)\s?(\d{1,4}(?:[.,]\d{2})?)/gi)].map((m) => `${m[2]}${m[3]}`).slice(0, 3);
  const feeAlt = [...text.matchAll(/((?:US|CA|C|A|NZ|AU|S|HK)?\$|£|€)\s?(\d{2,3})(?:\.00)? (non-?refundable )?(application|processing) fee/gi)].map((m) => `${m[1]}${m[2]}`).slice(0, 3);
  const refs = text.match(/\b(one|two|three|four|1|2|3|4)\b[^.]{0,30}?(letters? of (recommendation|reference)|recommendation letters?|references|referees|recommenders)/i)?.[1]?.toLowerCase() ?? null;
  const ielts = text.match(/IELTS[^.]{0,80}?\b([5-8](?:\.[05])?)\b/)?.[1] ?? null;
  const toefl = text.match(/TOEFL[^.]{0,80}?\b(6\d|7\d|8\d|9\d|1[01]\d|120)\b/)?.[1] ?? null;
  const duolingo = text.match(/Duolingo[^.]{0,60}?\b(1[0-6]\d)\b/)?.[1] ?? null;
  const pte = text.match(/PTE[^.]{0,60}?\b([4-8]\d)\b/)?.[1] ?? null;
  return {
    documents: Object.entries(docs).filter(([, v]) => v).map(([k]) => k),
    fee: [...new Set([...fee, ...feeAlt])],
    fee_waiver: has(/fee waivers?|waive(d)? (the )?(application )?fee/i),
    references_count: refs ? ({ one: 1, two: 2, three: 3, four: 4 } as Record<string, number>)[refs] ?? Number(refs) : null,
    english: { ielts, toefl, duolingo, pte },
    evidence: {
      fee: sentences(text, /(application|processing) fee/i, 2),
      references: sentences(text, /(letters? of (recommendation|reference)|recommendation letters?|referees|recommenders)/i, 2),
      statement: sentences(text, /(statement of purpose|personal statement|motivation letter|letter of motivation|research proposal)/i, 2),
      english: sentences(text, /\b(IELTS|TOEFL|Duolingo)\b/, 2),
      deadline: sentences(text, /\b(deadline|closing date|apply by)\b/i, 3),
      account: sentences(text, /(create (an|your) account|register (for|an) account|online application (system|portal)|apply (online|via|through))/i, 2),
    },
  };
}

const host = (u: string) => new URL(u).hostname.replace(/^www\d?\./, "");

async function firstAnswering(urls: string[]) {
  const hits: { url: string; html: string }[] = [];
  await Promise.all(
    urls.map(async (url) => {
      const { html } = await fetchPageWithStatus(url);
      if (html && html.length > 2000 && !/page (was )?not found|error 404|404 not found/i.test(html.slice(0, 4000))) hits.push({ url, html });
    }),
  );
  return hits.sort((a, b) => urls.indexOf(a.url) - urls.indexOf(b.url));
}

async function research(s: School) {
  const base = s.website.replace(/\/+$/, "");
  const root = host(base);
  const p = PATHS[s.country] ?? GENERIC;
  const subs = (SUBS[s.country] ?? []).map((x) => `https://${x}.${root}`);
  const out: Record<string, unknown> = { key: s.key, name: s.name, country: s.country, website: s.website, at: new Date().toISOString() };
  const levels: Record<string, unknown> = {};
  const infoPages = new Map<string, string>();
  for (const level of ["master", "doctoral"] as Level[]) {
    const cands = [...subs, ...p[level as "master" | "doctoral"].map((x) => base + x), ...GENERIC[level as "master" | "doctoral"].map((x) => base + x)];
    const found = await firstAnswering([...new Set(cands)]);
    for (const f of found.slice(0, 3)) infoPages.set(f.url, f.html);
    const starts = [...found.slice(0, 4).map((f) => f.url), ...(s.application_url && level === "master" ? [s.application_url] : []), base];
    const c = await crawlForApply(starts, 24, level).catch((e) => ({ portal: null, best: null, visited: 0, error: String(e).slice(0, 120) }));
    levels[level] = {
      portal: c.portal,
      verdict: "verdict" in c ? c.verdict : null,
      platform: "platform" in c ? (c.platform ?? (c.portal ? platformOf(c.portal) : null)) : null,
      how_to_apply: c.best && !c.best.portal ? c.best.url : null,
      best_text: c.best?.text ?? null,
      starts: found.slice(0, 4).map((f) => f.url),
      visited: c.visited,
    };
    if (c.best && !c.best.portal) infoPages.set(c.best.url, "");
  }
  // the pages that explain the application: the crawler's best how-to-apply page, and the graduate pages' own
  // links named for requirements or how to apply
  const reqLinks = new Set<string>();
  for (const [url, html] of infoPages) {
    if (!html) {
      reqLinks.add(url);
      continue;
    }
    for (const l of scoreLinks(html, url)) {
      if (/requirement|how to apply|application (process|checklist|requirements|guide)|before you apply|documents|international (applicants|students)/i.test(l.text) && !l.portal && host(l.url).endsWith(root.split(".").slice(-2).join("."))) reqLinks.add(l.url);
      if (reqLinks.size >= 6) break;
    }
  }
  const pages: { url: string; level_hint: string | null; req: ReturnType<typeof requirements> }[] = [];
  for (const url of [...reqLinks].slice(0, 5)) {
    const html = infoPages.get(url) || (await fetchPageWithStatus(url)).html;
    if (!html) continue;
    const text = strip(html).slice(0, 120_000);
    if (text.length < 400) continue;
    const v = portalVerdict(url, html);
    if (v.verdict !== "info") continue;
    pages.push({ url, level_hint: /research|phd|doctor/i.test(url) ? "doctoral" : /taught|master|postgraduate|graduate/i.test(url) ? "master" : null, req: requirements(text) });
  }
  out.levels = levels;
  out.pages = pages;
  return out;
}

// a malformed answer from one school's server can trip an assertion inside node's http client and take the whole
// run down: note it and carry on with the other schools
process.on("uncaughtException", (e) => console.error(`uncaught: ${String(e).slice(0, 160)}`));
process.on("unhandledRejection", (e) => console.error(`unhandled: ${String(e).slice(0, 160)}`));

async function main() {
  const todo = schools.filter((s) => !done.has(s.key));
  console.log(`${todo.length} schools to research (${done.size} already done)`);
  let i = 0;
  let n = 0;
  const worker = async () => {
    while (i < todo.length) {
      const s = todo[i++];
      const t = Date.now();
      try {
        const r = await Promise.race([research(s), new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 240_000))]);
        appendFileSync(outPath, `${JSON.stringify(r)}\n`);
      } catch (e) {
        appendFileSync(outPath, `${JSON.stringify({ key: s.key, name: s.name, country: s.country, website: s.website, error: String(e).slice(0, 200) })}\n`);
      }
      n++;
      if (n % 25 === 0) console.log(`${n}/${todo.length} (${s.name}, ${Math.round((Date.now() - t) / 1000)}s)`);
    }
  };
  await Promise.all(Array.from({ length: Number(conc) }, worker));
  console.log("done");
}
main();
