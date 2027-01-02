import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { agentsView, turnsNow } from "@/lib/app/home";
import { ourSide } from "@/lib/portal-progress";
import { crestOf, thingOf, type Thing } from "@/lib/look-art";
import type { AgentLine } from "@/lib/app/agent-lines";
import { PageHeader } from "@/components/ui/page";
import { ButtonLink } from "@/components/ui/button";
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
  const state = v.paused ? "You paused them. Nothing is filled in or sent until you wake them." : v.down ? "They're resting. It's on our side, and they start again by themselves. Your work is saved." : v.now.length ? "At work now." : "Nothing in hand right now. They start as soon as there's something to do.";
  const card = "rounded-[26px] px-5 pb-2 pt-2.5";
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Your agents"
        description={state}
        actions={
          <>
            {weekly.count ? <ButtonLink href="/reports" variant="secondary">Weekly reports</ButtonLink> : <ReportButton />}
            {prof.data?.is_admin ? <RetryRunner count={stuck} /> : null}
            <StopButton paused={v.paused} />
          </>
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="grid gap-5">
          <section aria-labelledby="now-h" className={`${card} bg-soft`}>
            <h2 id="now-h" className="flex min-h-11 items-center text-[19px] font-[650] tracking-[-0.012em]">
              {v.down || v.paused ? "Waiting to start" : "Now"}
            </h2>
            {v.now.length ? (
              <ul>
                {v.now.map((l, n) => {
                  const body = (
                    <span className="flex items-stretch gap-3">
                      {l.school ? <img src={crestOf(l.school.look)} alt="" width={46} height={46} loading="lazy" className="size-[46px] shrink-0 self-center rounded-[13px]" /> : <span aria-hidden className="grid size-[46px] shrink-0 place-items-center self-center"><img src={thingOf(THING[l.kind])} alt="" loading="lazy" className="max-h-10 max-w-10 object-contain" /></span>}
                      <span className={`flex min-h-[70px] min-w-0 flex-1 flex-col justify-center py-2.5 ${n ? "border-t border-soft-line" : ""}`}>
                        <span className="block text-[17px] font-semibold leading-[1.25] underline-offset-4 group-hover:underline">{l.title}</span>
                        {l.detail && <span className="block text-[15px] leading-[1.35] text-muted">{l.detail}</span>}
                      </span>
                    </span>
                  );
                  return <li key={l.key}>{l.href ? <Link href={l.href} className="group block">{body}</Link> : body}</li>;
                })}
              </ul>
            ) : (
              <p className="pb-4 text-[15px] text-muted">{v.down ? "They pick up where they left off." : "Nothing in hand right now."}</p>
            )}
          </section>
          {v.sending.length > 0 && (
            <section aria-labelledby="soon-h" className={`${card} shadow-[inset_0_0_0_1.5px_var(--line)]`}>
              <h2 id="soon-h" className="flex min-h-11 items-center text-[19px] font-[650] tracking-[-0.012em]">
                Going out soon
              </h2>
              <ul className="divide-y divide-line">
                {v.sending.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                    <span className="min-w-0">
                      <span className="block text-[16px] font-semibold leading-snug">{m.subject}</span>
                      {m.to && <span className="block truncate text-[14px] text-muted">To {m.to}</span>}
                    </span>
                    <CancelEmail id={m.id} sendAfter={m.at} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Link href="/settings" className={`${card} group flex min-h-[64px] items-center justify-between gap-3 !py-3 shadow-[inset_0_0_0_1.5px_var(--line)]`}>
            <span>
              <span className="block text-[17px] font-semibold underline-offset-4 group-hover:underline">What they may do without asking</span>
              <span className="block text-[15px] text-muted">No application goes to a school until you sign it</span>
            </span>
            <ChevronRight className="size-[18px] shrink-0 text-muted" aria-hidden />
          </Link>
        </div>
        <section aria-labelledby="did-h" className={`${card} shadow-[inset_0_0_0_1.5px_var(--line)]`}>
          <h2 id="did-h" className="flex min-h-11 items-center text-[19px] font-[650] tracking-[-0.012em]">
            In the last day
          </h2>
          {v.done.length ? (
            <ul className="divide-y divide-line">
              {v.done.map((e) => {
                const line = (
                  <>
                    <span className="min-w-0 flex-1 text-[16px] leading-snug underline-offset-4 group-hover:underline">
                      {e.text}
                      {e.school && !e.text.includes(e.school.short) ? <span className="text-muted">, {e.school.short}</span> : null}
                    </span>
                    <span className="shrink-0 text-[14px] text-muted">{e.by === "you" ? "You, " : ""}<LocalTime iso={e.at} /></span>
                  </>
                );
                return <li key={e.id}>{e.href ? <Link href={e.href} className="group flex min-h-[52px] items-center justify-between gap-4 py-2.5">{line}</Link> : <span className="flex min-h-[52px] items-center justify-between gap-4 py-2.5">{line}</span>}</li>;
              })}
            </ul>
          ) : (
            <p className="pb-4 text-[15px] text-muted">Nothing in the last day.</p>
          )}
        </section>
      </div>
    </div>
  );
}
