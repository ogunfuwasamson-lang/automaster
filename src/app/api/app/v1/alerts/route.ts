import type { NextRequest } from "next/server";
import * as z from "zod/v4";
import { write } from "@/lib/app/write";
import { pushPrefs } from "@/lib/push-rules";
import { admin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const Hour = z.number().int().min(0).max(23);
const Body = z.object({ kinds: z.partialRecord(z.enum(["yours", "sent", "replies", "matches", "deadlines", "money", "news"]), z.boolean()).optional(), quiet: z.tuple([Hour, Hour]).nullish() });

// what they want on their phone, and when it stays quiet
export const PATCH = (req: NextRequest) =>
  write(req, Body, async ({ user }, b) => {
    const db = admin();
    const { data } = await db.from("profiles").select("push_prefs").eq("id", user.id).maybeSingle();
    const old = (data?.push_prefs ?? {}) as { kinds?: object; quiet?: unknown };
    const next = { ...old, ...(b.kinds ? { kinds: { ...(old.kinds ?? {}), ...b.kinds } } : {}), ...(b.quiet !== undefined ? { quiet: b.quiet } : {}) };
    const { error } = await db.from("profiles").update({ push_prefs: next }).eq("id", user.id);
    if (error) throw new Error(`alerts: ${error.message}`);
    return pushPrefs(next);
  });
