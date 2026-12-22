import { admin } from "@/lib/supabase/admin";
import { runsSince } from "@/lib/runs";
import { categoryOf, CATEGORY_SHARE, type Category } from "@/lib/pricing";
import { SETUP_ACTIONS, setupFunnel } from "@/lib/setup-funnel";
import { every, loadAdmin, scope, type AdminUser } from "./data";
import { inRange, type Range } from "./range";
import { CreditEditor } from "./credit-editor";
import { creditPolicy } from "@/lib/credit";
import { DEFAULT_POLICY } from "@/lib/credit-policy";
import { APPLICATION_CEILING_USD, RESEARCH_MONTHLY_USD, dayStartUTC, tierOf, type Tier } from "@/lib/credit-rules";
import { $, ago, Bar, byDay, Daily, Empty, k, Kpis, Panel, pct, runsIn, ScopeNote, Stat, Table, td, type Tone, UserLink } from "./kit";

// Costs, Growth and Credits, in the staff console

// ---- costs ----

export async function CostsView({ range: r, everyone }: { range: Range; everyone: boolean }) {
  type Run = { user_id: string; agent: string; model: string; cost_usd: number | null; input_tokens: number | null; output_tokens: number | null; started_at: string };
  const [d, all] = await Promise.all([loadAdmin(), runsIn<Run>("user_id, agent, model, cost_usd, input_tokens, output_tokens, started_at", r)]);
  const { ids } = scope(d, everyone);
  // a call the api turned away (no credit, overloaded) never reached the model and cost nothing: count it apart
  const billedRun = (x: Run) => x.cost_usd != null || (x.input_tokens ?? 0) > 0;
  const runs = all.filter(billedRun);
  const refused = all.length - runs.length;
  const perDay = new Map<string, number>();
  for (const x of runs) perDay.set(x.started_at.slice(0, 10), (perDay.get(x.started_at.slice(0, 10)) ?? 0) + (Number(x.cost_usd) || 0));

  type Row = { cost: number; cat: Record<Category, number>; calls: number };
  const perUser = new Map<string, Row>();
  const perAgent = new Map<string, { cost: number; calls: number; inTok: number; outTok: number }>();
  for (const x of runs) {
    const c = Number(x.cost_usd) || 0;
    const u = perUser.get(x.user_id) ?? { cost: 0, cat: { research: 0, writing: 0, core: 0 }, calls: 0 };
    u.cost += c;
    u.cat[categoryOf(x.agent)] += c;
    u.calls++;
    perUser.set(x.user_id, u);
    const key = `${x.agent}|${x.model}`;
    const a = perAgent.get(key) ?? { cost: 0, calls: 0, inTok: 0, outTok: 0 };
    a.cost += c;
    a.calls++;
    a.inTok += x.input_tokens ?? 0;
    a.outTok += x.output_tokens ?? 0;
    perAgent.set(key, a);
  }
  const total = [...perUser.values()].reduce((s, u) => s + u.cost, 0);
  const real = [...perUser.entries()].filter(([id]) => !d.team.has(id)).reduce((s, [, u]) => s + u.cost, 0);
  const realUsers = d.users.filter((u) => !u.team).length;
  const agents = [...perAgent.entries()].sort((a, b) => b[1].cost - a[1].cost);
  const top = agents[0]?.[1].cost || 1;
  const days = r.allTime ? Math.max(1, perDay.size) : r.days;
  const shown = d.users.filter((u) => ids.has(u.id) || perUser.has(u.id)).filter((u) => everyone || !u.team || (perUser.get(u.id)?.cost ?? 0) > 0).filter((u) => perUser.has(u.id));

  return (
    <div className="space-y-4">
      <Kpis>
        <Stat label="AI cost" value={$(total)} sub={`${r.label}. Real users ${$(real)}, team and test ${$(total - real)}`} />
        <Stat label="Per day" value={$(total / days)} sub={r.allTime ? "over the days with spend" : `over ${days} day${days === 1 ? "" : "s"}`} />
        <Stat label="Per real user" value={$(real / Math.max(1, realUsers))} sub={`${realUsers} real account${realUsers === 1 ? "" : "s"}`} />
        <Stat label="Billed calls" value={k(runs.length)} sub={`${$(total / Math.max(1, runs.length))} each${refused ? `. ${k(refused)} turned away, not billed` : ""}`} />
        <Stat label="Most expensive agent" value={agents[0]?.[0].split("|")[0] ?? "none"} sub={agents[0] ? `${$(agents[0][1].cost)}, ${pct(agents[0][1].cost, total)} of spend` : undefined} />
      </Kpis>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Spend per day" note={`Billed calls, every account, ${r.label}.`}>
          <Daily values={perDay} label="AI spend" range={r} fmt={$} />
        </Panel>
        <Panel title="By agent and model" note="Every account." scroll="sm">
          <Table head={["Agent", "Model", "Calls", "Tokens in / out", "Cost", "Per call"]} min="40rem">
            {agents.length ? (
              agents.map(([key, a]) => {
                const [agent, model] = key.split("|");
                return (
                  <tr key={key}>
                    <td className="px-4 py-2.5 font-medium">{agent}</td>
                    <td className="px-4 py-2.5 font-mono text-[12px] text-muted">{model}</td>
                    <td className={td}>{k(a.calls)}</td>
                    <td className={td}>
                      {k(a.inTok)} / {k(a.outTok)}
                    </td>
                    <td className={td}>
                      {$(a.cost)}
                      <Bar share={a.cost / top} />
                    </td>
                    <td className={td}>{$(a.cost / Math.max(1, a.calls))}</td>
                  </tr>
                );
              })
            ) : (
              <Empty cols={6}>No billed calls in {r.label}.</Empty>
            )}
          </Table>
        </Panel>
      </div>
      <Panel title={`By user (${shown.length})`} note="Spend in the period. The budget is monthly (plan, paid submissions and any override)." scroll="lg">
        <Table head={["User", "Plan", "Spent", "Research", "Writing", "Core", "Calls"]} min="50rem">
          {shown.length ? (
            shown
              .map((u) => ({ u, row: perUser.get(u.id)! }))
              .sort((a, b) => b.row.cost - a.row.cost)
              .map(({ u, row }) => {
                const share = u.budget ? row.cost / u.budget : 0;
                return (
                  <tr key={u.id}>
                    <td className="max-w-[14rem] truncate px-4 py-2.5">
                      <UserLink u={u} r={r} everyone={everyone} />
                      {u.team && <span className="ml-2 text-[12px] text-muted">team</span>}
                    </td>
                    <td className="px-4 py-2.5 capitalize">{u.admin ? "staff" : u.plan}</td>
                    <td className={td}>
                      <span className={share > 0.9 ? "font-medium text-stop" : ""}>
                        {$(row.cost)} <span className="text-muted">of {$(u.budget)}/mo</span>
                      </span>
                      <Bar share={share} tone={share > 0.9 ? "stop" : undefined} />
                    </td>
                    {(["research", "writing", "core"] as const).map((c) => (
                      <td key={c} className={td}>
                        {$(row.cat[c])} <span className="text-muted">of {$(u.budget * CATEGORY_SHARE[c])}</span>
                      </td>
                    ))}
                    <td className={td}>{k(row.calls)}</td>
                  </tr>
                );
              })
          ) : (
            <Empty cols={7}>No spend in {r.label}.</Empty>
          )}
        </Table>
      </Panel>
    </div>
  );
}

