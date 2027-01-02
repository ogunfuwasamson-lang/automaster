import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { teamIds } from "@/lib/team";
import { LearningView, PortalsView, SubmissionsView } from "./views";
import { CostsView, CreditView, GrowthView } from "./money-view";
import { UserView, UsersView } from "./users-view";
import { HomeView } from "./home-view";
import { FundingMatchesView, FundingRechecksView, FundingReviewView, FundingSourcesView, FundingView } from "./funding-view";
import { ScoresView } from "./scores-view";
import { FailuresView, SwitchesView, SystemHome } from "./system-view";
import { SearchView } from "./search-view";
import { EmailView } from "./email-view";
import { CreatorsView } from "./creators-view";
import { VisitorsView } from "./visitors-view";
import { PlatformBanner, StoppedPanel, StoppedView } from "./stopped";
import { href, parseRange } from "./range";
import { RangeBar } from "./range-bar";
import { RANGED, SECTIONS, sectionOf, viewOf } from "./sections";

export const dynamic = "force-dynamic";
export const metadata = { title: "Operator", robots: { index: false, follow: false } };

// the counts on the section tabs: applications stopped, catalog records waiting for a person, jobs failed in a day.
// cheap counts; a table that isn't there yet (the catalog before migration 0042) counts as none
async function badges(everyone: boolean) {
  const db = admin();
  const team = everyone ? new Set<string>() : await teamIds().catch(() => new Set<string>());
  const stoppedQ = db.from("applications").select("id", { count: "exact", head: true }).in("runner_status", ["needs_you", "failed"]);
  const [stopped, failed, review] = await Promise.all([
    team.size ? stoppedQ.not("user_id", "in", `(${[...team].join(",")})`) : stoppedQ,
    db.from("jobs").select("id", { count: "exact", head: true }).eq("status", "failed").gte("finished_at", new Date(Date.now() - 86_400_000).toISOString()),
    db.from("funding_opportunities").select("id", { count: "exact", head: true }).eq("review_state", "needs_review").not("source_id", "is", null),
  ]);
  return { applications: stopped.count ?? 0, funding: review.error ? 0 : (review.count ?? 0), system: failed.count ?? 0 } as Record<string, number>;
}
const BADGE_TONE: Record<string, string> = { applications: "bg-signal", funding: "bg-signal", system: "bg-stop" };

