import Link from "next/link";
import { ourSide } from "@/lib/portal-progress";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { admin } from "@/lib/supabase/admin";
import { categoryOf, type Category } from "@/lib/pricing";
import { MILESTONES, duration } from "@/lib/first-submission";
import { STAGES, SUBMITTED, loadAdmin, scope } from "./data";
import { TeamToggle } from "./team-toggle";
import { GrantCredits } from "./grant-credits";
import { AccountActions } from "./account-actions";
import { MessageUser } from "./message-user";
import { href, inRange, type Range } from "./range";
import { paymentAttempts } from "@/lib/billing";
import { $, Activity, ago, Bar, date, DOC_SHORT, DocKinds, docLabel, Empty, ErrorList, type Ev, groupErrors, Kpis, linkCls, money, NOISE, Panel, Pill, reasonLabel, RUNNER_LABEL, runnerTone, runsIn, ScopeNote, stamp, Stat, STATUS_LABEL, Table, td, type Tone, UserLink } from "./kit";

// Users and one user, in the staff console

// ---- users ----

// the people list shows a page at a time (review G4): the page stays small however many accounts there are
const USERS_PAGE = 100;

export async function UsersView({ range: r, everyone, q, page = 1 }: { range: Range; everyone: boolean; q: string; page?: number }) {
  const [d, runs] = await Promise.all([loadAdmin(), runsIn<{ user_id: string; cost_usd: number | null; started_at: string }>("user_id, cost_usd, started_at", r)]);
  const spend = new Map<string, number>();
  for (const x of runs) spend.set(x.user_id, (spend.get(x.user_id) ?? 0) + (Number(x.cost_usd) || 0));
  const { users, hidden } = scope(d, everyone);
  const needle = q.trim().toLowerCase();
  // in the period: joined or did something in it (all time: everyone)
  const shown = users
    .filter((u) => r.allTime || inRange(u.joined, r) || inRange(u.lastActive, r))
    .filter((u) => !needle || [u.email, u.name, u.location, u.citizenship, u.applying?.replace("_", " "), u.fundingNeed && `${u.fundingNeed} funding`].some((x) => (x ?? "").toLowerCase().includes(needle)))
    .sort((a, b) => b.joined.localeCompare(a.joined));
  const pages = Math.max(1, Math.ceil(shown.length / USERS_PAGE));
  const at = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  const onPage = shown.slice((at - 1) * USERS_PAGE, at * USERS_PAGE);
  const pageHref = (n: number) => href("users", r, everyone, { ...(q ? { q } : {}), ...(n > 1 ? { page: String(n) } : {}) });
  const stageLabel = (key: string) => STAGES.find((s) => s.key === key)?.label ?? key;
  const dash = <span className="text-muted">·</span>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form method="get" action="/admin" className="flex items-center gap-2" role="search">
          <input type="hidden" name="view" value="users" />
          {r.key === "custom" ? (
            <>
              <input type="hidden" name="from" value={r.from.slice(0, 10)} />
              <input type="hidden" name="to" value={r.to.slice(0, 10)} />
            </>
          ) : r.key !== "30d" ? (
            <input type="hidden" name="range" value={r.key} />
          ) : null}
          {everyone && <input type="hidden" name="all" value="1" />}
          <label htmlFor="user-q" className="sr-only">
            Find a user
          </label>
          <input id="user-q" name="q" defaultValue={q} placeholder="Find by name, email or country" className="w-64 max-w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-[13.5px]" />
          <button className="tap rounded-lg border border-line px-3 py-1.5 text-[13px] hover:border-foreground/40">Find</button>
          {q && (
            <Link href={href("users", r, everyone)} className={`text-[13px] text-muted ${linkCls}`}>
              Clear
            </Link>
          )}
        </form>
        <ScopeNote hidden={hidden} everyone={everyone} r={r} view="users" />
      </div>
      <Panel
        title={`Users (${shown.length})`}
        action={pages > 1 ? <span className="text-[12.5px] text-muted">page {at} of {pages}</span> : undefined}
        note={`${r.allTime ? "Every account" : `Joined or active in ${r.label}`}, newest first. AI spend is for the same period. Mark your own and test accounts as team so the numbers show real applicants.`}
        scroll="xl"
      >
        <Table head={["User", "Counted as", "Joined", "Source", "Last active", "Furthest step", "Apps", "Submitted", "Stopped", "Documents", "Gmail", "Credits", "AI spend"]} min="86rem">
          {shown.length ? (
            onPage.map((u) => (
              <tr key={u.id}>
                <td className="max-w-[16rem] px-4 py-2.5">
                  <span className="block">
                    <UserLink u={u} r={r} everyone={everyone} />
                  </span>
                  <span className="block truncate text-[12px] text-muted">{[u.name ? u.email : "no name yet", u.plan !== "free" ? u.plan : null].filter(Boolean).join(", ")}</span>
                  {u.deactivated && <Pill tone="stop">Deactivated</Pill>}
                </td>
                <td className="px-4 py-2.5">
                  <TeamToggle userId={u.id} team={u.team} admin={u.admin} />
                </td>
                <td className="px-4 py-2.5 text-muted">{date(u.joined)}</td>
                <td className="px-4 py-2.5 text-muted">{u.source}</td>
                <td className="px-4 py-2.5 text-muted">{ago(u.lastActive)}</td>
                <td className="px-4 py-2.5">{stageLabel(u.stage)}</td>
                <td className={td}>{u.appCount || dash}</td>
                <td className={`${td} ${u.submitted ? "font-medium text-go" : ""}`}>{u.submitted || dash}</td>
                <td className={`${td} ${u.waiting ? "text-signal" : ""}`}>{u.waiting || dash}</td>
                <td className="px-4 py-2.5">
                  <DocKinds kinds={u.docKinds} />
                </td>
                <td className="px-4 py-2.5">{u.gmail?.status === "active" ? <Pill tone="go">Connected</Pill> : dash}</td>
                <td className={td}>
                  {u.credits || u.held ? u.credits : dash}
                  {u.held ? <span className="block text-[12px] text-muted">{u.held} set aside</span> : null}
                </td>
                <td className={td}>
                  {$(spend.get(u.id) ?? 0)}
                  <Bar share={(spend.get(u.id) ?? 0) / Math.max(0.01, u.budget)} tone={(spend.get(u.id) ?? 0) > u.budget * 0.9 ? "stop" : undefined} />
                </td>
              </tr>
            ))
          ) : (
            <Empty cols={13}>{needle ? `No user matches "${q}" in ${r.label}.` : `Nobody joined or was active in ${r.label}.`}</Empty>
          )}
        </Table>
        {pages > 1 ? (
          <nav aria-label="Pages" className="flex justify-between border-t border-line/70 px-4 py-3 text-[13px]">
            {at > 1 ? (
              <Link href={pageHref(at - 1)} className={linkCls}>
                Newer
              </Link>
            ) : (
              <span />
            )}
            {at < pages ? (
              <Link href={pageHref(at + 1)} className={linkCls}>
                Older
              </Link>
            ) : null}
          </nav>
        ) : null}
      </Panel>
    </div>
  );
}

