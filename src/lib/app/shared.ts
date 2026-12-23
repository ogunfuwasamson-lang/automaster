import "server-only";
import { looksFor, lookOf, type Look } from "@/lib/app/looks";
import { daysTo } from "@/lib/deadline";
import { decidesIn } from "@/lib/decision-words";
import type { Auth } from "@/lib/app/http";

// what every screen of the apps shares. dates leave here as "2027-01-31" or an ISO time and the phone words them in
// its own zone and language; sentences about an application come from the same lib/ functions as the website

export type School = { id: string; name: string; short: string; city: string | null; country: string | null; look: Look };
type RawSchool = { id: string; name: string; city?: string | null; country?: string | null };

// "Kingsbridge University, School of Business" -> "Kingsbridge"
export function shortName(name: string): string {
  const base = name.split(",")[0].replace(/\s*\([^)]*\)/g, "").trim();
  const cut = base.replace(/\s+(University|College|Institute)$/i, "").trim();
  return cut.length >= 3 && !/^(the|state|national|open|new|city|technical)$/i.test(cut) ? cut : base;
}

export type Book = { of(s: RawSchool): School };
const idOf = (s: RawSchool) => s.id ?? s.name; // the design preview's schools have no id

// the applicant's schools with their looks. two that shorten to the same word ("Boston University", "Boston
// College") both keep their full name
export async function schoolBook(sb: Auth["sb"]): Promise<Book> {
  const { data } = await sb.from("applications").select("created_at, programs(schools(id, name))").order("created_at").limit(1000);
  const mine = ((data ?? []) as unknown as { created_at: string; programs: { schools: { id: string; name: string } | null } | null }[]).flatMap((a) => (a.programs?.schools ? [{ id: idOf(a.programs.schools), name: a.programs.schools.name, at: a.created_at ?? "" }] : []));
  return bookOf(mine);
}

export function bookOf(mine: { id: string; name: string; at: string }[]): Book {
  const looks = looksFor(mine);
  const seen = new Map<string, Set<string>>();
  for (const s of mine) seen.set(shortName(s.name), (seen.get(shortName(s.name)) ?? new Set()).add(s.id));
  return {
    of: (s) => ({
      id: idOf(s),
      name: s.name,
      short: (seen.get(shortName(s.name))?.size ?? 0) > 1 ? s.name.split(",")[0].trim() : shortName(s.name),
      city: s.city ?? null,
      country: s.country ?? null,
      look: looks.get(idOf(s)) ?? lookOf(idOf(s)),
    }),
  };
}

// which application each of these addresses is about: its own page, a question from the agents, or a conversation
export async function appsBehind(sb: Pick<Auth["sb"], "from">, userId: string, hrefs: (string | null | undefined)[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const asks = new Map<string, string>();
  const talks = new Map<string, string>();
  for (const h of hrefs) {
    if (!h) continue;
    const app = /^\/applications\/([\w-]{1,80})/.exec(h)?.[1];
    const ask = decidesIn(h);
    const talk = /^\/messages\?t=([\w-]{1,80})/.exec(h)?.[1];
    if (app) out.set(h, app);
    else if (ask) asks.set(ask, h);
    else if (talk) talks.set(talk, h);
  }
  const [q, t] = await Promise.all([
    asks.size ? sb.from("approvals").select("id, application_id").eq("user_id", userId).in("id", [...asks.keys()].slice(0, 100)) : null,
    talks.size ? sb.from("threads").select("id, application_id").eq("user_id", userId).in("id", [...talks.keys()].slice(0, 100)) : null,
  ]);
  for (const r of q?.data ?? []) if (r.application_id) out.set(asks.get(r.id as string)!, r.application_id as string);
  for (const r of t?.data ?? []) if (r.application_id) out.set(talks.get(r.id as string)!, r.application_id as string);
  return out;
}

// a row's id from the address: anything else isn't worth asking the database about
export const isId = (s: string) => /^[\w -]{1,80}$/.test(s);
export const todayIso = () => new Date().toISOString().slice(0, 10);
export const daysLeft = (date: string | null | undefined, today = todayIso()) => (date ? daysTo(date, today) : null);

export const NOT_ESSAYS = ["strategy", "fee_plan", "funding_plan", "video_or_interview"];
export type ArtRow = { kind: string; current_version: number; artifact_versions: { version: number; critique?: { status?: string } | null; user_approved_at: string | null }[] };

export function essayCount(arts: ArtRow[] | null | undefined): { total: number; done: number; ready: number } {
  const essays = (arts ?? []).filter((x) => !NOT_ESSAYS.includes(x.kind));
  const cur = (x: ArtRow) => x.artifact_versions.find((v) => v.version === x.current_version);
  const done = essays.filter((x) => cur(x)?.user_approved_at).length;
  return { total: essays.length, done, ready: essays.filter((x) => !cur(x)?.user_approved_at && cur(x)?.critique?.status === "ready").length };
}

// the first name they want to be called: what they told the forms, else the first word of their name
export function firstNameOf(portal: unknown, fullName: string | null | undefined): string | null {
  return ((portal as { preferred_name?: string } | null)?.preferred_name || fullName?.trim().split(/\s+/)[0] || "").trim() || null;
}
export const initialsOf = (name: string | null | undefined, email?: string | null) =>
  (name ?? "").trim().split(/\s+/).filter(Boolean).filter((_, i, a) => i === 0 || i === a.length - 1).map((w) => w[0]!.toUpperCase()).join("") || (email?.[0] ?? "I").toUpperCase();

export const sentence = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
