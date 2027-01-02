import "server-only";
import { createHash } from "node:crypto";
import { isEmail } from "@/lib/mime";
import { cleanSchool } from "@/lib/match-rules";
import { logEvent } from "@/lib/events";
import { resolve } from "@/lib/notify";
import { enqueue } from "@/lib/queue";
import { lettersIn, refereeAsk, sameReferee, type Referee, type RefereeAsk } from "@/lib/referees";
import { admin } from "@/lib/supabase/admin";
import type { Profile } from "@/lib/profile";

export type OnFile = { id: string; name: string; email: string | null; title: string | null; organization: string | null; relationship: string | null };
const MOST = 6;
const OPEN = ["preparing", "ready_for_review", "packet_approved"];

export async function refereesOn(userId: string): Promise<OnFile[]> {
  const { data } = await admin().from("recommenders").select("id, name, email, title, organization, relationship").eq("user_id", userId).order("created_at").limit(20);
  return (data ?? []) as OnFile[];
}

// how many letters the plan found each application asks for. null: no page said. missing: it isn't planned yet
export async function plannedCounts(userId: string, appIds: string[]): Promise<Map<string, number | null>> {
  const out = new Map<string, number | null>();
  if (!appIds.length) return out;
  const { data } = await admin().from("events").select("application_id, context").eq("user_id", userId).eq("action", "application.planned").in("application_id", appIds).order("created_at", { ascending: false }).limit(200);
  for (const e of (data ?? []) as unknown as { application_id: string; context: Parameters<typeof lettersIn>[0] }[]) if (!out.has(e.application_id)) out.set(e.application_id, lettersIn(e.context));
  return out;
}

// an email to a referee, and the applications it speaks for: the one it's filed under, and the ones it was written for
export type Letter = { id: string; to_email: string | null; status: string; sent_at: string | null; thread_id: string; body: string; apps: string[]; ours: boolean };
export const markOf = (body: string) => createHash("sha256").update(body.trim()).digest("hex").slice(0, 16);
export async function lettersAsked(userId: string): Promise<Letter[]> {
  const db = admin();
  const [{ data: sent }, { data: wrote }] = await Promise.all([
    db.from("messages").select("id, to_email, status, sent_at, thread_id, body, threads!inner(application_id)").eq("user_id", userId).eq("purpose", "reference_request").eq("direction", "out").neq("status", "cancelled").order("created_at", { ascending: false }).limit(200),
    db.from("events").select("application_id, context").eq("user_id", userId).eq("action", "references.requested").order("created_at", { ascending: false }).limit(500),
  ]);
  const notes = (wrote ?? []) as unknown as { application_id: string | null; context: { message?: string; mark?: string } | null }[];
  return ((sent ?? []) as unknown as (Omit<Letter, "apps" | "ours"> & { threads: { application_id: string | null } })[]).map(({ threads, ...m }) => {
    const mine = notes.filter((n) => n.context?.message === m.id);
    // ours: still as the agents wrote it, so it may be written again. once the student has changed a word, it's theirs
    return { ...m, apps: [...new Set([threads?.application_id, ...mine.map((n) => n.application_id)].filter((x): x is string => !!x))], ours: !!mine[0]?.context?.mark && mine[0].context.mark === markOf(m.body ?? "") };
  });
}

// the applications still short of people to ask, in the order they're given
export async function refereesShort(userId: string, appIds: string[], level: Profile["goals"]["study_level"], on?: OnFile[]): Promise<Map<string, RefereeAsk>> {
  const out = new Map<string, RefereeAsk>();
  if (!appIds.length) return out;
  const have = (on ?? (await refereesOn(userId))).filter((r) => r.email).length;
  if (have >= 4) return out;
  const [planned, asked, { count: letters }] = await Promise.all([
    plannedCounts(userId, appIds),
    lettersAsked(userId),
    admin().from("documents").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", "reference_letter").neq("status", "failed"),
  ]);
  for (const id of appIds) {
    const a = refereeAsk({ level, planned: planned.get(id) ?? null, have, asked: asked.filter((l) => l.apps.includes(id)).length, letters: letters ?? 0 });
    if (a) out.set(id, a);
  }
  return out;
}

