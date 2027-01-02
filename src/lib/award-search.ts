import "server-only";
import { logEvent } from "@/lib/events";
import { matchCatalog, type CatalogMatch } from "@/lib/funding-match";
import type { Profile } from "@/lib/profile";
import { admin } from "@/lib/supabase/admin";

// scholarships for a student come from the checked catalogue first, which costs nothing and carries every award's own
// dates. the open web is searched only when that finds too little, and at most once a month: most students already had
// more awards to choose from than they could apply for, and each was searched for all the same (2 jan 2027)
export const ENOUGH = 12; // awards they could win, from the catalogue
export const SEARCH_DAYS = 30;

export const enough = (found: Pick<CatalogMatch, "fit">[]): boolean => found.filter((m) => m.fit !== "long_shot").length >= ENOUGH;

// the catalogue's matches, put on their list
export async function fromCatalogue(userId: string, profile: Profile): Promise<CatalogMatch[]> {
  const found = await matchCatalog(userId, profile).catch(() => [] as CatalogMatch[]);
  const db = admin();
  for (const m of found) {
    const { error } = await db.from("user_funding").upsert({ user_id: userId, opportunity_id: m.row.id, fit: m.fit, why: m.why }, { onConflict: "user_id,opportunity_id" });
    if (error) throw new Error(`user_funding upsert (catalog): ${error.message}`);
  }
  return found;
}

// has the web been searched for them this month, or is a search waiting?
export async function searchedLately(userId: string, now = new Date()): Promise<boolean> {
  const db = admin(), since = new Date(now.getTime() - SEARCH_DAYS * 86_400_000).toISOString();
  const [{ count: waiting }, { data: done }] = await Promise.all([
    db.from("jobs").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("agent", "recon").eq("task", "scholarships").in("status", ["queued", "running"]),
    db.from("events").select("context").eq("user_id", userId).eq("action", "scholarships.found").gte("created_at", since).order("created_at", { ascending: false }).limit(20),
  ]);
  return !!waiting || (done ?? []).some((e) => Number((e.context as { searches?: unknown } | null)?.searches ?? 0) > 0);
}

// how it ended, in the log the student's activity and the admin page read, and "apply for strong matches on their own"
// switched on: those applications start now
export async function awardsDone(userId: string, catalog: CatalogMatch[], search?: { runId: string; found: number; strong: number; searches: number }) {
  await logEvent({
    userId,
    actor: search ? "agent:recon" : "agent:funding",
    action: "scholarships.found",
    agentRunId: search?.runId,
    context: { found: search?.found ?? 0, catalog: catalog.length, strong: (search?.strong ?? 0) + catalog.filter((m) => m.fit === "strong").length, searches: search?.searches ?? 0 },
  });
  const { autoStartScholarships } = await import("@/lib/scholarships");
  const started = await autoStartScholarships(userId).catch(() => 0);
  return { found: search?.found ?? 0, catalog: catalog.length, started };
}
