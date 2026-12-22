import "server-only";
import { every } from "@/lib/paging";
import Link from "next/link";
import type { ReactNode } from "react";
import { admin } from "@/lib/supabase/admin";
import { teamIds } from "@/lib/team";
import { groupStops, stopItems, STUCK_RUNNING_MS, type StopApp, type StopCord, type StopGroup, type StopItem, type StopJob, type StopPlatform } from "@/lib/stops";
import { Card, Panel, Pill, Table } from "./views";
import { href, type Range } from "./range";
import { AllowMore, RaiseLimit, RestartButton } from "./stopped-actions";

// the Stopped tab (founder, 2 dec 2026): everything the agents stopped on, by reason, with the restart that fits each.
// the same list, for one account, sits on its user page; the platform's own stops show as a banner on every admin page

const JOB_COLS = "id, user_id, agent, task, status, last_error, run_at, locked_at, attempts, max_attempts, created_at, application_id:payload->>applicationId";
const APP_COLS = "id, user_id, status, runner_status, runner_note, runner_state, runner_updated_at, programs(name, schools(name))";
const td = "px-4 py-2 align-top";

type AppRow = { id: string; user_id: string; status: string; runner_status: string | null; runner_note: string | null; runner_state: Record<string, unknown> | null; runner_updated_at: string | null; programs: { name: string | null; schools: { name: string | null } | null } | null };
type Person = { id: string; name: string; team: boolean; monthly: number | null };

const appLabel = (a: Pick<AppRow, "programs">) => [a.programs?.schools?.name, a.programs?.name].filter(Boolean).join(": ") || "An application";
function toStopApp(a: AppRow): StopApp {
  const st = (a.runner_state ?? {}) as { reason?: string | null; paused?: boolean; wait?: { until?: string | null; why?: string } | null; resting?: string | null };
  return {
    id: a.id,
    user_id: a.user_id,
    status: a.status,
    runner_status: a.runner_status,
    runner_note: a.runner_note,
    reason: st.reason ?? null,
    paused: !!st.paused,
    wait_until: st.wait?.until ?? null,
    wait_why: st.wait?.why ?? null,
    resting: st.resting ?? null,
    updated_at: a.runner_updated_at,
    label: appLabel(a),
  };
}

export async function platformState(): Promise<StopPlatform> {
  const db = admin();
  const now = new Date().toISOString();
  const [{ data: pause }, { data: lock }, { count }, { data: oldest }] = await Promise.all([
    db.from("billing_settings").select("value").eq("key", "ai_paused_until").maybeSingle(),
    db.from("jobs").select("locked_at").not("locked_at", "is", null).order("locked_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("jobs").select("id", { count: "exact", head: true }).eq("status", "queued").lte("run_at", now),
    db.from("jobs").select("run_at").eq("status", "queued").lte("run_at", now).order("run_at").limit(1).maybeSingle(),
  ]);
  return { aiPausedUntil: pause?.value ? Date.parse(pause.value) || 0 : 0, lastPickedUp: (lock?.locked_at as string | undefined) ?? null, dueJobs: count ?? 0, oldestDue: (oldest?.run_at as string | undefined) ?? null };
}

async function loadStops(userId?: string) {
  const db = admin();
  const now = new Date();
  const monthAgo = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const stuckCutoff = new Date(now.getTime() - STUCK_RUNNING_MS).toISOString();
  // one account's rows only, on its user page
  const mine = <Q,>(q: Q): Q => (userId ? (q as unknown as { eq: (c: string, v: string) => Q }).eq("user_id", userId) : q);
  // every row, not the first 1,000 (lib/paging)
  const all = async <T,>(page: Parameters<typeof every<T>>[0]) => ({ data: await every<T>(page) });
  const [platform, parked, failed, running, apps, pausedApps, cords] = await Promise.all([
    userId ? Promise.resolve(null) : platformState(),
    all<unknown>((a, b) => mine(db.from("jobs").select(JOB_COLS).eq("status", "queued").gt("run_at", now.toISOString()).not("last_error", "is", null)).order("id").range(a, b)),
    mine(db.from("jobs").select(JOB_COLS).eq("status", "failed").gte("finished_at", monthAgo)).limit(500),
    mine(db.from("jobs").select(JOB_COLS).eq("status", "running").lt("locked_at", stuckCutoff)).limit(500),
    all<unknown>((a, b) => mine(db.from("applications").select(APP_COLS).in("runner_status", ["needs_you", "failed", "ready"])).order("id").range(a, b)),
    all<unknown>((a, b) => mine(db.from("applications").select(APP_COLS).eq("runner_state->>paused", "true")).order("id").range(a, b)),
    mine(db.from("ripcords").select("user_id, scope_kind, scope_value, created_at").eq("active", true)).limit(500),
  ]);
  const appRows = new Map<string, AppRow>();
  for (const a of [...((apps.data ?? []) as unknown as AppRow[]), ...((pausedApps.data ?? []) as unknown as AppRow[])]) appRows.set(a.id, a);
  const jobs = [...(parked.data ?? []), ...(failed.data ?? []), ...(running.data ?? [])] as unknown as StopJob[];
  const items = stopItems({ jobs, apps: [...appRows.values()].map(toStopApp), cords: (cords.data ?? []) as StopCord[], platform }, now.getTime());

  // names for the applications the parked jobs belong to, and the people
  const labels = new Map([...appRows.values()].map((a) => [a.id, appLabel(a)]));
  const missing = [...new Set(items.map((i) => i.applicationId).filter((x): x is string => !!x && !labels.has(x)))];
  for (let i = 0; i < missing.length; i += 200) {
    const { data } = await db.from("applications").select("id, programs(name, schools(name))").in("id", missing.slice(i, i + 200));
    for (const a of (data ?? []) as unknown as AppRow[]) labels.set(a.id, appLabel(a));
  }
  const ids = [...new Set(items.map((i) => i.userId).filter((x): x is string => !!x))];
  const people = new Map<string, Person>();
  const team = await teamIds();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from("profiles").select("id, email, full_name, monthly_budget_usd").in("id", ids.slice(i, i + 200));
    for (const p of data ?? []) people.set(p.id as string, { id: p.id as string, name: (p.full_name as string | null)?.trim() || (p.email as string) || "Someone", team: team.has(p.id as string), monthly: p.monthly_budget_usd != null ? Number(p.monthly_budget_usd) : null });
  }
  return { groups: groupStops(items), labels, people, platform };
}

