import Link from "next/link";
import { every } from "@/lib/paging";
import { admin } from "@/lib/supabase/admin";
import { runsSince } from "@/lib/runs";
import { dayStartUTC } from "@/lib/credit-rules";
import manifestJson from "../../../data/funding/sources.json";
import { loadAdmin, scope } from "./data";
import { href, type Range } from "./range";
import { nextRefresh, reviewReason } from "./sections";
import { $, Empty, Panel, Pill, Table, UserLink, ago, date, linkCls } from "./views";
import { Box, PageTitle } from "./parts";
import { ReviewActions } from "./funding-review";

// the funding catalog (scripts/funding; founder's redesign, 7 dec 2026): how big it is and what's in it, the records
// waiting for a person, the sources and how each is kept true, the agent's rechecks, and who it has matched. what's
// in the database when the catalog is loaded; before that (migration 0042 not run), what the collectors wrote.

type Line = {
  name: string;
  url: string;
  publisher?: string;
  source_type?: string;
  country?: string | null;
  refresh?: string;
  collected_at?: string;
  records: number;
  rejected?: number;
  by_status?: Record<string, number>;
  by_category?: Record<string, number>;
  needs_review?: number;
  intl_eligible?: number;
};
const MANIFEST = manifestJson as unknown as Record<string, Line>;
const PER_DAY = Number(process.env.FUNDING_RECHECKS_PER_DAY ?? 2500);

const KIND: Record<string, string> = {
  apprenticeship: "Apprenticeships",
  scholarship: "Scholarships",
  work_study: "Work and study",
  bursary: "Bursaries",
  prize: "Prizes",
  fellowship: "Fellowships",
  loan: "Loans",
  grant: "Grants",
  research_grant: "Research grants",
  travel_grant: "Travel grants",
  tuition_discount: "Fee discounts",
  fee_waiver: "Fee waivers",
  assistantship: "Assistantships",
  studentship: "Studentships",
  other: "Other",
};

// sites that refuse automated requests, and the official channel used instead (scripts/funding/README.md: keep in step)
const REFUSED = [
  ["British Council (GREAT Scholarships)", "Each university's own GREAT page"],
  ["campuschina.org, csc.edu.cn", "Each Chinese embassy's own notice"],
  ["dfat.gov.au (Australia Awards)", "australiaawardsafrica.org"],
  ["Oxford (Clarendon)", "Checked by hand, recorded as a review"],
  ["Melbourne, Monash, Otago, ANU", "Study Australia and Universities NZ"],
  ["stipendienlotse.de", "Certificate expired: waiting"],
  ["BA Jobsuche", "The IHK apprenticeship market"],
  ["grants.at", "Needs a session token: ask OeAD for the data"],
] as const;

const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString("en-US");
const totals = () => {
  const lines = Object.values(MANIFEST);
  const sum = (f: (l: Line) => number) => lines.reduce((s, l) => s + f(l), 0);
  const st = (k: string) => sum((l) => l.by_status?.[k] ?? 0);
  const cats = new Map<string, number>();
  for (const l of lines) for (const [c, n] of Object.entries(l.by_category ?? {})) cats.set(c, (cats.get(c) ?? 0) + n);
  return { records: sum((l) => l.records), sources: lines.length, open: st("open") + st("rolling"), upcoming: st("upcoming"), unknown: st("unknown"), closed: st("closed"), ended: 0, intl: sum((l) => l.intl_eligible ?? 0), review: sum((l) => l.needs_review ?? 0), cats };
};

// the catalog in the database (null until migration 0042 and a load)
async function loaded() {
  const db = admin();
  const base = () => db.from("funding_opportunities").select("id", { count: "exact", head: true }).not("source_id", "is", null);
  const [all, open, rolling, upcoming, unknown, closed, ended, intl, review, sources] = await Promise.all([
    base(),
    base().eq("status", "open"),
    base().eq("status", "rolling"),
    base().eq("status", "upcoming"),
    base().eq("status", "unknown"),
    base().eq("status", "closed"),
    base().eq("status", "discontinued"),
    base().eq("intl_eligible", true).neq("status", "discontinued"),
    base().eq("review_state", "needs_review"),
    db.from("funding_sources").select("key, records, collected_at"),
  ]);
  // the tables are there once 0042 has run, but nothing is in them until the first load
  if (all.error || sources.error || !(sources.data ?? []).length) return null;
  return {
    records: all.count ?? 0,
    open: (open.count ?? 0) + (rolling.count ?? 0),
    upcoming: upcoming.count ?? 0,
    unknown: unknown.count ?? 0,
    closed: closed.count ?? 0,
    ended: ended.count ?? 0,
    intl: intl.count ?? 0,
    review: review.count ?? 0,
    sources: new Map((sources.data ?? []).map((s) => [s.key as string, { records: s.records as number, at: s.collected_at as string | null }])),
  };
}

