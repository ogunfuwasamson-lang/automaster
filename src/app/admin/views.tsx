import { admin } from "@/lib/supabase/admin";
import { LessonsAdmin } from "@/components/learning/lessons-admin";
import { RunEval } from "@/components/learning/evals-admin";
import { QUESTIONS } from "@/evals/questions";
import { PASS, scoreRules } from "@/evals/score";
import { sampleSheet } from "@/evals/sample";
import { MILESTONES, duration, summarize } from "@/lib/first-submission";
import { SUBMITTED, loadAdmin, scope } from "./data";
import { inRange, type Range } from "./range";
import { ago, Bar, date, Empty, Kpis, lessonData, Panel, pct, Pill, reasonLabel, RUNNER_LABEL, runnerTone, ScopeNote, stamp, Stat, STATUS_LABEL, Table, td, UserLink, type Who, whoText } from "./kit";

// the operator console's views. each loads its own data, so switching views stays quick. every number follows the
// period in the range bar (and says so), and leaves out team and test accounts unless the operator asks for everyone.
// long lists scroll inside their own panel, so a view fits on a screen or two instead of one long page.
// users are in users-view.tsx, costs, growth and credits in money-view.tsx, the shared pieces in kit.tsx.

// ---- submissions ----

export async function SubmissionsView({ range: r, everyone }: { range: Range; everyone: boolean }) {
  const d = await loadAdmin();
  const { users, apps, hidden } = scope(d, everyone);
  // the funnel follows the people who signed up in the period; the list, the applications submitted in it
  const cohort = (r.allTime ? users : users.filter((u) => inRange(u.joined, r))).map((u) => u.journey).sort((a, b) => b.signedUp.localeCompare(a.signedUp));
  const funnel = summarize(cohort);
  const done = apps.filter((a) => SUBMITTED.has(a.status) && (r.allTime || inRange(a.submittedAt, r))).sort((a, b) => (b.submittedAt ?? b.updated ?? "").localeCompare(a.submittedAt ?? a.updated ?? ""));
  const userMap = new Map(d.users.map((u) => [u.id, u]));
  return (
    <div className="space-y-4">
      <ScopeNote hidden={hidden} everyone={everyone} r={r} view="submissions" />
      <Kpis>
        <Stat label="Submitted in period" value={`${done.length}`} sub={`for ${new Set(done.map((a) => a.userId)).size} user${new Set(done.map((a) => a.userId)).size === 1 ? "" : "s"}`} tone={done.length ? "go" : undefined} />
        <Stat label="Sign-ups who submitted" value={`${funnel.submitted} of ${funnel.users}`} sub={r.allTime ? "all accounts" : `who joined in ${r.label}`} />
        <Stat label="Median time to submit" value={duration(funnel.medianToSubmitMs)} sub="from sign-up" />
        <Stat label="Within 24 hours" value={`${funnel.within24h}`} />
        <Stat label="Within 7 days" value={`${funnel.within7d}`} />
      </Kpis>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={`Submitted applications (${done.length})`} note={`Submitted in ${r.label}, newest first.`} scroll="md">
          <Table head={["School", "User", "Status", "Submitted"]} min="36rem">
            {done.length ? (
              done.map((a) => (
                <tr key={a.id}>
                  <td className="max-w-[16rem] px-4 py-2.5">
                    <span className="block truncate">{a.school}</span>
                    {a.program && <span className="block truncate text-[12px] text-muted">{a.program}</span>}
                  </td>
                  <td className="max-w-[12rem] truncate px-4 py-2.5 text-muted">{userMap.get(a.userId) ? <UserLink u={userMap.get(a.userId)!} r={r} everyone={everyone} /> : a.email}</td>
                  <td className="px-4 py-2.5">{STATUS_LABEL[a.status] ?? a.status}</td>
                  <td className="px-4 py-2.5 text-muted">{a.submittedAt ? stamp(a.submittedAt) : "date not recorded"}</td>
                </tr>
              ))
            ) : (
              <Empty cols={4}>No submissions in {r.label}.</Empty>
            )}
          </Table>
        </Panel>
        <Panel title="Where people stop" note={`Of the ${funnel.users} who ${r.allTime ? "signed up" : `joined in ${r.label}`}: how many reached each step, and how long it took (medians).`} scroll="md">
          <Table head={["Step", "Reached it", "From sign-up", "From the step before"]} min="34rem">
            {funnel.steps.map((x) => (
              <tr key={x.key}>
                <td className="px-4 py-2.5">{x.label}</td>
                <td className={td}>
                  {x.users} <span className="text-muted">({pct(x.users, funnel.users)})</span>
                  <Bar share={funnel.users ? x.users / funnel.users : 0} />
                </td>
                <td className={td}>{duration(x.medianFromSignupMs)}</td>
                <td className={td}>{duration(x.medianFromPreviousMs)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      </div>
      <Panel title={`Each user (${cohort.length})`} note="Time from sign-up to each step." scroll="lg">
        <Table head={["User", "Signed up", ...MILESTONES.map((m) => m.label)]} min="64rem">
          {cohort.length ? (
            cohort.map((j) => (
              <tr key={j.userId}>
                <td className="max-w-[14rem] truncate px-4 py-2.5">
                  <UserLink u={userMap.get(j.userId) ?? { id: j.userId, email: j.email }} r={r} everyone={everyone} />
                </td>
                <td className={td}>{date(j.signedUp)}</td>
                {MILESTONES.map((m) => (
                  <td key={m.key} className={`${td} ${m.key === "submitted" && j.at.submitted ? "font-medium text-go" : ""}`}>
                    {j.at[m.key] ? duration(Date.parse(j.at[m.key]!) - Date.parse(j.signedUp)) : <span className="text-muted">·</span>}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <Empty cols={2 + MILESTONES.length}>Nobody signed up in {r.label}.</Empty>
          )}
        </Table>
      </Panel>
    </div>
  );
}

// ---- portals ----

export async function PortalsView({ range: r, everyone }: { range: Range; everyone: boolean }) {
  const d = await loadAdmin();
  const { apps, hidden } = scope(d, everyone);
  // applications the agents worked on in the period (their last run fell in it)
  const worked = apps.filter((a) => (a.runner !== "idle" || SUBMITTED.has(a.status)) && (r.allTime || inRange(a.updated ?? a.submittedAt, r)));
  const bySchool = new Map<string, { school: string; host: string | null; total: number; submitted: number; stopped: number; running: number; reasons: Map<string, number>; last: string | null }>();
  for (const a of worked) {
    const row = bySchool.get(a.school) ?? { school: a.school, host: a.host, total: 0, submitted: 0, stopped: 0, running: 0, reasons: new Map(), last: null };
    row.total++;
    if (SUBMITTED.has(a.status) || a.runner === "submitted") row.submitted++;
    else if (a.runner === "needs_you" || a.runner === "failed") {
      row.stopped++;
      const why = a.reason ?? "other";
      row.reasons.set(why, (row.reasons.get(why) ?? 0) + 1);
    } else if (a.runner === "running" || a.runner === "ready") row.running++;
    row.host ??= a.host;
    if (a.updated && (!row.last || a.updated > row.last)) row.last = a.updated;
    bySchool.set(a.school, row);
  }
  const rows = [...bySchool.values()].sort((a, b) => (b.last ?? "").localeCompare(a.last ?? ""));
  const totals = rows.reduce((s, x) => ({ total: s.total + x.total, submitted: s.submitted + x.submitted, stopped: s.stopped + x.stopped, running: s.running + x.running }), { total: 0, submitted: 0, stopped: 0, running: 0 });
  const ids = [...worked].sort((a, b) => (b.updated ?? "").localeCompare(a.updated ?? "")).map((a) => a.id).slice(0, 150);
  const { data } = ids.length
    ? await admin().from("applications").select("id, user_id, runner_status, runner_note, portal_url, runner_state, runner_updated_at, programs(schools(name))").in("id", ids).order("runner_updated_at", { ascending: false })
    : { data: [] };
  const email = new Map(d.users.map((u) => [u.id, u as Who]));
  return (
    <div className="space-y-4">
      <ScopeNote hidden={hidden} everyone={everyone} r={r} view="portals" />
      <Kpis>
        <Stat label="Worked on" value={`${totals.total}`} sub={`at ${rows.length} school${rows.length === 1 ? "" : "s"} in ${r.label}`} />
        <Stat label="Submitted" value={`${totals.submitted}`} sub={`${pct(totals.submitted, totals.total)} of them`} tone={totals.submitted ? "go" : undefined} />
        <Stat label="Stopped" value={`${totals.stopped}`} sub="waiting on the applicant or failed" tone={totals.stopped ? "signal" : undefined} />
        <Stat label="In progress" value={`${totals.running}`} sub="running or queued" />
      </Kpis>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Panel title={`By school (${rows.length})`} note="Most recently worked on first." scroll="xl">
          <Table head={["School", "Apps", "Submitted", "Stopped", "Running", "Why they stopped", "Last run"]} min="46rem">
            {rows.length ? (
              rows.map((x) => (
                <tr key={x.school}>
                  <td className="max-w-[15rem] px-4 py-2.5">
                    <span className="block truncate">{x.school}</span>
                    <span className="block truncate font-mono text-[11.5px] text-muted">{x.host ?? "·"}</span>
                  </td>
                  <td className={td}>{x.total}</td>
                  <td className={`${td} ${x.submitted ? "font-medium text-go" : ""}`}>{x.submitted}</td>
                  <td className={`${td} ${x.stopped ? "text-signal" : ""}`}>{x.stopped}</td>
                  <td className={td}>{x.running}</td>
                  <td className="px-4 py-2.5 text-[12px] text-muted">{[...x.reasons.entries()].map(([why, n]) => `${reasonLabel(why)}${n > 1 ? ` ×${n}` : ""}`).join(", ") || "·"}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-muted">{ago(x.last)}</td>
                </tr>
              ))
            ) : (
              <Empty cols={7}>The agents didn&apos;t work on any application form in {r.label}.</Empty>
            )}
          </Table>
        </Panel>
        <Panel title="Each run" note="Newest first, latest 150. Open one for what the page said, the last steps and the raw page details." scroll="xl">
          <div className="p-3">
            <RunList rows={(data ?? []) as Record<string, unknown>[]} email={email} r={r} everyone={everyone} />
          </div>
        </Panel>
      </div>
    </div>
  );
}

// ---- learning ----

export async function LearningView() {
  // the rules' score is computed here and now; the models' scores are the last runs kept in events
  const sheet = sampleSheet();
  const rules = QUESTIONS.map((q) => scoreRules(q, sheet));
  const { data: runs } = await admin().from("events").select("context, created_at").eq("action", "eval.model").order("created_at", { ascending: false }).limit(10);
  type R = { tier: string; total: number; correct: number; wrong: number; asked_ok: number; filled_should_ask: number; left: number; detail: { id: string; stage: string; got?: string; ok: boolean }[] };
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
      <Panel title="Evals" note="Questions real application forms asked, answered for a made-up applicant. The rules run in every test; the model runs are kept here." scroll="xl">
        <div className="space-y-3 border-b border-line px-4 py-3 text-[13.5px]">
          <p>
            Rules: <b>{rules.filter((x) => PASS.includes(x.verdict)).length}</b> of {QUESTIONS.length} handled, {rules.filter((x) => x.verdict === "unresolved").length} left for the model,{" "}
            <b className={rules.some((x) => ["wrong", "filled_should_ask", "shown_should_hide"].includes(x.verdict)) ? "text-stop" : ""}>{rules.filter((x) => ["wrong", "filled_should_ask", "shown_should_hide"].includes(x.verdict)).length} harmful</b>.
          </p>
          <RunEval />
        </div>
        <ul className="divide-y divide-line">
          {(runs ?? []).map((e) => {
            const x = e.context as R;
            return (
              <li key={e.created_at} className="px-4 py-2.5 text-[12.5px]">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone={x.wrong || x.filled_should_ask ? "stop" : "go"}>{x.tier === "expert" ? "Opus" : "Sonnet"}</Pill>
                  <span>
                    {x.correct} right · {x.wrong} wrong · {x.filled_should_ask} filled that should be asked · {x.left} left to the applicant · {x.asked_ok} rightly asked (of {x.total})
                  </span>
                  <span className="text-muted">{ago(e.created_at)}</span>
                </div>
                {x.detail.some((dd) => !dd.ok) && (
                  <p className="mt-1 text-muted">
                    Missed: {x.detail.filter((dd) => !dd.ok).map((dd) => `${dd.id}${dd.got ? ` (${dd.got})` : ""}`).join(", ")}
                  </p>
                )}
              </li>
            );
          })}
          {!runs?.length && <li className="px-4 py-3 text-[13px] text-muted">No model runs yet.</li>}
        </ul>
      </Panel>
      <Panel title="Lessons" note="What the agents learned from stuck runs and edits. Portal notes apply at once; general lessons wait for your approval." scroll="xl">
        <div className="p-4">
          <LessonsAdmin {...await lessonData()} />
        </div>
      </Panel>
    </div>
  );
}

function RunList({ rows, email, r, everyone }: { rows: Record<string, unknown>[]; email: Map<string, Who>; r: Range; everyone: boolean }) {
  return (
    <div className="space-y-2">
      {rows.length === 0 && <p className="px-1 text-[13px] text-muted">No runs in this period.</p>}
      {rows.map((a) => {
        const st = (a.runner_state ?? {}) as {
          last_url?: string;
          reason?: string;
          steps?: number;
          totalSteps?: number;
          stuckRepeats?: number;
          navHistory?: string[];
          debug?: { title?: string; fields?: string[]; values?: string[]; buttons?: string[]; errors?: string[]; complaints?: string[]; unnamed?: string[]; captcha?: boolean; body?: string };
        };
        const dbg = st.debug;
        const p = a.programs as { schools?: { name?: string } } | null;
        const status = (a.runner_status as string) ?? "idle";
        const uid = a.user_id as string;
        return (
          <details key={a.id as string} className="group rounded-2xl border border-line bg-surface shadow-card">
            <summary className="grid cursor-pointer list-none gap-x-4 gap-y-1 px-4 py-3 marker:hidden sm:grid-cols-[minmax(0,14rem)_9rem_minmax(0,1fr)_6rem] sm:items-center">
              <span className="min-w-0">
                <span className="block truncate text-[14.5px] font-medium">{p?.schools?.name ?? "Unknown school"}</span>
                <span className="block truncate text-[12px] text-muted">{email.get(uid) ? whoText(email.get(uid)!) : "deleted account"}</span>
              </span>
              <span>
                <Pill tone={runnerTone(status)}>{RUNNER_LABEL[status] ?? status}</Pill>
              </span>
              <span className="line-clamp-2 text-[13px] text-muted">{a.runner_note as string}</span>
              <span className="text-[12px] text-muted sm:text-right">{ago(a.runner_updated_at as string)}</span>
            </summary>
            <div className="space-y-3 border-t border-line px-4 py-3 text-[12.5px]">
              <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                <div className="truncate">
                  <dt className="inline text-muted">Last page: </dt>
                  <dd className="inline break-all">{st.last_url ?? "none"}</dd>
                </div>
                <div>
                  <dt className="inline text-muted">Reason: </dt>
                  <dd className="inline">{st.reason ? reasonLabel(st.reason) : "none"}</dd>
                </div>
                <div>
                  <dt className="inline text-muted">Steps: </dt>
                  <dd className="inline">
                    {st.steps ?? 0} this run, {st.totalSteps ?? 0} in all{st.stuckRepeats ? `, stuck ${st.stuckRepeats}× on this page` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="inline text-muted">Applicant: </dt>
                  <dd className="inline">{email.get(uid) ? <UserLink u={email.get(uid)!} r={r} everyone={everyone} /> : "deleted account"}</dd>
                </div>
                {dbg?.title && (
                  <div className="truncate">
                    <dt className="inline text-muted">Page title: </dt>
                    <dd className="inline">{dbg.title}</dd>
                  </div>
                )}
              </dl>
              {dbg?.complaints?.length || dbg?.errors?.length ? <p className="text-stop">What the page said: {[...(dbg?.errors ?? []), ...(dbg?.complaints ?? [])].join(" / ")}</p> : null}
              {st.navHistory?.length ? (
                <ol className="list-decimal space-y-0.5 pl-5 text-muted">
                  {st.navHistory.slice(-8).map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ol>
              ) : null}
              {dbg && (
                <div className="space-y-1 rounded-xl bg-neutral-100 p-3 font-mono text-[11.5px] leading-relaxed dark:bg-neutral-900">
                  <p>fields: {(dbg.fields ?? []).join(" | ")}</p>
                  <p>values: {(dbg.values ?? []).join(" | ")}</p>
                  <p>buttons: {(dbg.buttons ?? []).join(" | ")}</p>
                  {dbg.unnamed?.length ? <p>buttons without text: {dbg.unnamed.join(" | ")}</p> : null}
                  <p>captcha: {String(dbg.captcha ?? false)}</p>
                  <p className="whitespace-pre-wrap">body: {dbg.body}</p>
                </div>
              )}
            </div>
          </details>
        );
      })}
    </div>
  );
}
