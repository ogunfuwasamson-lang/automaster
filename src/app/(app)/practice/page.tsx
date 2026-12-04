import { requireUser } from "@/lib/supabase/server";
import { visaSteps } from "@/lib/journey-steps";
import { PageHeader } from "@/components/ui/page";
import { PracticeChat } from "@/components/move/practice-chat";

export const dynamic = "force-dynamic";
export const metadata = { title: "Practise an interview" };

// mock interviews (lib/practice): the visa interview, or a school's admission interview
export default async function PracticePage({ searchParams }: { searchParams: Promise<{ kind?: string; app?: string }> }) {
  const auth = await requireUser();
  if (!auth) return null;
  const sp = await searchParams;
  const kind = sp.kind === "school" ? "school" : "visa";
  let appId = sp.app && /^[0-9a-f-]{36}$/i.test(sp.app) ? sp.app : null;
  // the visa interview for their move, when no application is named
  if (!appId && kind === "visa") {
    const { data } = await auth.sb.from("applications").select("id").eq("status", "accepted").limit(1).maybeSingle();
    appId = (data?.id as string) ?? null;
  }
  const { data: app } = appId ? await auth.sb.from("applications").select("id, programs(name, schools(name, country))").eq("id", appId).maybeSingle() : { data: null };
  const p = app?.programs as unknown as { name: string; schools: { name: string; country: string | null } } | null;
  const school = p?.schools.name.split(",")[0] ?? null;
  const title = kind === "visa" ? `Mock interview: ${p ? visaSteps(p.schools.country).name : "your student visa"}` : `Mock interview${school ? `: ${school}` : ""}`;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Practise an interview" description={kind === "visa" ? "Ivyward AI plays the officer. Answers are short and true: that's what gets visas." : "Ivyward AI plays the interviewer for this programme."} />
      <PracticeChat kind={kind} applicationId={app ? (app.id as string) : null} title={title} />
    </div>
  );
}
