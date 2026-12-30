import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader, Empty } from "@/components/ui/page";
import { daysUntil } from "@/components/ui/status";
import { TurnLine } from "@/components/ui/turn";
import { turnOf } from "@/lib/who-next";
import { ButtonLink } from "@/components/ui/button";
import { BlockedBanner } from "@/components/runner/blocked-banner";
import { appStoreUrl } from "@/lib/app-store";
import { cleanSchool } from "@/lib/match-rules";

export const dynamic = "force-dynamic";
export const metadata = { title: "Applications" };

interface Row {
  id: string;
  status: string;
  runner_status: string | null;
  runner_note: string | null;
  runner_state: { reason?: string } | null;
  target_deadline: string | null;
  programs: { name: string; degree: string; schools: { name: string; country: string | null } };
  artifacts: { kind: string; current_version: number; artifact_versions: { version: number; critique: { status?: string } | null; user_approved_at: string | null }[] }[];
}

const GROUPS: [string, string[]][] = [
  ["In progress", ["preparing", "ready_for_review", "packet_approved"]],
  ["Waiting on schools", ["submitted", "under_review", "interview", "waitlisted"]],
  ["Decided", ["admitted", "accepted", "declined", "rejected", "withdrawn"]],
];
const NOT_ESSAYS = ["strategy", "fee_plan", "funding_plan", "video_or_interview"];

function Deadline({ date, urgent }: { date: string | null; urgent: boolean }) {
  if (!date) return <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-dashed border-line text-center text-[11px] leading-tight text-muted">No date</span>;
  const d = new Date(date + "T00:00:00Z");
  return (
    <span className={`grid h-12 w-12 shrink-0 place-content-center rounded-2xl text-center leading-none ${urgent ? "bg-stop text-white" : "bg-hero-gradient text-white"}`}>
      <span className="font-display text-xl font-bold tabular">{d.getUTCDate()}</span>
      <span className="mt-0.5 text-[10px]">{d.toLocaleDateString(undefined, { month: "short", timeZone: "UTC" })}</span>
    </span>
  );
}

export default async function Applications() {
  const auth = await requireUser();
  if (!auth) return null;
  const { data } = await auth.sb
    .from("applications")
    .select("id, status, runner_status, runner_note, runner_state, target_deadline, programs(name, degree, schools(name, country)), artifacts(kind, current_version, artifact_versions(version, critique, user_approved_at))")
    .not("status", "in", "(researching,shortlisted,dropped)")
    .order("target_deadline", { ascending: true, nullsFirst: false });
  const rows = (data ?? []) as unknown as Row[];
  const blocked = rows.filter((r) => r.status === "packet_approved" && (r.runner_status === "needs_you" || r.runner_status === "failed") && (["captcha", "blocked", "account"].includes(r.runner_state?.reason ?? "") || /blocks? (automated|cloud)|bot check/i.test(r.runner_note ?? ""))).length;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Applications"
        description="Soonest deadline first."
        actions={<ButtonLink href="/shortlist" variant="secondary">Add from shortlist</ButtonLink>}
      />
      <BlockedBanner count={blocked} appUrl={appStoreUrl()} />
      {rows.length ? (
        <div className="space-y-8">
          {GROUPS.map(([title, statuses]) => {
            const group = rows.filter((r) => statuses.includes(r.status));
            if (!group.length) return null;
            return (
              <section key={title} className="space-y-2">
                <h2 className="px-1 text-sm font-bold text-muted">
                  {title} <span className="font-normal tabular">({group.length})</span>
                </h2>
                <ul className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface shadow-card">
                  {group.map((r) => {
                    const essays = r.artifacts.filter((a) => !NOT_ESSAYS.includes(a.kind));
                    const cur = (a: Row["artifacts"][number]) => a.artifact_versions.find((v) => v.version === a.current_version);
                    const approved = essays.filter((a) => cur(a)?.user_approved_at).length;
                    const ready = essays.filter((a) => !cur(a)?.user_approved_at && cur(a)?.critique?.status === "ready").length;
                    const days = daysUntil(r.target_deadline);
                    const writing = ["preparing", "ready_for_review"].includes(r.status);
                    const urgent = writing && days !== null && days >= 0 && days <= 7;
                    const state = r.runner_state as { paused?: boolean; reason?: string | null } | null;
                    const turn = turnOf({ status: r.status, runnerStatus: r.runner_status, reason: state?.reason ?? null, note: r.runner_note, paused: r.runner_status === "idle" && !!state?.paused, essaysTotal: essays.length, essaysApproved: approved, essaysReady: ready, closed: days !== null && days < 0 });
                    return (
                      <li key={r.id}>
                        <Link href={`/applications/${r.id}`} className="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900">
                          <Deadline date={r.target_deadline} urgent={urgent} />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-baseline gap-2">
                              <span className="line-clamp-2 font-bold leading-snug tracking-[-0.01em] sm:line-clamp-1">{cleanSchool(r.programs.schools.name)}</span>
                              {r.programs.degree === "Scholarship" && <span className="label-mono shrink-0 !text-[10px] !text-brand">Scholarship</span>}
                            </span>
                            <span className="block truncate text-sm text-muted">{r.programs.name}</span>
                            <TurnLine turn={turn} className="mt-1 text-[13.5px]" />
                          </span>
                          <span className="hidden w-28 flex-col items-end gap-1.5 sm:flex">
                            {days !== null && writing ? <span className={`text-xs tabular ${urgent || days < 0 ? "font-medium text-stop" : "text-muted"}`}>{days < 0 ? "Date passed" : days === 0 ? "Due today" : `${days} day${days === 1 ? "" : "s"} left`}</span> : null}
                            {writing && essays.length ? <span className="text-xs text-muted tabular">{approved} of {essays.length} approved</span> : null}
                          </span>
                          <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <Empty
          title="Nothing in preparation yet"
          body="Pick programmes on your shortlist and choose Prepare. The agents plan each one and start drafting."
          action={<ButtonLink href="/shortlist">Open shortlist</ButtonLink>}
        />
      )}
    </div>
  );
}
