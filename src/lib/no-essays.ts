import "server-only";
import { admin } from "@/lib/supabase/admin";
import { NOT_AN_ESSAY } from "@/lib/writing";

// a school that asks for nothing to be written. its application had no way forward: signing wanted an essay first, and the
// page said "finding out what it asks for" for good (26 dec 2026: 18 applications, the oldest from november).
//   none:   the plan is finished, and this cycle's official pages ask for no essay
//   unsure: the plan is finished and found no essay, but the school's pages didn't settle it. the applicant looks first
//   null:   there are essays, or the agents are still finding out

export type NoEssays = "none" | "unsure";

/** `job` is the planning job that's asking, so it doesn't wait for itself. */
export async function noEssays(applicationId: string, job?: string): Promise<NoEssays | null> {
  const db = admin();
  const [arts, plan, jobs] = await Promise.all([
    db.from("artifacts").select("kind, current_version").eq("application_id", applicationId),
    db.from("events").select("context, created_at").eq("application_id", applicationId).eq("action", "application.planned").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("jobs").select("id").eq("agent", "strategist").eq("payload->>applicationId", applicationId).in("status", ["queued", "running"]).limit(5),
  ]);
  const failed = arts.error ?? plan.error ?? jobs.error;
  if (failed) throw new Error(failed.message);
  if ((arts.data ?? []).some((a) => !NOT_AN_ESSAY.has(a.kind as string))) return null;
  if (!plan.data || !(arts.data ?? []).some((a) => a.kind === "strategy" && (a.current_version as number) > 0)) return null;
  if ((jobs.data ?? []).some((j) => j.id !== job)) return null;
  return (plan.data.context as { prompts?: string } | null)?.prompts === "yes" ? "none" : "unsure";
}