function NotLoaded() {
  return (
    <div className="rounded-[14px] border border-signal/30 bg-signal/5 px-4 py-3 text-[13.5px]">
      <p className="font-medium text-signal">The catalog isn&apos;t in the database yet</p>
      <p className="mt-0.5 text-muted">Run migration 0042 in the Supabase SQL editor, then GitHub Actions › Load funding catalog. Until then the numbers here are from the collected files, and students aren&apos;t matched from it.</p>
    </div>
  );
}

type Waiting = {
  id: string;
  name: string;
  sponsor: string | null;
  institution: string | null;
  url: string | null;
  deadline: string | null;
  amount_min: number | null;
  amount_max: number | null;
  currency: string | null;
  status: string | null;
  intl_eligible: boolean | null;
  details: Record<string, unknown> | null;
  funding_sources: { key: string; name: string } | null;
};

async function waitingRecords(from: number, to: number, source?: string) {
  const db = admin();
  let q = db
    .from("funding_opportunities")
    .select(`id, name, sponsor, institution, url, deadline, amount_min, amount_max, currency, status, intl_eligible, details, funding_sources${source ? "!inner" : ""}(key, name)`, { count: "exact" })
    .eq("review_state", "needs_review")
    .not("source_id", "is", null)
    .order("updated_at", { ascending: false })
    .range(from, to);
  if (source) q = q.eq("funding_sources.key", source);
  const { data, count, error } = await q;
  if (error) return { rows: [] as Waiting[], count: 0, notes: new Map<string, string>() };
  const rows = (data ?? []) as unknown as Waiting[];
  // the agent's own words for why it handed a record back, where it did
  const notes = new Map<string, string>();
  if (rows.length) {
    const { data: rv } = await db.from("funding_reviews").select("opportunity_id, notes, created_at").in("opportunity_id", rows.map((r) => r.id)).eq("reviewer", "agent:funding").eq("outcome", "needs_review").order("created_at", { ascending: false });
    for (const x of rv ?? []) if (!notes.has(x.opportunity_id as string) && x.notes) notes.set(x.opportunity_id as string, String(x.notes));
  }
  return { rows, count: count ?? rows.length, notes };
}

function money(r: { amount_min: number | null; amount_max: number | null; currency: string | null }) {
  const n = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (r.amount_max == null && r.amount_min == null) return null;
  const c = r.currency ? `${r.currency} ` : "";
  return r.amount_min != null && r.amount_max != null && r.amount_min !== r.amount_max ? `${c}${n(r.amount_min)}–${n(r.amount_max)}` : `${c}${n((r.amount_max ?? r.amount_min)!)}`;
}

