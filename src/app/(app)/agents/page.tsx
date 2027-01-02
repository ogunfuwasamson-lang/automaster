import { requireUser } from "@/lib/supabase/server";
import { agentsView, turnsNow } from "@/lib/app/home";
import { ourSide } from "@/lib/portal-progress";
import type { AgentLine } from "@/lib/app/agent-lines";
import type { Thing } from "@/lib/look-art";
import { Band, Under } from "@/components/ui/band";
import { h2Class, Section } from "@/components/ui/page";
import { Crest, SoftList, SoftRow, ThingPic } from "@/components/ui/soft";
import { LocalTime } from "@/components/ui/local-time";
import { ReportButton } from "@/components/home/weekly-report";
import { CancelEmail, RetryRunner, StopButton } from "../dashboard/controls";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your agents" };

const THING: Record<AgentLine["kind"], Thing> = { form: "handset", search: "magnifier", essay: "pen", check: "book", money: "coins", read: "docs", mail: "envelope", move: "suitcase", plan: "calendar" };

// what the agents are doing now, what goes out soon, and what they did in the last day. pausing them is here too
export default async function AgentsPage() {
  const auth = await requireUser();
  if (!auth) return null;
  const [v, now, prof, weekly] = await Promise.all([
    agentsView(auth),
    turnsNow(auth),
    auth.sb.from("profiles").select("is_admin").single(),
    auth.sb.from("digests").select("id", { count: "exact", head: true }).eq("content->>kind", "weekly"),
  ]);
  const stuck = now.apps.filter((a) => ourSide({ status: a.status, runnerStatus: a.runner_status, reason: a.runner_state?.reason ?? null, note: a.runner_note })).length;
  const resting = v.paused || v.down, n = v.now.length;
  const title = v.paused ? "You paused them" : v.down ? "They're resting" : n ? `${n === 1 ? "One thing" : `${n} things`} in hand` : "Nothing in hand";
  const under = v.paused ? "Nothing is filled in or sent until you wake them." : v.down ? "It's on our side. They start again by themselves, and your work is saved." : n ? "You don't need to wait here. They tell you when they need you." : "They start as soon as there's something to do.";
  return (
    <>
      <Band sky={{ scene: resting ? "asleep" : "house" }} over="Your agents" title={title} under={under}>
        <div className="flex min-h-11 items-center justify-between gap-3">
          <h2 className={h2Class}>{resting && n > 0 ? "Waiting to start" : "Now"}</h2>
          <StopButton paused={v.paused} />
        </div>
        {n > 0 ? (
          <ul className="-mb-2 mt-1 [&>li:first-child_.line]:border-t-0">
            {v.now.map((l) => (
              <SoftRow key={l.key} picture={l.school ? <Crest look={l.school.look} /> : <ThingPic thing={THING[l.kind]} />} title={l.title} detail={l.detail} href={l.href ?? undefined} />
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-[16px] leading-[1.4] text-muted">{resting ? "They pick up where they left off." : "Start an application, and it appears here."}</p>
        )}
      </Band>
      <Under className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        <Section title="In the last day" count={v.done.length || undefined} className="max-lg:order-2">
          {v.done.length ? (
            <SoftList>
              {v.done.map((e) => (
                <SoftRow
                  key={e.id}
                  href={e.href ?? undefined}
                  title={e.text}
                  detail={e.school && !e.text.includes(e.school.short) ? e.school.short : undefined}
                  side={
                    <span className="text-[15px] text-muted">
                      {e.by === "you" ? "You, " : ""}
                      <LocalTime iso={e.at} withDay={false} />
                    </span>
                  }
                />
              ))}
            </SoftList>
          ) : (
            <p className="text-[16px] text-muted">Nothing in the last day.</p>
          )}
        </Section>
        <div className="space-y-8 max-lg:order-1">
          {v.sending.length > 0 && (
            <Section title="Going out soon" count={v.sending.length}>
              <SoftList>
                {v.sending.map((m) => (
                  <SoftRow key={m.id} picture={<ThingPic thing="envelope" />} title={m.subject} detail={m.to ? `To ${m.to}` : undefined}>
                    <div className="pb-4 pl-[60px]">
                      <CancelEmail id={m.id} sendAfter={m.at} />
                    </div>
                  </SoftRow>
                ))}
              </SoftList>
            </Section>
          )}
          <Section title="More">
            <SoftList>
              <SoftRow picture={<ThingPic thing="seal" />} title="What they may do without asking" detail="No application goes to a school until you sign it" href="/settings" />
              {weekly.count ? <SoftRow picture={<ThingPic thing="calendar" />} title="Weekly reports" detail="What went well, and what's next" href="/reports" /> : null}
            </SoftList>
            <div className="mt-3 flex flex-wrap gap-2">
              {weekly.count ? null : <ReportButton />}
              {prof.data?.is_admin ? <RetryRunner count={stuck} /> : null}
            </div>
          </Section>
        </div>
      </Under>
    </>
  );
}
