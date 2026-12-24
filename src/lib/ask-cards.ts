import "server-only";
import { admin } from "@/lib/supabase/admin";

// what goes under an answer from Ivyward AI in the app: the applications it's about, as cards to tap, or the letter
// that's written and waiting when it's about one of them. ids come from the model, so only the applicant's own count.

export interface AskCards {
  about: string[];
  letter: string | null;
}

const MOST = 6;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function askedAbout(ids: string[]): string[] {
  return [...new Set(ids.map((x) => x.trim().replace(/^\[|\]$/g, "").toLowerCase()))].filter((x) => UUID.test(x)).slice(0, MOST);
}

export async function cardsFor(userId: string, ids: string[]): Promise<AskCards> {
  const wanted = askedAbout(ids);
  if (!wanted.length) return { about: [], letter: null };
  const db = admin();
  const { data } = await db.from("applications").select("id").eq("user_id", userId).in("id", wanted).not("status", "in", "(dropped,withdrawn)");
  const mine = new Set((data ?? []).map((a) => a.id as string));
  const about = wanted.filter((id) => mine.has(id));
  if (about.length !== 1) return { about, letter: null };
  const { data: letters } = await db
    .from("messages")
    .select("id, threads!inner(application_id)")
    .eq("user_id", userId)
    .eq("direction", "out")
    .in("status", ["draft", "pending_approval"])
    .eq("threads.application_id", about[0])
    .order("created_at", { ascending: false })
    .limit(1);
  return { about, letter: (letters?.[0]?.id as string | undefined) ?? null };
}
