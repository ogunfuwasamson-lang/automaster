import "server-only";
import { admin } from "@/lib/supabase/admin";
import { loadProfile, type Profile } from "@/lib/profile";
import { instantMatches } from "@/lib/matches";
import { placeLibraryShortlist } from "@/lib/free-tier";
import { bestAwards, openAwards, placeAwards, studentSchools } from "@/lib/funding-match";
import { logEvent } from "@/lib/events";

// once a day, everyone who has told us their level and where they want to study gets what Ivyward already knows, with
// no AI at all (founder, 28 dec 2026: "shortlist the appropriate schools and scholarships"):
//   - someone with nothing on their list yet: a shortlist from the checked library, as soon as it holds programmes
//     that fit. most who had none joined on a day when the library had nothing for them
//   - everyone: the awards in the funding catalog they may apply for. until now only the agents' own search put any
//     there, and most students had never seen one
// what a student already has is never changed. the round goes through people in id order, a batch at a time: each batch
// is claimed before it's worked on, so two calls never take the same one, and a round cut short carries on next minute.

const KEY = "match:round";
const START = "00000000-0000-0000-0000-000000000000";
const BATCH = 40;
const HOUR = 5; // utc: after the library's night research (lib/worker-schedule)

type Place = { day: string; after: string };
export type Round = { people: number; lists: number; programmes: number; awards: number; done: boolean };

// where the round stands: today's, or a new one when it's time. null when there's nothing to do. pure
export function nextPlace(saved: string | null, now: Date): Place | null {
  const today = now.toISOString().slice(0, 10);
  let at: Place | null = null;
  try {
    at = saved ? (JSON.parse(saved) as Place) : null;
  } catch {
    at = null;
  }
  if (!at?.day) return { day: today, after: START }; // the very first round doesn't wait for the morning
  if (at.after !== "end") return at;
  return at.day < today && now.getUTCHours() >= HOUR ? { day: today, after: START } : null;
}

export async function matchRound(now = new Date(), ms = 20_000): Promise<Round | null> {
  const db = admin();
  const { data: s } = await db.from("billing_settings").select("value").eq("key", KEY).maybeSingle();
  let saved = (s?.value as string | undefined) ?? null;
  let at = nextPlace(saved, now);
  if (!at) return null;
  if (saved === null) {
    const first = JSON.stringify(at);
    const { error } = await db.from("billing_settings").insert({ key: KEY, value: first });
    if (error) return null; // another call has just started it
    saved = first;
  }
  const until = Date.now() + ms;
  const out: Round = { people: 0, lists: 0, programmes: 0, awards: 0, done: false };
  while (Date.now() < until) {
    const { data: rows, error } = await db.from("profiles").select("id, profile").gt("id", at.after).order("id").limit(BATCH);
    if (error) throw new Error(error.message);
    const people = (rows ?? []) as { id: string; profile: unknown }[];
    const next: Place = { day: at.day, after: people.length < BATCH ? "end" : people[people.length - 1].id };
    const value = JSON.stringify(next);
    const { data: mine } = await db.from("billing_settings").update({ value }).eq("key", KEY).eq("value", saved).select("key");
    if (!mine?.length) return out; // another call has it
    saved = value;
    at = next;
    await matchBatch(people, now, out);
    if (next.after === "end") {
      out.done = true;
      break;
    }
  }
  return out;
}

async function matchBatch(rows: { id: string; profile: unknown }[], now: Date, out: Round) {
  const db = admin();
  const ready = rows.map((r) => ({ id: r.id, p: loadProfile(r.profile) })).filter(({ p }) => p.goals.study_level && (p.preferences.regions ?? []).length);
  if (!ready.length) return;
  const ids = ready.map((r) => r.id);
  const [cords, apps, searching, awards] = await Promise.all([
    db.from("ripcords").select("user_id").in("user_id", ids).eq("active", true).eq("scope_kind", "all"),
    db.from("applications").select("user_id").in("user_id", ids),
    db.from("jobs").select("user_id").in("user_id", ids).eq("agent", "recon").eq("task", "discover").in("status", ["queued", "running"]),
    openAwards(now.getTime()),
  ]);
  for (const r of [cords, apps, searching]) if (r.error) throw new Error(r.error.message);
  const has = (r: { data: unknown }) => new Set(((r.data ?? []) as { user_id: string }[]).map((x) => x.user_id));
  const [paused, listed, soon] = [has(cords), has(apps), has(searching)];
  const today = now.toISOString().slice(0, 10);
  for (const { id, p } of ready) {
    if (paused.has(id)) continue; // they've stopped everything: nothing lands on their list
    out.people++;
    let list = listed.has(id);
    // no list, and no search on its way to them
    if (!list && !soon.has(id) && (await instantMatches(id, 1)).length) {
      const placed = await placeLibraryShortlist(id, "round");
      if (placed) {
        list = true;
        out.lists++;
        out.programmes += placed;
      }
    }
    out.awards += await awardsFor(id, p, list, awards, today);
  }
}

// the same for one person, the moment there's enough to go on (lib/kickoff)
export const awardsNow = async (id: string, p: Profile, now = new Date()) => awardsFor(id, p, true, await openAwards(now.getTime()), now.toISOString().slice(0, 10));

async function awardsFor(id: string, p: Profile, list: boolean, awards: Awaited<ReturnType<typeof openAwards>>, today: string): Promise<number> {
  const found = bestAwards(awards, p, list ? await studentSchools(id).catch(() => []) : [], today);
  const added = await placeAwards(id, found);
  if (added) await logEvent({ userId: id, actor: "system", action: "funding.matched", context: { added, by: "catalog" } }).catch(() => "");
  return added;
}