function WaitingList({ rows, notes }: { rows: Waiting[]; notes: Map<string, string> }) {
  if (!rows.length) return <p className="border-t border-line/70 px-4 py-3 text-[13.5px] text-muted">Nothing waiting for a person.</p>;
  return (
    <ul>
      {rows.map((r) => (
        <li key={r.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-t border-line/70 px-4 py-3">
          <div className="min-w-0 flex-[1_1_22rem]">
            <p className="font-medium">
              {r.url ? (
                <a href={r.url} target="_blank" rel="noreferrer noopener" className="decoration-current/30 underline-offset-4 hover:underline">
                  {r.name}
                </a>
              ) : (
                r.name
              )}
            </p>
            <p className="mt-0.5 text-[12.5px] text-muted">
              {[r.institution || r.sponsor, r.funding_sources ? `via ${r.funding_sources.name}` : null, money(r), r.deadline ? `closes ${date(r.deadline)}` : null].filter(Boolean).join(" · ")}
            </p>
            <p className="mt-0.5 text-[12.5px] text-signal">{reviewReason(r.funding_sources?.key, r.details, notes.get(r.id))}</p>
          </div>
          <ReviewActions id={r.id} facts={{ deadline: r.deadline, amount_min: r.amount_min, amount_max: r.amount_max, currency: r.currency, status: r.status, intl_eligible: r.intl_eligible }} />
        </li>
      ))}
    </ul>
  );
}

// today's rechecks by the funding agent: how many, what they found, what they cost
async function rechecksToday() {
  const db = admin();
  const since = dayStartUTC();
  const [done, failed, reviews, runs] = await Promise.all([
    db.from("jobs").select("id", { count: "exact", head: true }).eq("agent", "funding").eq("task", "recheck").eq("status", "done").gte("finished_at", since),
    db.from("jobs").select("id", { count: "exact", head: true }).eq("agent", "funding").eq("task", "recheck").eq("status", "failed").gte("finished_at", since),
    every<{ outcome: string }>((a, b) => db.from("funding_reviews").select("outcome").eq("reviewer", "agent:funding").gte("created_at", since).order("id").range(a, b)),
    runsSince<{ cost_usd: number | null }>("cost_usd", since, undefined, "funding").catch(() => []),
  ]);
  const by = new Map<string, number>();
  for (const x of reviews) by.set(x.outcome, (by.get(x.outcome) ?? 0) + 1);
  return { done: done.count ?? 0, failed: failed.count ?? 0, fixed: by.get("fixed") ?? 0, handed: by.get("needs_review") ?? 0, models: runs.length, cost: runs.reduce((s, x) => s + (Number(x.cost_usd) || 0), 0) };
}

export async function FundingView({ range: r, everyone }: { range: Range; everyone: boolean }) {
  const [db, file, queue, today] = await Promise.all([loaded(), Promise.resolve(totals()), waitingRecords(0, 4), rechecksToday()]);
  const t = db ?? { ...file, sources: null };
  const go = (view: string, extra: Record<string, string> = {}) => href(view, r, everyone, extra);
  const cats = [...file.cats.entries()].sort((a, b) => b[1] - a[1]);
  const topCat = cats[0]?.[1] || 1;
  const sources = Object.entries(MANIFEST).sort((a, b) => b[1].records - a[1].records);
  const next = nextRefresh();
  return (
    <div className="space-y-6">
      <PageTitle title="Funding catalog" sub={`${fmt(t.records)} scholarships, grants, loans, discounts and apprenticeships from ${file.sources} official sources. Every fact is checked against its own page.`}>
        <Link href={go("funding-sources")} className="tap inline-flex min-h-10 items-center rounded-[10px] border border-line bg-surface px-4 text-[13.5px] transition hover:border-foreground/40">
          Sources
        </Link>
        <Link href={go("funding-review")} className="tap inline-flex min-h-10 items-center rounded-[10px] bg-ink px-4 text-[13.5px] font-medium text-on-ink">
          Open the review queue
        </Link>
      </PageTitle>
      {db ? null : <NotLoaded />}

      <dl className="grid grid-cols-[repeat(auto-fit,minmax(11.5rem,1fr))] gap-3">
        {[
          ["In the catalog", fmt(t.records), `from ${file.sources} sources`, ""],
          ["Open now", fmt(t.open), `and ${fmt(t.upcoming)} opening soon`, "text-go"],
          ["No dates on the page", fmt(t.unknown), "mostly apprenticeship offers", ""],
          ["Closed", fmt(t.closed), t.ended ? `and ${fmt(t.ended)} ended` : "kept, never matched", ""],
          ["Say they take international students", fmt(t.intl), "most university awards don't say", ""],
          ["Waiting for a person", fmt(t.review), "hidden from students until checked", t.review ? "text-signal" : ""],
        ].map(([label, value, sub, cls]) => (
          <div key={label} className="rounded-[14px] border border-line bg-surface px-4 py-3 shadow-card">
            <dt className="text-[12.5px] text-muted">{label}</dt>
            <dd className={`mt-1 font-serif text-[28px] leading-none tabular-nums ${cls}`}>{value}</dd>
            <dd className="mt-1.5 text-[12.5px] text-muted">{sub}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_36rem] flex-col gap-6">
          <Box title="Waiting for a person" note={db ? `${fmt(queue.count)} · hidden from students until checked` : `${fmt(file.review)} in the files`} action={db ? <Link href={go("funding-review")} className={linkCls}>All of them</Link> : null}>
            {db ? <WaitingList rows={queue.rows} notes={queue.notes} /> : <p className="border-t border-line/70 px-4 py-3 text-[13.5px] text-muted">The queue opens here once the catalog is loaded.</p>}
          </Box>

          <Box title="Sources" note={`${file.sources} sources`} action={<Link href={go("funding-sources")} className={linkCls}>All of them</Link>}>
            <div className="border-t border-line/70">
              <SourcesTable rows={sources.slice(0, 9)} db={db?.sources ?? null} />
            </div>
          </Box>
        </div>

        <div className="flex min-w-0 flex-[1_1_22rem] flex-col gap-6">
          <Box title="What's in it" note="as collected">
            <div className="px-4 pb-4 pt-1">
              {cats.map(([c, n]) => (
                <div key={c} className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_4.5rem] items-center gap-2.5 py-1 text-[13px]">
                  <span className="truncate">{KIND[c] ?? c}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
                    <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(1, (n / topCat) * 100)}%` }} />
                  </span>
                  <span className="text-right tabular-nums">{fmt(n)}</span>
                </div>
              ))}
            </div>
          </Box>

          <Box title="Today's rechecks" action={<Link href={go("funding-rechecks")} className={linkCls}>Log</Link>}>
            <div className="px-4 pb-4 pt-1 text-[13.5px]">
              <p className="mb-2 text-[13px] text-muted">Each award&apos;s own page, a quarter after the last look or the day after a deadline.</p>
              {db ? (
                <dl>
                  {[
                    ["Rechecked", `${fmt(today.done)} of ${fmt(PER_DAY)}`],
                    ["Needed the model", fmt(today.models)],
                    ["Facts updated from the page", fmt(today.fixed)],
                    ["Handed to a person", fmt(today.handed)],
                    ["Page couldn't be read", fmt(today.failed)],
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-3 border-t border-line/70 py-2">
                      <dt className="text-muted">{label}</dt>
                      <dd className="font-medium tabular-nums">{value}</dd>
                    </div>
                  ))}
                  <div className="flex justify-between gap-3 border-t border-line/70 pt-2">
                    <dt className="text-muted">Spend today</dt>
                    <dd className="font-medium tabular-nums">{$(today.cost)}</dd>
                  </div>
                </dl>
              ) : (
                <p className="text-muted">They start once the catalog is loaded.</p>
              )}
            </div>
          </Box>

          <Box title="Quarterly re-collection">
            <div className="px-4 pb-4 pt-1 text-[13.5px]">
              <p>
                Next run <b>{next.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}</b>, in GitHub Actions (Refresh funding catalog). Whole boards and PDF lists are read again; what they no longer list is marked ended.
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
                {sources
                  .filter(([, l]) => l.refresh === "collector")
                  .map(([key, l]) => (
                    <li key={key}>{l.name}</li>
                  ))}
                <li>The smaller official sources, for new awards</li>
              </ul>
              <p className="mt-2 text-[12.5px] text-muted">It never loads an older copy, and holds back a run under 60% of the last one.</p>
            </div>
          </Box>

          <Box title="Sites that refuse us">
            <ul className="pb-1 text-[13px]">
              {REFUSED.map(([site, instead]) => (
                <li key={site} className="border-t border-line/70 px-4 py-2">
                  <span className="block font-medium">{site}</span>
                  <span className="block text-[12.5px] text-muted">{instead}</span>
                </li>
              ))}
            </ul>
          </Box>
        </div>
      </div>
    </div>
  );
}

function SourcesTable({ rows, db }: { rows: [string, Line][]; db: Map<string, { records: number; at: string | null }> | null }) {
  return (
    <Table head={["Source", "Records", "Kept true by", "Collected", db ? "Loaded" : "State", ...(db ? ["State"] : [])]} min="46rem">
      {rows.map(([key, l]) => {
        const inDb = db?.get(key);
        return (
          <tr key={key}>
            <td className="max-w-[20rem] px-4 py-2.5">
              <a href={l.url} target="_blank" rel="noreferrer noopener" className="block truncate font-medium decoration-current/30 underline-offset-4 hover:underline">
                {l.name}
              </a>
              <span className="block truncate text-[12px] text-muted">{l.publisher}</span>
            </td>
            <td className="px-4 py-2.5 text-right tabular-nums">{fmt(l.records)}</td>
            <td className="px-4 py-2.5 text-muted">{l.refresh === "collector" ? "Re-collected each quarter" : "Each record's own page"}</td>
            <td className="whitespace-nowrap px-4 py-2.5 text-muted">{l.collected_at ? date(l.collected_at) : "·"}</td>
            {db ? <td className="whitespace-nowrap px-4 py-2.5 text-muted">{inDb ? `${fmt(inDb.records)}, ${inDb.at ? date(inDb.at) : "·"}` : "not loaded"}</td> : null}
            <td className="px-4 py-2.5">{l.needs_review ? <Pill tone="signal">{fmt(l.needs_review)} to check</Pill> : <Pill tone="go">OK</Pill>}</td>
          </tr>
        );
      })}
    </Table>
  );
}

// every record waiting for a person, 50 at a time, optionally from one source
export async function FundingReviewView({ range: r, everyone, page, source }: { range: Range; everyone: boolean; page: number; source?: string }) {
  const per = 50;
  const from = (Math.max(1, page) - 1) * per;
  const db = await loaded();
  const pick = source && MANIFEST[source] ? source : undefined;
  const { rows, count, notes } = db ? await waitingRecords(from, from + per - 1, pick) : { rows: [], count: 0, notes: new Map<string, string>() };
  const pages = Math.max(1, Math.ceil(count / per));
  const go = (extra: Record<string, string>) => href("funding-review", r, everyone, extra);
  const withQueue = Object.entries(MANIFEST).filter(([, l]) => l.needs_review);
  return (
    <div className="space-y-6">
      <PageTitle title="Review queue" sub="Records a collector or the recheck couldn't confirm. Students don't see them until a person says they're right, fixes them, or rejects them." />
      {db ? null : <NotLoaded />}
      <div className="flex flex-wrap gap-1.5 text-[13px]">
        <Link href={go({})} aria-current={!pick ? "true" : undefined} className={`rounded-lg px-3 py-1.5 ${!pick ? "bg-neutral-100 font-medium dark:bg-neutral-800" : "text-muted hover:text-foreground"}`}>
          Every source
        </Link>
        {withQueue.map(([key, l]) => (
          <Link key={key} href={go({ source: key })} aria-current={pick === key ? "true" : undefined} className={`rounded-lg px-3 py-1.5 ${pick === key ? "bg-neutral-100 font-medium dark:bg-neutral-800" : "text-muted hover:text-foreground"}`}>
            {l.name} ({fmt(l.needs_review)})
          </Link>
        ))}
      </div>
      <Box title={`${fmt(count)} waiting`} note={pages > 1 ? `page ${page} of ${pages}` : undefined}>
        {db ? <WaitingList rows={rows} notes={notes} /> : <p className="border-t border-line/70 px-4 py-3 text-[13.5px] text-muted">The queue opens here once the catalog is loaded.</p>}
        {pages > 1 ? (
          <nav aria-label="Pages" className="flex justify-between border-t border-line/70 px-4 py-3 text-[13px]">
            {page > 1 ? (
              <Link href={go({ ...(pick ? { source: pick } : {}), page: String(page - 1) })} className={linkCls}>
                Newer
              </Link>
            ) : (
              <span />
            )}
            {page < pages ? (
              <Link href={go({ ...(pick ? { source: pick } : {}), page: String(page + 1) })} className={linkCls}>
                Older
              </Link>
            ) : null}
          </nav>
        ) : null}
      </Box>
    </div>
  );
}

export async function FundingSourcesView() {
  const db = await loaded();
  const rows = Object.entries(MANIFEST).sort((a, b) => b[1].records - a[1].records);
  return (
    <div className="space-y-6">
      <PageTitle title="Sources" sub="Where the catalog comes from, how each source is kept true, and when it was last collected and loaded. The collectors and their rules are in scripts/funding." />
      {db ? null : <NotLoaded />}
      <Panel title={`${rows.length} sources`} note="Each record's own page: the funding agent rechecks it a quarter after the last look. Re-collected: the whole source is read again each quarter.">
        <SourcesTable rows={rows} db={db?.sources ?? null} />
      </Panel>
    </div>
  );
}

// the funding agent's last 150 verdicts
export async function FundingRechecksView() {
  const db = admin();
  const [today, { data, error }] = await Promise.all([
    rechecksToday(),
    db.from("funding_reviews").select("outcome, notes, fields, created_at, funding_opportunities(name, url)").eq("reviewer", "agent:funding").order("created_at", { ascending: false }).limit(150),
  ]);
  const OUT: Record<string, [string, "go" | "signal" | "stop" | undefined]> = { ok: ["Still right", "go"], fixed: ["Updated", "go"], needs_review: ["Handed to a person", "signal"], rejected: ["Rejected", "stop"] };
  return (
    <div className="space-y-6">
      <PageTitle title="Rechecks" sub={`Today: ${fmt(today.done)} of ${fmt(PER_DAY)} rechecked, ${fmt(today.models)} needed the model, ${$(today.cost)} spent. A page that's unchanged, or still states every fact on file, is passed without the model.`} />
      {error ? <NotLoaded /> : null}
      <Panel title="What the agent found" note="Newest first, the last 150 it reported. Unchanged pages aren't listed." scroll="xl">
        <Table head={["When", "Record", "Verdict", "What changed"]} min="44rem">
          {(data ?? []).length ? (
            (data ?? []).map((x, i) => {
              const rec = x.funding_opportunities as unknown as { name: string; url: string | null } | null;
              const [label, tone] = OUT[x.outcome as string] ?? [String(x.outcome), undefined];
              const changed = Object.keys((x.fields as Record<string, unknown>) ?? {});
              return (
                <tr key={i}>
                  <td className="whitespace-nowrap px-4 py-2.5 text-muted">{ago(x.created_at as string)}</td>
                  <td className="max-w-[22rem] px-4 py-2.5">
                    <span className="block truncate font-medium">{rec?.name ?? "deleted record"}</span>
                    {x.notes ? <span className="block truncate text-[12px] text-muted">{String(x.notes)}</span> : null}
                  </td>
                  <td className="px-4 py-2.5">
                    <Pill tone={tone}>{label}</Pill>
                  </td>
                  <td className="px-4 py-2.5 text-muted">{changed.length ? changed.join(", ").replace(/_/g, " ") : "·"}</td>
                </tr>
              );
            })
          ) : (
            <Empty cols={4}>No rechecks yet.</Empty>
          )}
        </Table>
      </Panel>
    </div>
  );
}

// who the catalog has matched, in the period (the scholarships agent writes user_funding)
export async function FundingMatchesView({ range: r, everyone }: { range: Range; everyone: boolean }) {
  const db = admin();
  const [d, { data, error }] = await Promise.all([
    loadAdmin(),
    db
      .from("user_funding")
      .select("user_id, fit, status, created_at, funding_opportunities!inner(name, sponsor, institution, amount_min, amount_max, currency, deadline, url, source_id)")
      .not("funding_opportunities.source_id", "is", null)
      .gte("created_at", r.from)
      .lte("created_at", r.to)
      .order("created_at", { ascending: false })
      .limit(300),
  ]);
  const { ids } = scope(d, everyone);
  const users = new Map(d.users.map((u) => [u.id, u]));
  const rows = (data ?? []).filter((x) => everyone || ids.has(x.user_id as string));
  const people = new Set(rows.map((x) => x.user_id as string)).size;
  const FIT: Record<string, [string, "go" | "signal" | undefined]> = { strong: ["Strong", "go"], possible: ["Good", undefined], long_shot: ["Long shot", "signal"] };
  return (
    <div className="space-y-6">
      <PageTitle title="Matches" sub={`${fmt(rows.length)} awards from the catalog matched to ${fmt(people)} ${people === 1 ? "person" : "people"} in ${r.label}${rows.length === 300 ? " (the latest 300)" : ""}.`} />
      {error ? <NotLoaded /> : null}
      <Panel title="Newest first" scroll="xl">
        <Table head={["When", "Person", "Award", "Amount", "Closes", "Fit", "Status"]} min="56rem">
          {rows.length ? (
            rows.map((x, i) => {
              const o = x.funding_opportunities as unknown as { name: string; sponsor: string | null; institution: string | null; amount_min: number | null; amount_max: number | null; currency: string | null; deadline: string | null; url: string | null };
              const u = users.get(x.user_id as string);
              const [fit, tone] = FIT[x.fit as string] ?? ["·", undefined];
              return (
                <tr key={i}>
                  <td className="whitespace-nowrap px-4 py-2.5 text-muted">{ago(x.created_at as string)}</td>
                  <td className="max-w-[14rem] truncate px-4 py-2.5">{u ? <UserLink u={u} r={r} everyone={everyone} /> : "deleted account"}</td>
                  <td className="max-w-[22rem] px-4 py-2.5">
                    <span className="block truncate font-medium">{o.name}</span>
                    <span className="block truncate text-[12px] text-muted">{o.institution || o.sponsor}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 tabular-nums">{money(o) ?? "·"}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-muted">{o.deadline ? date(o.deadline) : "·"}</td>
                  <td className="px-4 py-2.5">
                    <Pill tone={tone}>{fit}</Pill>
                  </td>
                  <td className="px-4 py-2.5 text-muted">{String(x.status ?? "·")}</td>
                </tr>
              );
            })
          ) : (
            <Empty cols={7}>{error ? "The catalog isn't loaded yet." : `No catalog matches in ${r.label}.`}</Empty>
          )}
        </Table>
      </Panel>
    </div>
  );
}