// the credit wallet's words for the console (lib/wallet)
const CREDIT_SOURCE: Record<string, string> = { pack: "Bought a pack", pro: "Pro month", invite: "Invite reward", group: "Study group reward", converted: "Converted from an old pack", grant: "Given by the team", submission: "Old one-off submission" };
const CREDIT_USE: Record<string, string> = { application: "An application", check: "A programme check", request: "A funding request" };

// ---- one user ----

const FIT_LABEL: Record<string, [string, Tone]> = { strong: ["Strong", "go"], possible: ["Good", undefined], long_shot: ["Long shot", "signal"] };
type Match = { fit: string | null; status: string | null; created_at: string; funding_opportunities: { name: string; sponsor?: string | null; institution?: string | null; amount_min?: number | null; amount_max?: number | null; currency?: string | null; amount_usd?: number | null; deadline: string | null; url: string | null } | null };
const matchMoney = (o: NonNullable<Match["funding_opportunities"]>) => {
  const n = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (o.amount_max != null || o.amount_min != null) {
    const c = o.currency ? `${o.currency} ` : "";
    return o.amount_min != null && o.amount_max != null && o.amount_min !== o.amount_max ? `${c}${n(o.amount_min)}–${n(o.amount_max)}` : `${c}${n((o.amount_max ?? o.amount_min)!)}`;
  }
  return o.amount_usd ? `$${n(o.amount_usd)}` : null;
};