// people who can write for them, added to the ones on file. one they've named already gets what was missing (an email they
// didn't have at hand). their applications that want letters get them drafted (agents/closer), for the student to read first
export async function addReferees(userId: string, list: Partial<Referee>[], via: "web" | "chat" | "whatsapp" = "web"): Promise<{ added: number; updated: number; people: OnFile[] }> {
  const db = admin(), on = await refereesOn(userId);
  const clean = (s: string | null | undefined, n: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, n) || null;
  let added = 0, updated = 0, reachable = false;
  for (const x of list.slice(0, MOST)) {
    const name = clean(x.name, 120);
    if (!name || name.replace(/[^\p{L}]/gu, "").length < 2) continue;
    const email = clean(x.email, 200)?.toLowerCase() ?? null;
    const row = { name, email: email && isEmail(email) ? email : null, title: clean(x.title, 120), organization: clean(x.organization, 160), relationship: clean(x.relationship, 160) };
    const was = sameReferee(row, on);
    if (was) {
      const more = Object.fromEntries((["email", "title", "organization", "relationship"] as const).filter((k) => row[k] && (k === "email" ? !was[k] : row[k] !== was[k])).map((k) => [k, row[k]]));
      if (!Object.keys(more).length) continue;
      const { error } = await db.from("recommenders").update(more).eq("id", was.id).eq("user_id", userId);
      if (error) throw new Error(error.message);
      Object.assign(was, more);
      updated++;
      reachable ||= !!more.email;
      continue;
    }
    if (on.length >= MOST) break;
    const { data, error } = await db.from("recommenders").insert({ user_id: userId, ...row }).select("id, name, email, title, organization, relationship").single();
    if (error) throw new Error(error.message);
    on.push(data as OnFile);
    added++;
    reachable ||= !!row.email;
  }
  if (added || updated) await logEvent({ userId, actor: "user", action: "referees.named", channel: via === "whatsapp" ? "whatsapp" : undefined, context: { added, updated, on_file: on.length, with_email: on.filter((r) => r.email).length, via } });
  if (reachable) {
    await resolve(userId, "referees").catch(() => {});
    await writeToReferees(userId);
  }
  return { added, updated, people: on };
}

// one pass over every application of theirs that wants letters (agents/closer)
export const writeToReferees = (userId: string, now = new Date()) => enqueue({ userId, agent: "closer", task: "reference_requests", idempotencyKey: `refs:${userId}:${now.toISOString().slice(0, 16)}` }).catch(() => undefined);

export type Wanting = { id: string; need: number; due: string | null; programme: string; school: string; award: boolean };
// the applications under way that take letters, the soonest first. known: a number the plan has just found
export async function wantLetters(userId: string, known: { id: string; count: number } | null, day: string): Promise<Wanting[]> {
  const { data } = await admin().from("applications").select("id, target_deadline, programs(name, degree, schools(name))").eq("user_id", userId).in("status", OPEN).or(`target_deadline.is.null,target_deadline.gte.${day}`).order("target_deadline", { ascending: true, nullsFirst: false }).limit(40);
  const rows = ((data ?? []) as unknown as { id: string; target_deadline: string | null; programs: { name: string; degree: string | null; schools: { name: string } } | null }[]).filter((a) => a.programs);
  const planned = await plannedCounts(userId, rows.map((a) => a.id));
  if (known) planned.set(known.id, known.count);
  return rows.flatMap((a) => {
    const need = Math.min(planned.get(a.id) ?? 0, 4), p = a.programs!;
    return need ? [{ id: a.id, need, due: a.target_deadline, programme: p.name.split(" (")[0], school: cleanSchool(p.schools.name), award: p.degree === "Scholarship" }] : [];
  });
}
