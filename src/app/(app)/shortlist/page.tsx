import { redirect } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { shortlistView } from "@/lib/app/explore";
import { regionName } from "@/lib/app/home";
import { countryName, levelText } from "@/lib/funding-pages";
import { REGIONS, loadProfile } from "@/lib/profile";
import { userPlan } from "@/lib/budget";
import { inviteCode, shareProps } from "@/lib/share-data";
import { Empty, Notice, PageHeader } from "@/components/ui/page";
import { Filters } from "@/components/ui/chip";
import { Balance } from "@/components/apps/chance";
import { ProgrammeCard } from "@/components/apps/programme-card";
import { balanceLine, countBands, type Band } from "@/lib/chance";
import { AwardCard } from "@/components/apps/award-card";
import { ShareAsk } from "@/components/growth/share-school";
import { AutoRefresh, AutoScholarships, Preferences, ReconButton, ScholarshipButton } from "./controls";
import { AskFirst } from "./ask";
import { StrategyNotes } from "./notes";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shortlist" };

const KINDS: Band[] = ["likely", "possible", "ambitious"];
type View = "shortlisted" | "checking" | "scholarships" | "dropped";
type Search = { region?: string; view?: string; level?: string; country?: string; kind?: string };

// the programmes and scholarships they could start, checked against official pages. the same list as in the phone apps
// (lib/app/explore); one programme is at /shortlist/<id>
export default async function Shortlist({ searchParams }: { searchParams: Promise<Search> }) {
  const auth = await requireUser();
  if (!auth) return null;
  const sp = await searchParams;
  // the ones under way have a page of their own
  if (sp.view === "progress") redirect("/applications");
  const [list, { plan }, { data: strat }, { data: profRow }, { data: looking }] = await Promise.all([
    shortlistView(auth),
    userPlan(auth.user.id),
    auth.sb.from("events").select("context, created_at").eq("action", "recon.discovered").order("created_at", { ascending: false }).limit(6),
    auth.sb.from("profiles").select("profile").single(),
    auth.sb.from("jobs").select("id").in("agent", ["recon", "funding"]).in("task", ["scholarships", "awards"]).in("status", ["queued", "running"]).limit(1),
  ]);
  const prof = loadProfile(profRow?.profile);
  const finding = list.finding, lookingForAwards = !!looking?.length;

  const here = (m: { region: string | null }) => !sp.region || m.region === sp.region;
  // one whose date has passed goes last, however likely it was
  const late = (m: { deadline: { days: number | null } }) => Number(m.deadline.days !== null && m.deadline.days < 0);
  const inOrder = <T extends { deadline: { days: number | null } }>(xs: T[]) => [...xs].sort((a, b) => late(a) - late(b));
  const programmes = {
    shortlisted: inOrder(list.programmes.filter((m) => m.status === "shortlisted")),
    checking: inOrder(list.programmes.filter((m) => m.status === "researching")),
    dropped: list.dropped,
  };
  const counts: Record<View, number> = { shortlisted: programmes.shortlisted.length, checking: programmes.checking.length, scholarships: list.awards.length, dropped: programmes.dropped.length };
  const TABS: [View, string][] = [
    ["shortlisted", "Programmes"],
    ["checking", "Worth a check"],
    ["scholarships", "Scholarships"],
    ["dropped", "Set aside"],
  ];
  const first: View = counts.shortlisted ? "shortlisted" : counts.checking ? "checking" : counts.scholarships ? "scholarships" : "shortlisted";
  const view: View = TABS.some(([k]) => k === sp.view) ? (sp.view as View) : first;
  const href = (v: View, more: Record<string, string | undefined> = {}) => {
    const q = new URLSearchParams({ ...(v !== first ? { view: v } : {}), ...Object.fromEntries(Object.entries(more).filter((x): x is [string, string] => !!x[1])) }).toString();
    return q ? `/shortlist?${q}` : "/shortlist";
  };

  // scholarships: by level, and by where they'd study
  const levels = [...new Set(list.awards.flatMap((a) => a.levels))].filter((l) => levelText([l]));
  const countries = [...new Set(list.awards.flatMap((a) => a.countries))].sort((a, b) => countryName(a).localeCompare(countryName(b)));
  const awards = list.awards.filter((a) => (!sp.level || a.levels.includes(sp.level)) && (!sp.country || a.countries.includes(sp.country)));
  const shown = view === "scholarships" ? [] : programmes[view].filter(here);
  // what's likely first. without their grades nothing can be said about any: that's asked once, above the list
  const bands = countBands(shown.map((m) => m.chance.band)), judged = view !== "dropped" && bands.likely + bands.possible + bands.ambitious > 0;
  const kind = judged && KINDS.includes(sp.kind as Band) && bands[sp.kind as Band] ? (sp.kind as Band) : null;
  const cards = kind ? shown.filter((m) => m.chance.band === kind) : shown;
  const balance = judged ? balanceLine(bands) : null;
  const asks = view === "dropped" ? [] : shown.flatMap((m) => m.chance.parts.flatMap((x) => (x.ask ? [x.ask] : [])));
  const anything = list.programmes.length + list.dropped.length > 0;

  // what the agents learned about each place, newest first
  const seen = new Set<string>();
  const notes = (strat ?? []).flatMap((e) => {
    const c = (e.context ?? {}) as { region?: string; strategy_notes?: string[] };
    const r = c.region ?? "us";
    if (seen.has(r)) return [];
    seen.add(r);
    return (c.strategy_notes ?? []).map((text) => ({ region: r, text }));
  });

  const invite = view === "shortlisted" && programmes.shortlisted.length ? await inviteCode(auth.user.id).catch(() => null) : null;
  const best = view === "shortlisted" ? programmes.shortlisted[0] : undefined;
  const { data: bestRow } = best ? await auth.sb.from("applications").select("programs(id, name, degree, duration_months, tuition_usd, app_fee_usd, test_policy, ielts_min, toefl_min, fee_waiver, deadlines, funding_signals, url, verified_at, schools(name, city, state, country))").eq("id", best.id).maybeSingle() : { data: null };
  const share = bestRow?.programs ? shareProps({ ...(bestRow.programs as unknown as Parameters<typeof shareProps>[0]), school: (bestRow.programs as unknown as { schools: Parameters<typeof shareProps>[0]["school"] }).schools }, invite, list.today) : null;

  return (
    <>
      {(finding || lookingForAwards) && <AutoRefresh every={20_000} />}
      <PageHeader
        title="Shortlist"
        actions={view === "scholarships" ? <ScholarshipButton running={lookingForAwards} variant="secondary" /> : <ReconButton running={!!finding} hasRows={anything} variant={anything ? "secondary" : "primary"} />}
      />

      <Filters
        label="What to show"
        className="mb-4"
        items={TABS.filter(([k]) => counts[k] > 0 || k === "shortlisted" || k === view).map(([k, label]) => ({ href: href(k), label, count: counts[k], on: view === k }))}
      />

      <div className="mb-6 space-y-3 lg:mb-8">
        {view === "scholarships" ? (
          list.awards.length > 0 && <AutoScholarships on={list.auto} />
        ) : (
          <Preferences regions={prof.preferences.regions ?? []} degreeTypes={prof.goals.degree_types ?? []} allRegions={REGIONS} spoken={Object.fromEntries(Object.keys(REGIONS).map((r) => [r, regionName(r)]))} level={prof.goals.study_level} maxRegions={plan.maxRegions} />
        )}
        {finding && view !== "scholarships" && (
          <p role="status" className="flex items-center gap-3 rounded-[20px] bg-soft px-5 py-3.5 text-[16px]">
            <LoaderCircle className="size-[18px] shrink-0 animate-spin" aria-hidden />
            {finding.programmes ? `Your agents have checked ${finding.programmesDone} of ${finding.programmes} programmes. New ones appear here.` : `Your agents are searching${finding.places.length ? ` in ${finding.places.join(", ")}` : ""}. New programmes appear here.`}
          </p>
        )}
        {list.failed > 0 && !finding && view !== "scholarships" && (
          <Notice tone="stop">
            {list.failed === 1 ? "One search" : `${list.failed} searches`} didn&apos;t finish. Choose Find more to run {list.failed === 1 ? "it" : "them"} again.
          </Notice>
        )}
        {list.regions.length > 1 && view !== "scholarships" && view !== "dropped" && (
          <Filters label="Where" items={[{ href: href(view), label: "Everywhere", on: !sp.region }, ...list.regions.map((r) => ({ href: href(view, { region: r.id }), label: r.name.charAt(0).toUpperCase() + r.name.slice(1), on: sp.region === r.id }))]} />
        )}
        {view === "scholarships" && (levels.length > 1 || countries.length > 1) && (
          <Filters
            label="Which scholarships"
            items={[
              { href: href("scholarships"), label: "All", on: !sp.level && !sp.country },
              ...(levels.length > 1 ? levels.map((l) => ({ href: href("scholarships", { level: l, country: sp.country }), label: levelText([l])!, on: sp.level === l })) : []),
              ...(countries.length > 1 ? countries.map((c) => ({ href: href("scholarships", { level: sp.level, country: c }), label: countryName(c), on: sp.country === c })) : []),
            ]}
          />
        )}
        {view === "scholarships" && (list.won.applied > 0 || list.won.awarded > 0) && (
          <p className="text-[16px]">
            <span className="font-semibold tabular">{list.won.applied}</span> applied for
            {list.won.awarded > 0 && (
              <>
                , <span className="font-semibold tabular">{list.won.awarded}</span> won
                {list.won.awardedUsd > 0 ? `, $${list.won.awardedUsd.toLocaleString("en-US")} in all` : ""}
              </>
            )}
          </p>
        )}
      </div>

      {view === "scholarships" ? (
        awards.length ? (
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {awards.map((a) => (
              <li key={a.id}>
                <AwardCard a={a} />
              </li>
            ))}
          </ul>
        ) : list.awards.length ? (
          <Empty thing="medal" title="Nothing matches that" body="Choose another level or country." />
        ) : (
          <Empty thing="medal" title="No scholarships yet" body="Your agents look for funding that fits your profile, and where you're from." action={<ScholarshipButton running={lookingForAwards} size="lg" />} />
        )
      ) : shown.length ? (
        <div className="space-y-7 lg:space-y-9">
          {asks.includes("grades") || asks.includes("funding") ? <AskFirst only={["grades", "funding", "budget"]} /> : null}
          {judged && (
            <div>
              <Balance counts={bands} on={kind} href={(k) => href(view, { region: sp.region, kind: k ?? undefined })} />
              {balance && <p className="mt-3 max-w-[66ch] px-1 text-[16.5px] leading-[1.45]">{balance} Choose Find more, and your agents look for those first.</p>}
            </div>
          )}
          <ul className="grid gap-x-5 gap-y-8 md:grid-cols-2 lg:grid-cols-3 lg:gap-y-10">
            {cards.map((m) => (
              <li key={m.id}>
                <ProgrammeCard m={m} />
              </li>
            ))}
          </ul>
        </div>
      ) : !anything && !finding ? (
        <Empty thing="telescope" title="Find where you fit" body="Your agents read the schools' own pages for deadlines, fees, tests and funding. It takes a few minutes for each place." action={<ReconButton running={false} hasRows={false} size="lg" />} />
      ) : (
        <Empty
          thing="telescope"
          title={view === "shortlisted" ? "Nothing on your shortlist" : "Nothing here"}
          body={view === "shortlisted" ? (counts.checking ? "The ones that need a closer look are under Worth a check." : finding ? "The first ones appear here in a few minutes." : "Choose Find more, and your agents look again.") : "Programmes you set aside are kept here."}
        />
      )}

      {notes.length > 0 && view !== "scholarships" && view !== "dropped" && (
        <div className="mt-12">
          <StrategyNotes notes={notes} regions={REGIONS} />
        </div>
      )}
      {/* sharing comes after the list, never above it */}
      {share && (
        <div className="mt-8">
          <ShareAsk s={share} storageKey="iv_share_ask_shortlist" title={`Know someone who'd want to study at ${best!.school.short}?`} body="Send them its deadline, fees and requirements. If they join through your link and finish setup, you both get one application free." />
        </div>
      )}
    </>
  );
}