export async function UserView({ id, range: r, everyone, stopped }: { id: string; range: Range; everyone: boolean; stopped?: ReactNode }) {
  const db = admin();
  const d = await loadAdmin();
  const u = d.users.find((x) => x.id === id);
  if (!u) return <p className="text-muted">No account with that id. It may have been deleted.</p>;
  const matchCols = "fit, status, created_at, funding_opportunities(name, sponsor, institution, amount_min, amount_max, currency, deadline, url)";
  const [runs, { data: events }, { data: errors }, { data: jobs }, { data: docs }, { data: grants }, { data: uses }, matches, { data: wa }] = await Promise.all([
    runsIn<{ agent: string; cost_usd: number | null; status: string; started_at: string }>("agent, cost_usd, status, started_at", r, id),
    db.from("events").select("user_id, actor, action, application_id, created_at").eq("user_id", id).not("action", "in", `(${NOISE.join(",")})`).gte("created_at", r.from).lte("created_at", r.to).order("created_at", { ascending: false }).limit(150),
    db.from("agent_runs").select("agent, error, started_at").eq("user_id", id).eq("status", "failed").not("error", "is", null).gte("started_at", r.from).lte("started_at", r.to).order("started_at", { ascending: false }).limit(200),
    db.from("jobs").select("agent, task, status, last_error, attempts, run_at, finished_at").eq("user_id", id).in("status", ["queued", "running", "failed"]).order("created_at", { ascending: false }).limit(50),
    db.from("documents").select("id, kind, filename, status, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(200),
    db.from("credit_grants").select("source, amount, remaining, expires_at, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(50),
    db.from("credit_uses").select("kind, ref, amount, status, created_at").eq("user_id", id).neq("status", "released").order("created_at", { ascending: false }).limit(50),
    // funding the agents matched for them (the catalog's columns arrive with migration 0042; before it, the old ones)
    db
      .from("user_funding")
      .select(matchCols)
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(30)
      .then(async (x) => (x.error ? await db.from("user_funding").select("fit, status, created_at, funding_opportunities(name, amount_usd, deadline, url)").eq("user_id", id).order("created_at", { ascending: false }).limit(30) : x)),
    db.from("whatsapp_contacts").select("status").eq("user_id", id).maybeSingle(),
  ]);
  const mine = d.apps.filter((a) => a.userId === id).sort((a, b) => (b.updated ?? "").localeCompare(a.updated ?? ""));
  const appMap = new Map(d.apps.map((a) => [a.id, a]));
  const spent = runs.reduce((s, x) => s + (Number(x.cost_usd) || 0), 0);
  const cats: Record<Category, number> = { research: 0, writing: 0, core: 0 };
  for (const x of runs) cats[categoryOf(x.agent)] += Number(x.cost_usd) || 0;
  const errGroups = groupErrors(errors ?? []);
  const ours = mine.filter((a) => (a.runner === "needs_you" || a.runner === "failed") && ourSide({ status: a.status, runnerStatus: a.runner, reason: a.reason === "failed" ? null : a.reason, note: a.note }));
  const found = ((matches.data ?? []) as unknown as Match[]).filter((m) => m.funding_opportunities);
  const initials =
    (u.name || u.email)
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((x) => x[0]!.toUpperCase())
      .join("") || "?";
  const steps = [{ key: "signup", label: "Signed up", at: u.joined as string | null }, ...MILESTONES.map((m) => ({ key: m.key as string, label: m.label as string, at: u.journey.at[m.key] ?? null }))];
  const current = steps.findIndex((s) => !s.at);
  const btn = "tap inline-flex min-h-10 items-center rounded-[10px] border border-line bg-surface px-4 text-[13.5px] transition hover:border-foreground/40";

  return (
    <div className="space-y-6">
      <p className="text-[13px] text-muted">
        <Link href={href("users", r, everyone)} className={linkCls}>
          Everyone
        </Link>{" "}
        / {u.name || u.email}
      </p>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-[1_1_34rem] items-start gap-4">
          <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-brand/10 font-serif text-[22px] text-brand">
            {initials}
          </span>
          <div className="min-w-0">
            <h1 className="break-words font-serif text-[32px] font-medium leading-tight">{u.name || u.email}</h1>
            <p className="mt-1 text-[13.5px] text-muted">
              {u.name ? `${u.email} · ` : ""}
              {u.location ?? "location unknown"}
              {u.citizenship && u.citizenship !== u.location?.split(", ").pop() ? ` (${u.citizenship} citizen)` : ""} · joined {date(u.joined)} from {u.source}
              {u.invited ? " (invited)" : ""} · {u.lastActive ? `active ${ago(u.lastActive)}` : "no activity yet"}
            </p>
            <p className="mt-0.5 text-[13.5px] text-muted">
              {u.applying === "this_cycle" ? "Applying this cycle" : u.applying === "next_year" ? "Applying next year" : u.applying === "exploring" ? "Just exploring" : "Plans not asked yet"} ·{" "}
              {u.fundingNeed === "full" ? "needs full funding" : u.fundingNeed === "partial" ? "partial funding is fine" : u.fundingNeed === "self" ? "can pay" : "funding not asked yet"}
              {u.budgetUsd ? `, can cover about $${u.budgetUsd.toLocaleString()} a year` : ""}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {u.plan !== "free" ? <span className="rounded-full bg-ink px-2.5 py-0.5 text-[12px] font-semibold capitalize text-on-ink">{u.plan}</span> : <Pill>Free</Pill>}
              <Pill tone={u.gmail?.status === "active" ? "go" : undefined}>{u.gmail?.status === "active" ? "Gmail on" : "Gmail off"}</Pill>
              <Pill tone={wa?.status === "active" ? "go" : undefined}>{wa?.status === "active" ? "WhatsApp linked" : "No WhatsApp"}</Pill>
              {u.deactivated ? <Pill tone="stop">Deactivated: can&apos;t sign in, agents stopped</Pill> : null}
              <TeamToggle userId={u.id} team={u.team} admin={u.admin} />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="#message" className="tap inline-flex min-h-10 items-center rounded-[10px] bg-ink px-4 text-[13.5px] font-medium text-on-ink">
            Message
          </a>
          <a href="#credits" className={btn}>
            Give credits
          </a>
          <a href="#account" className={btn}>
            Account
          </a>
        </div>
      </div>

      <ol aria-label="Journey" className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-3 rounded-[14px] border border-line bg-surface p-4 shadow-card">
        {steps.map((s, i) => (
          <li key={s.key} className="flex items-start gap-2.5" title={s.at && s.key !== "signup" ? `${duration(Date.parse(s.at) - Date.parse(u.joined))} after sign-up` : undefined}>
            <span aria-hidden className={`grid size-[22px] shrink-0 place-items-center rounded-full border text-[11.5px] font-semibold ${s.at ? "border-go bg-go text-on-ink" : i === current ? "border-foreground text-foreground" : "border-line text-muted"}`}>
              {s.at ? "✓" : i + 1}
            </span>
            <span className="min-w-0">
              <span className="block text-[13px] font-medium leading-snug">{s.label}</span>
              <span className="block text-[12px] text-muted">{s.at ? date(s.at) : "not yet"}</span>
            </span>
          </li>
        ))}
      </ol>

      <Kpis>
        <Stat label="Applications" value={`${u.appCount}`} sub={`${u.submitted} submitted`} tone={u.submitted ? "go" : undefined} />
        <Stat label="Stopped" value={`${u.waiting}`} sub={ours.length ? `${ours.length} on our side` : "waiting on them or failed"} tone={ours.length ? "stop" : u.waiting ? "signal" : undefined} />
        <Stat label="Credits" value={`${u.credits}`} sub={u.held ? `${u.held} set aside for applications in progress` : "to use now"} tone={u.credits || u.held ? undefined : "signal"} />
        <Stat label="Paid, all time" value={u.payments.length ? money(u.payments) : "0"} sub={`${u.payments.length} payment${u.payments.length === 1 ? "" : "s"}`} />
        <Stat label={`AI, ${r.label}`} value={$(spent)} sub={`Research ${$(cats.research)}, writing ${$(cats.writing)}, core ${$(cats.core)}. Backstop ${$(u.budget)} a month`} tone={spent > u.budget * 0.9 ? "stop" : undefined} />
        <Stat label="Funding matched" value={`${found.length}`} sub={`${found.filter((m) => m.fit === "strong").length} strong`} tone={found.length ? "go" : undefined} />
        <Stat label="Documents" value={`${u.docs}`} sub={Object.keys(u.docKinds).map((kk) => DOC_SHORT[kk] ?? docLabel(kk)).join(", ") || "none uploaded"} />
      </Kpis>

      {/* what's stopped on this account, with its restart (admin/stopped) */}
      {stopped}
      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_36rem] flex-col gap-6">
          <Panel title={`Applications (${mine.length})`} note="Most recently worked on first." scroll="lg">
            <Table head={["School", "Status", "Agents", "What they said", "Portal", "Updated"]} min="58rem">
              {mine.length ? (
                mine.map((a) => (
                  <tr key={a.id}>
                    <td className="max-w-[16rem] px-4 py-2.5">
                      <span className="block truncate font-medium">{a.school}</span>
                      {a.program && <span className="block truncate text-[12px] text-muted">{a.program}</span>}
                    </td>
                    <td className="px-4 py-2.5">
                      <Pill tone={SUBMITTED.has(a.status) ? "go" : undefined}>{STATUS_LABEL[a.status] ?? a.status}</Pill>
                    </td>
                    <td className="px-4 py-2.5">
                      <Pill tone={runnerTone(a.runner)}>{RUNNER_LABEL[a.runner] ?? a.runner}</Pill>
                      {a.reason && a.reason !== "failed" && <span className="mt-1 block text-[12px] text-muted">{reasonLabel(a.reason)}</span>}
                    </td>
                    <td className="max-w-[22rem] px-4 py-2.5 text-[12.5px] text-muted">
                      <span className="line-clamp-2">{a.note || "·"}</span>
                    </td>
                    <td className="max-w-[10rem] truncate px-4 py-2.5 font-mono text-[12px] text-muted">{a.host ?? "·"}</td>
                    <td className="px-4 py-2.5 text-muted">{ago(a.updated)}</td>
                  </tr>
                ))
              ) : (
                <Empty cols={6}>No applications yet.</Empty>
              )}
            </Table>
          </Panel>

          <Panel title="Funding matched" note="What the scholarships agent found for them, newest first. Strong matches are sent to them." scroll="md" action={<Link href={href("funding-matches", r, everyone)} className={`text-muted ${linkCls}`}>All matches</Link>}>
            <ul className="divide-y divide-line">
              {found.length ? (
                found.map((m, i) => {
                  const o = m.funding_opportunities!;
                  const [fit, tone] = FIT_LABEL[m.fit ?? ""] ?? ["·", undefined];
                  return (
                    <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5">
                      <span className="min-w-0 flex-[1_1_18rem]">
                        {o.url ? (
                          <a href={o.url} target="_blank" rel="noreferrer noopener" className="block truncate font-medium decoration-current/30 underline-offset-4 hover:underline">
                            {o.name}
                          </a>
                        ) : (
                          <span className="block truncate font-medium">{o.name}</span>
                        )}
                        <span className="block truncate text-[12px] text-muted">{[o.institution || o.sponsor, m.status && m.status !== "identified" ? m.status : null].filter(Boolean).join(" · ") || "·"}</span>
                      </span>
                      <span className="shrink-0 text-[13px] font-medium tabular-nums">{matchMoney(o) ?? ""}</span>
                      <span className="w-24 shrink-0 text-[12.5px] text-muted">{o.deadline ? `closes ${date(o.deadline)}` : "no date given"}</span>
                      <Pill tone={tone}>{fit}</Pill>
                    </li>
                  );
                })
              ) : (
                <li className="px-4 py-3 text-[13px] text-muted">Nothing matched yet.</li>
              )}
            </ul>
          </Panel>

          <Panel title="History" note={`What happened on this account in ${r.label} (latest 150).`} scroll="lg">
            <Activity rows={(events ?? []) as Ev[]} apps={appMap} users={new Map([[u.id, u]])} r={r} everyone={everyone} showUser={false} />
          </Panel>

          <Panel title={`Documents (${(docs ?? []).length})`} note="What they uploaded, newest first, and whether the agents have read it." scroll="sm">
            <Table head={["Type", "File", "Read", "Uploaded"]} min="30rem">
              {(docs ?? []).length ? (
                (docs ?? []).map((dd) => (
                  <tr key={dd.id}>
                    <td className="whitespace-nowrap px-4 py-2">{docLabel(dd.kind)}</td>
                    <td className="max-w-[14rem] truncate px-4 py-2 text-muted" title={dd.filename}>
                      {dd.filename}
                    </td>
                    <td className="px-4 py-2">
                      <Pill tone={dd.status === "extracted" ? "go" : dd.status === "failed" ? "stop" : undefined}>{dd.status === "extracted" ? "Read" : dd.status === "failed" ? "Couldn't read" : dd.status === "extracting" ? "Reading" : "Waiting"}</Pill>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-muted">{date(dd.created_at)}</td>
                  </tr>
                ))
              ) : (
                <Empty cols={4}>No documents uploaded.</Empty>
              )}
            </Table>
          </Panel>
        </div>

        <div className="flex min-w-0 flex-[1_1_22rem] flex-col gap-6">
          {ours.map((a) => (
            <section key={a.id} aria-label={`${a.school}: stopped on our side`} className="rounded-[14px] border border-stop/30 bg-stop/5 px-4 py-4">
              <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-stop">Stopped on our side</p>
              <h2 className="mt-1.5 text-[15.5px] font-semibold">
                {a.school}
                {a.host ? <span className="font-normal text-muted"> · {a.host}</span> : null}
              </h2>
              <p className="mt-1.5 text-[13.5px]">{a.note || "No note from the agents."}</p>
              <p className="mt-1.5 text-[12.5px] text-muted">
                {a.reason ? `${reasonLabel(a.reason)} · ` : ""}stopped {ago(a.updated)} · they see &ldquo;Ivyward is working on this school&apos;s application form&rdquo;
              </p>
              <Link href={href("portals", r, everyone)} className="tap mt-3 inline-flex min-h-9 items-center rounded-[9px] bg-ink px-3.5 text-[13px] font-medium text-on-ink">
                Open application form runs
              </Link>
            </section>
          ))}

          <div id="message" className="scroll-mt-6">
            <Panel title="Send a message" note="Lands in their notifications, marked important, and by email if ticked. Sent messages show in History.">
              <MessageUser userId={u.id} firstName={(u.name ?? "").split(/\s+/)[0] || null} apps={mine.slice(0, 60).map((a) => ({ id: a.id, label: `${a.school}${a.program ? `: ${a.program}` : ""}` }))} />
            </Panel>
          </div>

          <div id="credits" className="scroll-mt-6 grid gap-6">
            <Panel title="Give credits" note="A refund, a goodwill top-up, a partner or ambassador reward, or your own testing. Logged with your reason.">
              <GrantCredits userId={u.id} />
            </Panel>
            <Panel title="Credits in and out" note={`${u.credits} to use, ${u.held} set aside. Newest first.`} scroll="sm">
              <Table head={["When", "What", "Credits", "Left or state"]} min="26rem">
                {[...(grants ?? []).map((g) => ({ at: g.created_at as string, what: CREDIT_SOURCE[g.source as string] ?? (g.source as string), n: `+${g.amount}`, state: `${g.remaining} left${g.expires_at ? `, until ${date(g.expires_at as string)}` : ""}` })), ...(uses ?? []).map((x) => ({ at: x.created_at as string, what: CREDIT_USE[x.kind as string] ?? (x.kind as string), n: `-${x.amount}`, state: x.status === "held" ? "set aside" : "spent" }))]
                  .sort((a, b) => b.at.localeCompare(a.at))
                  .slice(0, 60)
                  .map((row, i) => (
                    <tr key={i}>
                      <td className="whitespace-nowrap px-4 py-2 text-muted">{date(row.at)}</td>
                      <td className="px-4 py-2">{row.what}</td>
                      <td className={`${td} ${row.n.startsWith("+") ? "text-go" : ""}`}>{row.n}</td>
                      <td className="px-4 py-2 text-muted">{row.state}</td>
                    </tr>
                  ))}
                {!(grants ?? []).length && !(uses ?? []).length ? <Empty cols={4}>No credits yet.</Empty> : null}
              </Table>
            </Panel>
          </div>

          <Suspense fallback={<Panel title="Payment attempts" note="Asking Bachs…"><p className="px-4 py-3 text-[13px] text-muted">Loading…</p></Panel>}>
            <PaymentAttempts userId={u.id} />
          </Suspense>

          {(jobs ?? []).length > 0 && (
            <Panel title="Open and failed jobs" note="As they stand now." scroll="sm">
              <ul className="divide-y divide-line">
                {(jobs ?? []).map((j, i) => (
                  <li key={i} className="px-4 py-2 text-[13px]">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-[12.5px]">
                        {j.agent}.{j.task}
                      </span>
                      <Pill tone={j.status === "failed" ? "stop" : undefined}>
                        {j.status === "queued" ? `due ${ago(j.run_at)}` : j.status}
                        {j.attempts ? `, ${j.attempts} tries` : ""}
                      </Pill>
                    </div>
                    {j.last_error && <p className="mt-1 break-words font-mono text-[11.5px] text-muted">{String(j.last_error).slice(0, 240)}</p>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {errGroups.length > 0 && (
            <Panel title="AI calls that failed" note={`In ${r.label}, grouped by cause.`} scroll="sm">
              <ErrorList groups={errGroups} />
            </Panel>
          )}

          <div id="account" className="scroll-mt-6">
            <Panel title="Account" note="Deactivating stops sign-in and the agents, and can be undone. Deleting is for good.">
              <div className="px-4 py-3">{u.admin ? <p className="text-[13px] text-muted">An admin account: change it in Supabase.</p> : <AccountActions userId={u.id} email={u.email} deactivated={u.deactivated} usersHref={href("users", r, everyone)} />}</div>
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}

// checkouts that never completed, as Bachs sees them: opened and left, declined (and why), or still open
async function PaymentAttempts({ userId }: { userId: string }) {
  const { mode, attempts } = await paymentAttempts(userId).catch((e: Error) => ({ mode: "off" as const, attempts: [], error: e.message }));
  return (
    <Panel title={`Payment attempts (${attempts.length})`} note={mode === "off" ? "Payments aren't switched on." : `Checkouts that didn't complete, from Bachs (${mode === "live" ? "live" : "SANDBOX: test payments only, real cards can't pay"}).`} scroll="sm">
      <Table head={["Started", "What", "Bachs status", "Payment", "Amount", "Why"]} min="40rem">
        {attempts.length ? (
          attempts.map((a) => (
            <tr key={a.ref}>
              <td className="px-4 py-3 text-muted">{a.at ? stamp(a.at) : "?"}</td>
              <td className={td}>{a.kind}</td>
              <td className={td}>{a.status}</td>
              <td className={td}>{a.payment}</td>
              <td className={td}>{a.amount}</td>
              <td className="px-4 py-3 text-[12.5px] text-muted">{a.detail.join(" · ") || "no reason given"}</td>
            </tr>
          ))
        ) : (
          <Empty cols={6}>No unfinished checkouts.</Empty>
        )}
      </Table>
    </Panel>
  );
}