const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC" : null);
function ago(iso: string | null | undefined) {
  if (!iso) return "·";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 60) return `${Math.max(1, m)} min ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
}

type Ctx = { range: Range; everyone: boolean; labels: Map<string, string>; people: Map<string, Person> };

// the rows a group shows: per account for account-wide stops, per application for an application's, else per item
function rowsOf(g: StopGroup): { key: string; items: StopItem[] }[] {
  const by = (f: (i: StopItem) => string) => {
    const m = new Map<string, StopItem[]>();
    for (const i of g.items) m.set(f(i), [...(m.get(f(i)) ?? []), i]);
    return [...m].map(([key, items]) => ({ key, items }));
  };
  if (g.scope === "account") return by((i) => i.userId ?? "platform");
  if (g.scope === "application") return by((i) => i.applicationId ?? i.jobId ?? i.label);
  return g.items.map((i, n) => ({ key: i.jobId ?? i.applicationId ?? `${i.kind}-${n}`, items: [i] }));
}

function Who({ userId, ctx }: { userId: string | null; ctx: Ctx }) {
  if (!userId) return <span className="text-muted">Everyone</span>;
  const p = ctx.people.get(userId);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Link href={href("user", ctx.range, ctx.everyone, { id: userId })} className="underline decoration-current/30 underline-offset-4 hover:text-foreground">
        {p?.name ?? "An account"}
      </Link>
      {p?.team && <Pill>Team</Pill>}
    </span>
  );
}

const jobIds = (items: StopItem[]) => items.map((i) => i.jobId).filter((x): x is string => !!x);
const appIds = (items: StopItem[]) => [...new Set(items.map((i) => i.applicationId).filter((x): x is string => !!x))];

// the button for one row
function RowAction({ g, items, ctx }: { g: StopGroup; items: StopItem[]; ctx: Ctx }) {
  const first = items[0];
  const user = first.userId;
  const message = user ? (
    <Link href={href("user", ctx.range, ctx.everyone, { id: user })} className="text-[13px] underline decoration-current/30 underline-offset-4 hover:text-foreground">
      Message them
    </Link>
  ) : null;
  switch (g.kind) {
    case "ours":
    case "resting": {
      const ids = appIds(items);
      return ids.length ? <RestartButton label={g.kind === "resting" ? "Continue now" : "Try again"} noun="application" body={{ action: "try_again", ids }} confirm={false} /> : null;
    }
    case "timer":
      return appIds(items).length ? <RestartButton label="Try now" noun="application" body={{ action: "try_now", ids: appIds(items) }} confirm={false} /> : null;
    case "applicant":
      return (
        <span className="inline-flex flex-wrap items-center gap-3">
          {(first.reason === "captcha" || first.reason === "blocked") && appIds(items).length ? <RestartButton label="Try again anyway" noun="application" body={{ action: "try_again", ids: appIds(items) }} confirm={false} /> : null}
          {message}
        </span>
      );
    case "app_ceiling":
      return first.applicationId ? <AllowMore applicationId={first.applicationId} /> : null;
    case "no_credits":
      return user ? (
        <Link href={href("user", ctx.range, ctx.everyone, { id: user })} className="text-[13px] underline decoration-current/30 underline-offset-4 hover:text-foreground">
          Give credits
        </Link>
      ) : null;
    case "monthly_limit":
      return user ? <RaiseLimit userId={user} current={ctx.people.get(user)?.monthly ?? null} /> : null;
    case "paused_by_applicant":
      return message;
    case "failed":
      return jobIds(items).length ? <RestartButton label="Retry" body={{ action: "retry", ids: jobIds(items) }} confirm={false} /> : null;
    case "retrying":
    case "hold":
    case "daily_limit":
      return jobIds(items).length ? <RestartButton label="Run now" body={{ action: "run_now", ids: jobIds(items) }} confirm={false} /> : null;
    case "stuck_running":
      return jobIds(items).length ? <RestartButton label="Release" body={{ action: "release_stuck", ids: jobIds(items) }} confirm={false} /> : null;
    default:
      return null;
  }
}

// the button for the whole group (bulk), where one fits
function GroupAction({ g }: { g: StopGroup }) {
  const jobs = jobIds(g.items);
  const apps = appIds(g.items);
  switch (g.kind) {
    case "ai_paused":
      return <RestartButton label="Check and resume" body={{ action: "ai_resume" }} />;
    case "queue_stalled":
      return <RestartButton label="Run the queue now" body={{ action: "run_queue" }} />;
    case "stuck_running":
      return <RestartButton label="Release all" body={{ action: "release_stuck", ids: jobs }} />;
    case "ours":
      return apps.length > 1 ? <RestartButton label="Try all again" noun="application" body={{ action: "try_again", ids: apps }} /> : null;
    case "resting":
      return apps.length > 1 ? <RestartButton label="Continue all now" noun="application" body={{ action: "try_again", ids: apps }} /> : null;
    case "timer":
      return apps.length > 1 ? <RestartButton label="Try all now" noun="application" body={{ action: "try_now", ids: apps }} /> : null;
    case "failed":
      return jobs.length > 1 ? <RestartButton label="Retry all" body={{ action: "retry", ids: jobs }} /> : null;
    case "retrying":
    case "hold":
    case "daily_limit":
      return jobs.length > 1 ? <RestartButton label="Run all now" body={{ action: "run_now", ids: jobs }} /> : null;
    default:
      return null;
  }
}

const MAX_ROWS = 100;
function GroupPanel({ g, ctx, showWho = true }: { g: StopGroup; ctx: Ctx; showWho?: boolean }) {
  const rows = rowsOf(g);
  const counts = [g.accounts && g.scope !== "platform" ? `${g.accounts} ${g.accounts === 1 ? "account" : "accounts"}` : "", g.applications ? `${g.applications} ${g.applications === 1 ? "application" : "applications"}` : "", g.jobs ? `${g.jobs} ${g.jobs === 1 ? "job" : "jobs"}` : ""].filter(Boolean).join(", ");
  return (
    <Panel
      title={
        <span className="inline-flex flex-wrap items-center gap-2">
          {g.title}
          {counts && <span className="text-[13px] font-normal text-muted">{counts}</span>}
        </span>
      }
      note={g.what}
      action={<GroupAction g={g} />}
      scroll="md"
    >
      <Table head={[...(showWho ? ["Who"] : []), "What", "Why", "Stopped", "Carries on by itself", ""]} min="44rem">
        {rows.slice(0, MAX_ROWS).map(({ key, items }) => {
          const first = items[0];
          const what = [...new Set(items.map((i) => (i.applicationId && ctx.labels.get(i.applicationId)) || i.label))];
          const since = items.map((i) => i.since).filter((x): x is string => !!x).sort()[0];
          const until = items.map((i) => i.until).filter((x): x is string => !!x).sort()[0];
          return (
            <tr key={key}>
              {showWho && (
                <td className={td}>
                  <Who userId={first.userId} ctx={ctx} />
                </td>
              )}
              <td className={td}>
                {what.slice(0, 3).join("; ")}
                {what.length > 3 ? ` and ${what.length - 3} more` : ""}
                {items.length > 1 && g.scope !== "job" ? <span className="text-muted"> ({items.filter((i) => i.jobId).length || items.length} parked)</span> : null}
              </td>
              <td className={`${td} max-w-[22rem] text-muted`}>
                <span className="line-clamp-2">{first.detail || "·"}</span>
              </td>
              <td className={`${td} whitespace-nowrap text-muted`}>{ago(since)}</td>
              <td className={`${td} whitespace-nowrap text-muted`}>{when(until) ?? "Only when acted on"}</td>
              <td className={`${td} text-right`}>
                <RowAction g={g} items={items} ctx={ctx} />
              </td>
            </tr>
          );
        })}
      </Table>
      {rows.length > MAX_ROWS && <p className="border-t border-line px-4 py-2 text-[12.5px] text-muted">And {rows.length - MAX_ROWS} more. The buttons above act on all of them.</p>}
    </Panel>
  );
}

export async function StoppedView({ range, everyone }: { range: Range; everyone: boolean }) {
  const { groups, labels, people } = await loadStops();
  const ctx: Ctx = { range, everyone, labels, people };
  const fixable = groups.filter((g) => !["applicant", "paused_by_applicant", "agent_allowance", "timer", "hold"].includes(g.kind));
  const waiting = groups.filter((g) => !fixable.includes(g));
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="font-serif text-[26px] leading-tight">Stopped work</h2>
        <p className="max-w-[46rem] text-[13.5px] text-muted">
          Everything the agents have stopped on, by reason. Each button restarts only what&apos;s stopped that way, and bulk restarts ask first and go out about 20 a minute. An applicant&apos;s own pause, fees and bot checks stay theirs; an account without credits restarts when you give credits.
        </p>
      </div>
      {!groups.length && (
        <Card className="px-4 py-6 text-[14px]">
          Nothing is stopped. Every agent is working or waiting for its next turn.
        </Card>
      )}
      {fixable.map((g) => (
        <GroupPanel key={g.kind} g={g} ctx={ctx} />
      ))}
      {waiting.length > 0 && (
        <>
          <h3 className="pt-2 text-[15px] font-semibold">Waiting on the applicant, or carrying on by itself</h3>
          {waiting.map((g) => (
            <GroupPanel key={g.kind} g={g} ctx={ctx} />
          ))}
        </>
      )}
    </div>
  );
}

// the same list on one user's page
export async function StoppedPanel({ userId, range, everyone }: { userId: string; range: Range; everyone: boolean }) {
  const { groups, labels, people } = await loadStops(userId);
  if (!groups.length) return null;
  const ctx: Ctx = { range, everyone, labels, people };
  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <GroupPanel key={g.kind} g={g} ctx={ctx} showWho={false} />
      ))}
    </div>
  );
}

// the platform's own stops, on every admin page: the AI pause, a queue nothing picks up, jobs stuck as running
export async function PlatformBanner({ range, everyone }: { range: Range; everyone: boolean }) {
  const db = admin();
  const [p, { data: running }] = await Promise.all([platformState(), db.from("jobs").select("id, attempts, max_attempts").eq("status", "running").lt("locked_at", new Date(Date.now() - STUCK_RUNNING_MS).toISOString()).limit(200)]);
  const stuck = (running ?? []).filter((j) => (j.attempts as number) >= (j.max_attempts as number)).length;
  const items = stopItems({ jobs: [], apps: [], cords: [], platform: p });
  const lines: { text: string; action: ReactNode }[] = [];
  for (const i of items) {
    if (i.kind === "ai_paused") lines.push({ text: `AI is paused until ${when(i.until)}: Anthropic refused calls (out of credit, or the key).`, action: <RestartButton label="Check and resume" body={{ action: "ai_resume" }} /> });
    if (i.kind === "queue_stalled") lines.push({ text: `The queue isn't moving: ${i.detail}, nothing picked up for 15 minutes.`, action: <RestartButton label="Run the queue now" body={{ action: "run_queue" }} /> });
  }
  if (stuck) lines.push({ text: `${stuck} ${stuck === 1 ? "job is" : "jobs are"} stuck as running, out of retries.`, action: <RestartButton label="Release" body={{ action: "release_stuck" }} /> });
  if (!lines.length) return null;
  return (
    <Card className="border-stop/40 px-4 py-3">
      <ul className="space-y-2">
        {lines.map((l) => (
          <li key={l.text} className="flex flex-wrap items-center justify-between gap-3 text-[14px]">
            <span className="text-stop">{l.text}</span>
            {l.action}
          </li>
        ))}
      </ul>
      <Link href={href("stopped", range, everyone)} className="mt-2 inline-block text-[13px] text-muted underline decoration-current/30 underline-offset-4 hover:text-foreground">
        See everything that&apos;s stopped
      </Link>
    </Card>
  );
}
