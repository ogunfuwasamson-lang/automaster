import "server-only";
import type { Handler } from "./index";
import { admin } from "@/lib/supabase/admin";
import { notify } from "@/lib/notify";
import { moveOn } from "@/lib/move-switches";

// an interview invitation (lib/decisions afterDecision) or a visa interview on the plan: a mock interview is set up
// and offered at once, so practice starts before the applicant thinks to ask
export const practice: Record<string, Handler> = {
  "practice.prepare": async (job) => {
    if (!(await moveOn("practice"))) return { skipped: "switched off" };
    const p = job.payload as { applicationId?: string; kind?: "visa" | "school" };
    const { data: app } = await admin().from("applications").select("id, programs(name, schools(name))").eq("id", p.applicationId ?? "").eq("user_id", job.user_id).maybeSingle();
    if (!app) return { skipped: "no application" };
    const school = (app.programs as unknown as { schools: { name: string } } | null)?.schools.name.split(",")[0] ?? "your school";
    const kind = p.kind ?? "school";
    await notify({
      userId: job.user_id,
      key: `practice:${kind}:${app.id}`,
      kind: "setup",
      urgent: kind === "school",
      title: kind === "school" ? `${school} wants to interview you. Practise first?` : "Practise your visa interview",
      body: kind === "school" ? "A mock interview for this programme with Ivyward AI: seven questions, with honest notes on each answer and the stories from your profile worth preparing." : "A mock visa interview with Ivyward AI playing the officer, with notes on each answer.",
      href: `/practice?kind=${kind}&app=${app.id}`,
      actionLabel: "Start practising",
      email: true,
    }).catch(() => {});
    return { offered: kind };
  },
};
