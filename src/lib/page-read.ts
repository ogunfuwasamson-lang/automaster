import "server-only";
import { fetchPageWithStatus, gone } from "@/lib/apply-crawl";
import type { Round } from "@/lib/deadline";
import { logEvent } from "@/lib/events";
import type { GradeRule } from "@/lib/grades";
import { leftOut } from "@/lib/left-out";
import { pageFacts, prints, type Found, type LetterRule, type PageFacts, type Printed, type TestRule } from "@/lib/page-facts";
import { aboutIt, ownPages, ruleLinks } from "@/lib/page-links";
import { levelOf } from "@/lib/portal-check";
import { enqueue } from "@/lib/queue";
import { registeredSite } from "@/lib/school-sites";
import { hostOfUrl, hostRoot } from "@/lib/site-trust";
import { admin } from "@/lib/supabase/admin";

// a school's own pages, read again without a model: the rules the research didn't find, and whether the closing date we
// show is still printed there. UBC's date was wrong for weeks, and nothing looked at its page again (31 dec 2026). a page
// whose dates have changed goes to the library agent, which reads just those lines (agents/library read_dates).
// what was read is kept per programme in school_knowledge (kind "page_read"), with the sentence each answer came from

type Said<T> = Found<T> & { url: string };
export type Reading = {
  at: string; // the day
  status: "read" | "refused" | "gone" | "none"; // refused: the site won't show its pages to our server. none: no page of its own on file
  pages: string[];
  ielts?: Said<number>;
  toefl?: Said<number>;
  test?: Said<TestRule>;
  letter?: Said<LetterRule>;
  grade?: Said<GradeRule>;
  dates: Printed[]; // every closing date printed
  seen: { date: string; on: boolean } | null; // is the day we hold among them? null: no day, or no dates printed
  key: string; // the dates as one string: when it changes, the page has changed
  asked?: string; // the key a model last read
};
export const READ = "page_read";
// are the answers good enough to go on a programme? until they've been compared with what's already known (the same scores
// and test rules, read by the research), they're only kept beside it
export const TRUSTED = false;

const PAGES = 4; // at most, for one programme
const today = () => new Date().toISOString().slice(0, 10);

type Row = { id: string; school_id: string; name: string; degree: string | null; url: string | null; source_urls: string[] | null; deadlines: Round[] | null; schools: { name: string; website: string | null } | null };
const COLS = "id, school_id, name, degree, url, source_urls, deadlines, schools(name, website)";

// the next closing day we hold for a programme: what its page should still be printing
export const nextDay = (rounds: Round[] | null | undefined, day: string): string | null => (rounds ?? []).map((r) => r.date ?? "").filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= day).sort()[0] ?? null;

// every page's answers as one: the programme's own page speaks for it, and a page about the whole school only for the
// English rules, which are the same for everyone there. pure
export function merge(pages: { url: string; about: boolean; facts: PageFacts }[], held: string | null, day: string): Omit<Reading, "at" | "status"> {
  const first = <T>(pick: (f: PageFacts) => Found<T> | null, anyPage: boolean): Said<T> | undefined => {
    const from = pages.find((p) => p.about && pick(p.facts)) ?? (anyPage ? pages.find((p) => pick(p.facts)) : undefined);
    return from ? { ...pick(from.facts)!, url: from.url } : undefined;
  };
  const dates = new Map<string, Printed>();
  for (const p of pages) for (const d of p.facts.dates) if (!d.y || `${d.y}-${d.md}` >= `${Number(day.slice(0, 4)) - 1}-09-01`) dates.set(`${d.y ?? ""}-${d.md}`, dates.get(`${d.y ?? ""}-${d.md}`) ?? d);
  const list = [...dates.values()].slice(0, 20);
  const ahead = list.filter((d) => !d.y || `${d.y}-${d.md}` >= day);
  const out = { ielts: first((f) => f.ielts, true), toefl: first((f) => f.toefl, true), letter: first((f) => f.letter, true), test: first((f) => f.test, false), grade: first((f) => f.grade, false) };
  return {
    pages: pages.map((p) => p.url),
    ...Object.fromEntries(Object.entries(out).filter(([, v]) => v)),
    dates: list,
    // a page that prints no day still ahead says nothing about ours
    seen: held && ahead.length ? { date: held, on: prints(list, held) } : null,
    key: [...dates.keys()].sort().join(" "),
  };
}