// the operator console (founder's redesign, 7 dec 2026): six sections, each with its views; home leads with what's
// broken and what waits on the operator. one period (the picker) that every view's numbers follow; one search for
// people, schools and awards. regular users get a 404.
export default async function Admin({ searchParams }: { searchParams: Promise<{ view?: string; all?: string; id?: string; range?: string; from?: string; to?: string; q?: string; page?: string; source?: string }> }) {
  const auth = await requireUser();
  if (!auth) notFound();
  // a failed lookup (the database busy) is an error with Try again, not "you aren't an admin" (a 404)
  const { data: me, error: meErr } = await admin().from("profiles").select("is_admin").eq("id", auth.user.id).maybeSingle();
  if (meErr) throw new Error(`admin check failed: ${meErr.message}`);
  if (!me?.is_admin) notFound();
  const sp = await searchParams;
  // real users only, unless the operator asks to include team and test accounts
  const everyone = sp.all === "1";
  const view = viewOf(sp.view, sp.id, sp.q);
  const range = parseRange(sp);
  const section = sectionOf(view);
  const here = SECTIONS.find((s) => s.key === section);
  const counts = await badges(everyone).catch(() => ({}) as Record<string, number>);
  const extra: Record<string, string> = view === "user" && sp.id ? { id: sp.id } : view === "search" && sp.q ? { q: sp.q } : {};
  const scopeHref = href(view, range, !everyone, extra);
  const ranged = RANGED.has(view);
  const showSub = !!here && here.views.length > 1;

  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[85rem] flex-wrap items-center gap-x-6 gap-y-3 px-4 pt-3.5 sm:px-6">
          <Link href={href("overview", range, everyone)} className="flex items-baseline gap-2.5">
            <span className="font-serif text-[23px] font-medium leading-none">Ivyward</span>
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.09em] text-brand">Operator</span>
          </Link>
          <form role="search" method="get" action="/admin" className="relative min-w-0 max-w-[32rem] flex-[1_1_18rem]">
            <input type="hidden" name="view" value="search" />
            {everyone && <input type="hidden" name="all" value="1" />}
            <label htmlFor="admin-find" className="sr-only">
              Find a person, school or award
            </label>
            <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="absolute left-3 top-3 text-muted">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input id="admin-find" name="q" type="search" defaultValue={view === "search" ? sp.q : ""} placeholder="Find a person, school or award" className="h-10 w-full rounded-[10px] border border-line bg-background pl-9 pr-3 text-[14px] outline-none transition focus:border-foreground/40" />
          </form>
          <div className="ml-auto flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
            <Link href={scopeHref} className="flex items-center gap-2 text-muted hover:text-foreground" title="Team and test accounts are left out of the numbers unless you include them">
              <span aria-hidden className={`grid size-4 place-items-center rounded-[4px] border ${everyone ? "border-foreground bg-foreground text-background" : "border-neutral-400"}`}>
                {everyone ? (
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12l5 5L19 7" />
                  </svg>
                ) : null}
              </span>
              Include team accounts<span className="sr-only">{everyone ? " (on)" : " (off)"}</span>
            </Link>
            <Link href="/dashboard" className="text-muted hover:text-foreground">
              Back to the app
            </Link>
          </div>
        </div>
        <nav aria-label="Operator sections" className="mx-auto flex max-w-[85rem] gap-0.5 overflow-x-auto px-4 pt-1.5 sm:px-6">
          {SECTIONS.map((s) => {
            const active = s.key === section;
            const n = counts[s.key] ?? 0;
            return (
              <Link
                key={s.key}
                href={href(s.views[0][0], range, everyone)}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-3 pb-3 pt-2.5 text-[14px] transition ${active ? "border-foreground font-semibold text-foreground" : "border-transparent text-neutral-600 hover:text-foreground dark:text-neutral-400"}`}
              >
                {s.label}
                {n ? <span className={`min-w-[18px] rounded-full px-1.5 text-center text-[11.5px] font-semibold leading-[18px] text-on-ink ${BADGE_TONE[s.key] ?? "bg-signal"}`}>{n > 999 ? "999+" : n.toLocaleString()}</span> : null}
              </Link>
            );
          })}
        </nav>
      </header>
      {showSub || ranged ? (
        <div className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-[85rem] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:px-6">
            {showSub ? (
              <nav aria-label={here!.label} className="flex flex-wrap gap-1 text-[13px]">
                {here!.views.map(([v, label]) => {
                  const active = v === view || (view === "user" && v === "users");
                  return (
                    <Link key={v} href={href(v, range, everyone)} aria-current={active ? "page" : undefined} className={`rounded-lg px-3 py-1.5 transition ${active ? "bg-neutral-100 font-medium text-foreground dark:bg-neutral-800" : "text-muted hover:text-foreground"}`}>
                      {label}
                    </Link>
                  );
                })}
              </nav>
            ) : (
              <span />
            )}
            {ranged ? <RangeBar range={range} view={view} everyone={everyone} id={view === "user" ? sp.id : undefined} /> : null}
          </div>
        </div>
      ) : null}
      <main className="mx-auto max-w-[85rem] space-y-4 px-4 pb-16 pt-6 sm:px-6">
        {/* the AI paused, the queue stalled, jobs stuck as running: shown on every view but the Stopped one, with its restart */}
        {view !== "stopped" && <PlatformBanner range={range} everyone={everyone} />}
        {view === "overview" && <HomeView range={range} everyone={everyone} />}
        {view === "stopped" && <StoppedView range={range} everyone={everyone} />}
        {view === "users" && <UsersView range={range} everyone={everyone} q={sp.q ?? ""} page={Number(sp.page) || 1} />}
        {view === "user" && <UserView id={sp.id!} range={range} everyone={everyone} stopped={<StoppedPanel userId={sp.id!} range={range} everyone={everyone} />} />}
        {view === "growth" && <GrowthView range={range} everyone={everyone} />}
        {view === "visitors" && <VisitorsView range={range} />}
        {view === "creators" && <CreatorsView range={range} />}
        {view === "submissions" && <SubmissionsView range={range} everyone={everyone} />}
        {view === "portals" && <PortalsView range={range} everyone={everyone} />}
        {view === "credit" && <CreditView range={range} everyone={everyone} />}
        {view === "funding" && <FundingView range={range} everyone={everyone} />}
        {view === "funding-review" && <FundingReviewView range={range} everyone={everyone} page={Number(sp.page) || 1} source={sp.source} />}
        {view === "funding-sources" && <FundingSourcesView />}
        {view === "funding-rechecks" && <FundingRechecksView />}
        {view === "funding-matches" && <FundingMatchesView range={range} everyone={everyone} />}
        {view === "system" && <SystemHome range={range} everyone={everyone} />}
        {view === "scores" && <ScoresView />}
        {view === "failures" && <FailuresView range={range} />}
        {view === "costs" && <CostsView range={range} everyone={everyone} />}
        {view === "switches" && <SwitchesView />}
        {view === "learning" && <LearningView />}
        {view === "email" && <EmailView />}
        {view === "search" && <SearchView q={sp.q ?? ""} range={range} everyone={everyone} />}
      </main>
    </div>
  );
}