// ---- growth ----

export async function GrowthView({ range: r, everyone }: { range: Range; everyone: boolean }) {
  const db = admin();
  const [d, alerts, { data: ambassadors }] = await Promise.all([
    loadAdmin(),
    db.from("alert_subscribers").select("id", { count: "exact", head: true }).not("confirmed_at", "is", null).is("unsubscribed_at", null),
    db.from("ambassador_applications").select("name, email, country, institution, audience, channels, created_at").gte("created_at", r.from).lte("created_at", r.to).order("created_at", { ascending: false }).limit(100),
  ]);
  const { users, hidden } = scope(d, everyone);
  const cohort = r.allTime ? users : users.filter((u) => inRange(u.joined, r));
  const paying = cohort.filter((u) => u.payments.length).length;
  // how each source converts, step by step, for the people who joined in the period
  const bySource = new Map<string, AdminUser[]>();
  for (const u of cohort) bySource.set(u.source, [...(bySource.get(u.source) ?? []), u]);
  const steps = ["profile", "shortlist", "signed", "submitted"] as const;
  const rows = [...bySource.entries()].sort((a, b) => b[1].length - a[1].length);
  // setup, screen by screen (review P5/G7): screens are recorded from the first one seen after this shipped, so only
  // accounts that joined since then are counted
  const { data: firstSeen } = await db.from("events").select("created_at").in("action", SETUP_ACTIONS).order("created_at", { ascending: true }).limit(1);
  const tracked = firstSeen?.[0]?.created_at as string | undefined;
  // an account opens setup straight after signing up: an hour's margin keeps the first recorded account in
  const trackedFrom = tracked ? new Date(Date.parse(tracked) - 3600_000).toISOString() : null;
  const setupCohort = trackedFrom ? cohort.filter((u) => Date.parse(u.joined) >= Date.parse(trackedFrom)) : [];
  const setupEvents = setupCohort.length
    ? await every<{ user_id: string; action: string }>((a, b) => db.from("events").select("user_id, action").in("action", SETUP_ACTIONS).gte("created_at", setupCohort.reduce((m, u) => (u.joined < m ? u.joined : m), setupCohort[0].joined)).order("id").range(a, b)).catch(() => [])
    : [];
  const setup = setupFunnel(setupCohort.map((u) => u.id), setupEvents);
  const waScreen = setup.rows.find((x) => x.key === "whatsapp");
  return (
    <div className="space-y-4">
      <ScopeNote hidden={hidden} everyone={everyone} r={r} view="growth" />
      <Kpis>
        <Stat label="Sign-ups" value={`${cohort.length}`} sub={`${users.length} accounts in all`} />
        <Stat label="By invite" value={`${cohort.filter((u) => u.invited).length}`} />
        <Stat label="Have an application" value={`${cohort.filter((u) => u.appCount).length}`} sub={`${pct(cohort.filter((u) => u.appCount).length, cohort.length)} of sign-ups`} />
        <Stat label="Submitted" value={`${cohort.filter((u) => u.submitted).length}`} sub={`${pct(cohort.filter((u) => u.submitted).length, cohort.length)} of sign-ups`} />
        <Stat label="Paying" value={`${paying}`} />
        <Stat label="Deadline alerts" value={alerts.error ? "n/a" : `${alerts.count ?? 0}`} sub="confirmed subscribers, now" />
      </Kpis>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-4">
          <Panel title="Sign-ups" note={r.label}>
            <Daily values={byDay(users.map((u) => u.joined))} label="Sign-ups" range={r} />
          </Panel>
          <Panel title="How each source converts" note={`Accounts that joined in ${r.label}, by first-touch source, and how many reached each step.`} scroll="md">
            <Table head={["Source", "Sign-ups", "Profile", "Shortlist", "Signed", "Submitted", "Paying"]} min="42rem">
              {rows.length ? (
                rows.map(([src, us]) => (
                  <tr key={src}>
                    <td className="px-4 py-2.5">{src}</td>
                    <td className={td}>{us.length}</td>
                    {steps.map((s) => {
                      const n = us.filter((u) => u.journey.at[s]).length;
                      return (
                        <td key={s} className={td}>
                          {n} <span className="text-muted">({pct(n, us.length)})</span>
                        </td>
                      );
                    })}
                    <td className={td}>{us.filter((u) => u.payments.length).length}</td>
                  </tr>
                ))
              ) : (
                <Empty cols={7}>No sign-ups in {r.label}.</Empty>
              )}
            </Table>
          </Panel>
          <Panel
            title="Setup, screen by screen"
            note={
              tracked
                ? `Accounts that joined in ${r.label}, counted from ${new Date(tracked).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })} when setup screens began to be recorded: how many saw each screen, and the last one before they stopped.`
                : "Setup screens are recorded from the next sign-up on."
            }
            scroll="md"
          >
            <Table head={["Screen", "Saw it", "Stopped here"]} min="20rem">
              {setup.accounts ? (
                <>
                  <tr>
                    <td className="px-4 py-2.5">Signed up</td>
                    <td className={td}>{setup.accounts}</td>
                    <td className={td}>
                      {setup.accounts - setup.opened} <span className="text-muted">never opened setup</span>
                    </td>
                  </tr>
                  {setup.rows.map((x) => (
                    <tr key={x.key} className={x.key === "whatsapp" || x.key === "linked" ? "bg-signal/5" : undefined}>
                      <td className="px-4 py-2.5">{x.label}</td>
                      <td className={td}>
                        {x.saw} <span className="text-muted">({pct(x.saw, setup.accounts)})</span>
                      </td>
                      <td className={td}>{x.key === "done" ? "" : <>{x.stoppedHere} <span className="text-muted">({pct(x.stoppedHere, setup.accounts)})</span></>}</td>
                    </tr>
                  ))}
                </>
              ) : (
                <Empty cols={3}>{tracked ? `No sign-ups in ${r.label} since setup screens began to be recorded.` : "Nothing recorded yet."}</Empty>
              )}
            </Table>
            {setup.accounts > 0 && (
              <p className="border-t border-line/70 px-4 py-3 text-[12.5px] text-muted">
                WhatsApp is required in setup (except where it&apos;s blocked). {waScreen?.stoppedHere ?? 0} of the {waScreen?.saw ?? 0} who reached its screen went no further.
                {setup.skipped ? ` ${setup.skipped} pressed Skip setup.` : ""}
              </p>
            )}
          </Panel>
        </div>
        <FeeDraw users={d.users} />
        <Panel title={`Ambassador applications (${(ambassadors ?? []).length})`} note={`Received in ${r.label}, newest first.`} scroll="xl">
          <ul className="divide-y divide-line text-[13.5px]">
            {(ambassadors ?? []).length ? (
              (ambassadors ?? []).map((a) => (
                <li key={a.email + a.created_at} className="px-4 py-2.5">
                  <p className="font-medium">
                    {a.name} <span className="font-normal text-muted">{a.email}</span>
                    <span className="ml-2 text-[12px] text-muted">{ago(a.created_at)}</span>
                  </p>
                  <p className="text-muted">{[a.country, a.institution].filter(Boolean).join(", ")}</p>
                  {a.audience && <p className="mt-0.5">{a.audience}</p>}
                  {a.channels && <p className="mt-0.5 break-all text-muted">{a.channels}</p>}
                </li>
              ))
            ) : (
              <li className="px-4 py-3 text-muted">None in this period.</li>
            )}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

// ---- credit: who gets AI first, and the asks to pay ----

const TIER_LABEL: Record<Tier, string> = { paid: "Agents working (paid or holding a credit)", staff: "Staff and team", locked: "Free (no credit yet)" };

export function tierOfUser(u: AdminUser): Tier {
  return tierOf({ staff: u.admin || u.team, paid: u.payments.length > 0 || u.plan === "pro", credits: u.credits + u.held, signedWithFree: (u.apps.packet_approved ?? 0) > 0 && u.bonus > 0 });
}

export async function CreditView({ range: r, everyone }: { range: Range; everyone: boolean }) {
  const db = admin();
  const [d, policy, today, spendIn, waiting, nudgeEvents, grantsIn, usesIn, expiringSoon] = await Promise.all([
    loadAdmin(),
    creditPolicy(true),
    runsSince<{ user_id: string; cost_usd: number | null }>("user_id, cost_usd", dayStartUTC()),
    runsIn<{ user_id: string; cost_usd: number | null; started_at: string }>("user_id, cost_usd, started_at", r),
    every<{ user_id: string; last_error: string | null }>((a, b) => db.from("jobs").select("user_id, last_error").eq("status", "queued").like("last_error", "budget:%").range(a, b)),
    every<{ user_id: string; action: string; context: { angle?: string } | null; created_at: string }>((a, b) =>
      db.from("events").select("user_id, action, context, created_at").in("action", ["nudge.clicked", "nudge.emailed"]).gte("created_at", r.from).lte("created_at", r.to).range(a, b),
    ),
    // the credit wallet in the period: credits in by where they came from, credits used by what for
    every<{ user_id: string; source: string; amount: number }>((a, b) => db.from("credit_grants").select("user_id, source, amount").gte("created_at", r.from).lte("created_at", r.to).range(a, b)).catch(() => []),
    every<{ user_id: string; kind: string; amount: number; status: string }>((a, b) => db.from("credit_uses").select("user_id, kind, amount, status").neq("status", "released").gte("created_at", r.from).lte("created_at", r.to).range(a, b)).catch(() => []),
    every<{ user_id: string; remaining: number }>((a, b) => db.from("credit_grants").select("user_id, remaining").gt("remaining", 0).gt("expires_at", new Date().toISOString()).lte("expires_at", new Date(Date.now() + 7 * 86_400_000).toISOString()).range(a, b)).catch(() => []),
  ]);
  const { users } = scope(d, true);
  const tierBy = new Map(users.map((u) => [u.id, tierOfUser(u)]));
  const counted = (id: string) => everyone || !d.team.has(id);
  const creditsIn = new Map<string, number>();
  for (const g of grantsIn) if (counted(g.user_id)) creditsIn.set(g.source, (creditsIn.get(g.source) ?? 0) + Number(g.amount || 0));
  const creditsUsed = new Map<string, number>();
  for (const x of usesIn) if (counted(x.user_id)) creditsUsed.set(x.kind, (creditsUsed.get(x.kind) ?? 0) + Number(x.amount || 0));
  const sold = (creditsIn.get("pack") ?? 0) + (creditsIn.get("pro") ?? 0);
  const given = [...creditsIn.entries()].filter(([k]) => k !== "pack" && k !== "pro").reduce((a, [, n]) => a + n, 0);
  const usedTotal = [...creditsUsed.values()].reduce((a, n) => a + n, 0);
  const heldNow = users.filter((u) => counted(u.id)).reduce((a, u) => a + u.held, 0);
  const toUseNow = users.filter((u) => counted(u.id)).reduce((a, u) => a + u.credits, 0);
  const expiring = expiringSoon.filter((g) => counted(g.user_id)).reduce((a, g) => a + Number(g.remaining || 0), 0);
  const spentToday = today.reduce((a, x) => a + (Number(x.cost_usd) || 0), 0);
  const limit = policy.dailyLimitUsd;
  const state = !limit ? "No daily alert" : spentToday >= limit ? "Alert sent" : "Under the alert";
  const tone: Tone = !limit ? undefined : spentToday >= limit ? "signal" : "go";

  const shown = (id: string) => everyone || !d.team.has(id);
  const tiers: Tier[] = ["paid", "locked", "staff"];
  const rows = tiers.map((t) => {
    const ids = users.filter((u) => tierBy.get(u.id) === t && shown(u.id)).map((u) => u.id);
    const set = new Set(ids);
    const sum = (xs: { user_id: string; cost_usd: number | null }[]) => xs.filter((x) => set.has(x.user_id)).reduce((a, x) => a + (Number(x.cost_usd) || 0), 0);
    return { t, n: ids.length, range: sum(spendIn), today: sum(today) };
  });
  const totalRange = rows.reduce((a, x) => a + x.range, 0);

  const lockedWait = waiting.filter((j) => j.last_error?.startsWith("budget: the agents")).length;
  const ceilingWait = waiting.filter((j) => j.last_error?.startsWith("budget: this application is waiting")).length;
  const researchWait = waiting.filter((j) => j.last_error?.startsWith("budget: this month's programme research")).length;
  const freeAccounts = rows.find((x) => x.t === "locked")?.n ?? 0;

  const byAngle = new Map<string, { emailed: number; clicked: number }>();
  for (const e of nudgeEvents) {
    if (!shown(e.user_id)) continue;
    const a = e.context?.angle ?? "?";
    const v = byAngle.get(a) ?? { emailed: 0, clicked: 0 };
    if (e.action === "nudge.emailed") v.emailed++;
    else v.clicked++;
    byAngle.set(a, v);
  }
  const clickers = new Set(nudgeEvents.filter((e) => e.action === "nudge.clicked").map((e) => e.user_id));
  const paidAfter = users.filter((u) => clickers.has(u.id) && u.payments.some((p) => inRange(p.at, r))).length;

  return (
    <div className="space-y-4">
      <Kpis>
        <Stat label="AI spend today (UTC)" value={$(spentToday)} sub={limit ? `alert at ${$(limit)} · ${state}` : state} tone={tone} />
        <Stat label="Work waiting for a credit" value={String(lockedWait)} sub="free accounts" />
        <Stat label="Applications paused at the ceiling" value={String(ceilingWait)} sub={`over ${$(APPLICATION_CEILING_USD)} each, for you to check`} tone={ceilingWait ? "signal" : undefined} />
        <Stat label="Research stopped for the month" value={String(researchWait)} sub={`accounts past ${$(RESEARCH_MONTHLY_USD)}`} />
        <Stat label="Free accounts" value={String(freeAccounts)} sub="who the asks to pay go to" />
        <Stat label="Paid after an ask" value={String(paidAfter)} sub={`tapped one, then paid · ${r.label}`} tone={paidAfter ? "go" : undefined} />
      </Kpis>

      <Kpis>
        <Stat label={`Credits sold, ${r.label}`} value={String(sold)} sub={`packs ${creditsIn.get("pack") ?? 0}, Pro ${creditsIn.get("pro") ?? 0}`} />
        <Stat label={`Credits given, ${r.label}`} value={String(given)} sub={`invites ${creditsIn.get("invite") ?? 0}, groups ${creditsIn.get("group") ?? 0}, by the team ${creditsIn.get("grant") ?? 0}`} />
        <Stat label={`Credits used, ${r.label}`} value={String(usedTotal)} sub={`applications ${creditsUsed.get("application") ?? 0}, checks ${creditsUsed.get("check") ?? 0}, requests ${creditsUsed.get("request") ?? 0}`} />
        <Stat label="Credits to use now" value={String(toUseNow)} sub={`${heldNow} more set aside for applications in progress`} />
        <Stat label="Expiring in 7 days" value={String(expiring)} sub="unused credits from packs and Pro" tone={expiring ? "signal" : undefined} />
      </Kpis>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Accounts and AI spend by tier" note={`${r.label}; today is UTC. ${everyone ? "Every account." : "Team accounts left out except under Staff."}`}>
          <Table head={["Tier", "Accounts", "Spend in period", "Share", "Today"]} min="30rem">
            {rows.map((x) => (
              <tr key={x.t}>
                <td className="px-4 py-3">{TIER_LABEL[x.t]}</td>
                <td className={td}>{x.n}</td>
                <td className={td}>{$(x.range)}</td>
                <td className={td}>
                  {pct(x.range, totalRange)}
                  <Bar share={totalRange ? x.range / totalRange : 0} />
                </td>
                <td className={td}>{$(x.today)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
        <Panel title="Asks to pay" note={`Emails sent and taps on the dashboard card, by angle · ${r.label}`}>
          <Table head={["Angle", "Emails", "Taps"]} min="20rem">
            {byAngle.size ? (
              [...byAngle.entries()]
                .sort((a, b) => b[1].clicked - a[1].clicked || b[1].emailed - a[1].emailed)
                .map(([a, v]) => (
                  <tr key={a}>
                    <td className="px-4 py-3">{a}</td>
                    <td className={td}>{v.emailed}</td>
                    <td className={td}>{v.clicked}</td>
                  </tr>
                ))
            ) : (
              <Empty cols={3}>No asks sent or tapped in this period yet.</Empty>
            )}
          </Table>
        </Panel>
      </div>

      <CreditEditor initial={policy} defaults={DEFAULT_POLICY} />
    </div>
  );
}

// the monthly fee draw (marketing plan): two application fees a month go to winners from this list. counted: friends
// who joined through the person's link and finished setup this calendar month (UTC).
function FeeDraw({ users }: { users: AdminUser[] }) {
  const now = new Date();
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const byId = new Map(users.map((u) => [u.id, u]));
  const count = new Map<string, number>();
  for (const u of users) if (u.referredBy && u.setupRewardedAt && u.setupRewardedAt >= month) count.set(u.referredBy, (count.get(u.referredBy) ?? 0) + 1);
  const top = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20);
  const label = now.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <Panel title={`Fee draw: top inviters, ${label}`} note="Friends who joined through each link and finished setup this month. Two application fees a month go to winners from this list." scroll="xl">
      <ul className="divide-y divide-line text-[13.5px]">
        {top.length ? (
          top.map(([id, n], i) => {
            const u = byId.get(id);
            return (
              <li key={id} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                <span>
                  <span className="mr-2 tabular-nums text-muted">{i + 1}.</span>
                  {u?.name ?? u?.email ?? id} {u?.name && <span className="text-muted">{u.email}</span>}
                </span>
                <span className="tabular-nums font-medium">{n}</span>
              </li>
            );
          })
        ) : (
          <li className="px-4 py-3 text-muted">No friends have finished setup through an invite this month yet.</li>
        )}
      </ul>
    </Panel>
  );
}