// the school's own addresses: what's on file, or else the university on the official registers most of the sources are from
async function sitesOf(r: Row): Promise<string[]> {
  const site = r.schools?.website ? hostOfUrl(/^https?:/i.test(r.schools.website) ? r.schools.website : `https://${r.schools.website}`) : "";
  if (site || r.url) return [site].filter(Boolean);
  const { data } = await admin().from("hed_institutions").select("domain").eq("school_id", r.school_id).not("domain", "is", null).limit(3);
  if (data?.length) return data.map((x) => x.domain as string);
  const count = new Map<string, number>();
  for (const u of r.source_urls ?? []) if (await registeredSite(u).catch(() => false)) count.set(hostRoot(hostOfUrl(u)), (count.get(hostRoot(hostOfUrl(u))) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, 1).map(([h]) => h);
}

// the pages themselves: the programme's own first, then the ones it links to for its rules, when its own haven't said
export async function look(p: { name: string; degree: string | null; url: string | null; sources: string[] | null; sites: string[]; held: string | null }, day = today()): Promise<Omit<Reading, "at">> {
  const level = levelOf(p.degree, p.name);
  const starts = ownPages(p.url, p.sources, p.sites);
  const read: { url: string; about: boolean; facts: PageFacts; html: string }[] = [];
  const queue = [...starts], tried: string[] = [];
  let missing = 0;
  while (queue.length && tried.length < PAGES) {
    const url = queue.shift()!;
    if (tried.includes(url) || leftOut([url])) continue;
    tried.push(url);
    const { html, status } = await fetchPageWithStatus(url);
    if (!html) {
      if (gone(status)) missing++;
      continue;
    }
    read.push({ url, about: url === p.url || aboutIt(html, p.name), facts: pageFacts(html, level === "undergrad"), html });
    if (!queue.length) {
      const sofar = merge(read, p.held, day);
      if (!sofar.ielts || !sofar.test || !sofar.grade || !sofar.dates.length || sofar.seen?.on === false) queue.push(...ruleLinks(read[0].html, read[0].url, level, tried));
    }
  }
  return { status: read.length ? "read" : !starts.length ? "none" : tried.length && missing === tried.length ? "gone" : "refused", ...merge(read, p.held, day) };
}

// one programme on file, read now. nothing is written but the reading itself
export async function readProgramme(programId: string): Promise<Reading | null> {
  const db = admin();
  const { data } = await db.from("programs").select(COLS).eq("id", programId).maybeSingle();
  const r = data as unknown as Row | null;
  if (!r) return null;
  const { data: had } = await db.from("school_knowledge").select("value").eq("school_id", r.school_id).eq("kind", READ).eq("key", r.id).maybeSingle();
  const asked = (had?.value as Reading | undefined)?.asked, day = today();
  const reading: Reading = { at: day, ...(await look({ name: r.name, degree: r.degree, url: r.url, sources: r.source_urls, sites: await sitesOf(r), held: nextDay(r.deadlines, day) }, day)), ...(asked ? { asked } : {}) };
  const { error } = await db.from("school_knowledge").upsert({ school_id: r.school_id, kind: READ, key: r.id, value: reading, last_seen: new Date().toISOString() }, { onConflict: "school_id,kind,key" });
  if (error) throw new Error(`page reading: ${error.message}`);
  return reading;
}

// ---- which programmes are read, and when ----

const WEEK = 7, MONTH = 30, SOON = 60; // days
export type Due = { id: string; next: string | null; read: string | null; refused?: boolean };
// one that closes within 60 days is read every week, the rest every month; a site that won't answer, every month. the
// nearest closing day first. pure
export function toRead(rows: Due[], day: string, most: number): string[] {
  const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
  return rows
    .filter((r) => !r.read || days(r.read, day) >= (!r.refused && r.next && days(day, r.next) <= SOON ? WEEK : MONTH))
    .sort((a, b) => Number(!!a.read) - Number(!!b.read) || (a.next ?? "9999").localeCompare(b.next ?? "9999") || a.id.localeCompare(b.id))
    .slice(0, most)
    .map((r) => r.id);
}

const PASS = 20;
// every half hour: programmes on somebody's list, whose page is due a look. each is a job of its own, and none asks a model
export async function readPages(now = new Date()): Promise<number> {
  const db = admin(), day = now.toISOString().slice(0, 10);
  const { data: owner } = await db.from("profiles").select("id").eq("is_admin", true).order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (!owner) return 0;
  const { every, chunks } = await import("@/lib/paging");
  const apps = await every<{ program_id: string; target_deadline: string | null }>((a, b) =>
    db.from("applications").select("program_id, target_deadline").in("status", ["researching", "shortlisted", "preparing", "ready_for_review", "packet_approved"]).or(`target_deadline.is.null,target_deadline.gte.${day}`).order("id").range(a, b),
  );
  const next = new Map<string, string | null>();
  for (const a of apps) {
    const was = next.get(a.program_id);
    next.set(a.program_id, was === undefined ? a.target_deadline : [was, a.target_deadline].filter((d): d is string => !!d).sort()[0] ?? null);
  }
  const read = new Map<string, { at: string; refused: boolean }>();
  for (const ids of chunks([...next.keys()])) {
    const { data, error } = await db.from("school_knowledge").select("key, at:value->>at, status:value->>status").eq("kind", READ).in("key", ids).limit(1000);
    if (error) throw new Error(error.message);
    for (const x of (data ?? []) as unknown as { key: string; at: string; status: string }[]) read.set(x.key, { at: x.at, refused: x.status !== "read" });
  }
  const due = toRead([...next].map(([id, d]) => ({ id, next: d, read: read.get(id)?.at ?? null, refused: read.get(id)?.refused })), day, PASS);
  for (const id of due) await enqueue({ userId: owner.id as string, agent: "library", task: "read_page", payload: { programId: id }, idempotencyKey: `read_page:${id}:${day}` });
  return due.length;
}

// the page prints closing dates and ours isn't one of them, or we have none: a model reads those lines, once for each set of
// dates (agents/library read_dates). it waits while the AI is paused, like any other work that needs it
export async function askAboutDates(userId: string, programId: string, r: Reading): Promise<boolean> {
  if (r.status !== "read" || !r.dates.length || r.seen?.on || r.asked === r.key) return false;
  const ahead = r.dates.some((d) => !d.y || `${d.y}-${d.md}` >= r.at);
  if (!ahead) return false;
  await enqueue({ userId, agent: "library", task: "read_dates", payload: { programId }, idempotencyKey: `read_dates:${programId}:${r.key}`.slice(0, 400) });
  await logEvent({ userId, actor: "agent:library", action: "library.dates_differ", programId, context: { held: r.seen?.date ?? null, printed: r.dates.slice(0, 6).map((d) => `${d.y ?? "????"}-${d.md}`) } }).catch(() => "");
  return true;
}
