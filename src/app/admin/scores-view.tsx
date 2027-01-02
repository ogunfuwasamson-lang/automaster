import { admin } from "@/lib/supabase/admin";
import { COUNTED, ENOUGH, scores, summary, tone, type EventRow, type JobRow, type MailRow, type RunRow, type Score } from "@/lib/agent-scores";
import { every } from "@/lib/paging";
import { runsSince } from "@/lib/runs";
import { $, Bar, k, Panel, Table, toneText } from "./kit";
import { PageTitle } from "./parts";

const DAY = 86_400_000;
const DAYS = 45;

// every agent's score for the last seven days beside the seven before (lib/agent-scores)
export async function ScoresView() {
  const db = admin();
  const since = new Date(Date.now() - DAYS * DAY).toISOString(), lately = new Date(Date.now() - 14 * DAY).toISOString();
  const [events, inbox, jobs, mails, runs] = await Promise.all([
    every<EventRow>((a, b) => db.from("events").select("id, action, created_at, application_id, context").in("action", COUNTED).gte("created_at", since).order("id").range(a, b), 60_000),
    every<EventRow>((a, b) => db.from("events").select("id, action, created_at, application_id, context").like("action", "inbox.%").gte("created_at", since).order("id").range(a, b), 20_000),
    every<JobRow>((a, b) => db.from("jobs").select("id, agent, task, status, created_at, finished_at, result").or("and(agent.eq.runner,task.in.(run,find_form,find_portal)),and(agent.eq.library,task.eq.read_page),and(agent.eq.whatsapp,task.eq.reply),agent.in.(planner,travel,city,sponsor,admission)").in("status", ["done", "failed"]).gte("finished_at", since).order("id").range(a, b), 60_000),
    every<MailRow>((a, b) => db.from("messages").select("id, purpose, status, created_at").eq("direction", "out").not("purpose", "is", null).gte("created_at", since).order("id").range(a, b), 20_000),
    runsSince<RunRow>("agent, cost_usd, started_at", lately),
  ]);
  const all = scores({ events: [...events, ...inbox], jobs, mails, runs });
  return (
    <div className="grid gap-6">
      <PageTitle title="Agent scores" sub={summary(all)} />
      <Panel title="The last seven days, beside the seven before" note={`Of the work each agent did, how much came out as it should. Counted from the log: no AI call. Fewer than ${ENOUGH} pieces of work isn't scored.`}>
        <Table head={["Agent", "What counts as good", "This week", "The week before", "Change", `${DAYS} days`, "AI cost this week"]} min="58rem">
          {all.map((s) => (
            <Row key={s.measure.key} s={s} />
          ))}
        </Table>
      </Panel>
    </div>
  );
}

const cell = "px-4 py-3 align-top tabular-nums";
function Row({ s }: { s: Score }) {
  const t = tone(s);
  return (
    <tr>
      <td className={`${cell} whitespace-nowrap font-medium`}>{s.measure.name}</td>
      <td className={`${cell} max-w-[22rem] text-muted`}>
        {s.measure.good}
        {s.measure.target ? `. Target: ${s.measure.target}%` : ""}
      </td>
      <td className={cell}>
        <Share t={s.week} tone={t} strong />
      </td>
      <td className={cell}>
        <Share t={s.before} />
      </td>
      <td className={`${cell} whitespace-nowrap ${t ? toneText(t) : "text-muted"}`}>{s.change === null ? "·" : s.change === 0 ? "Same" : `${Math.abs(s.change)} ${Math.abs(s.change) === 1 ? "point" : "points"} ${s.change > 0 ? "up" : "down"}`}</td>
      <td className={cell}>
        <Share t={s.base} />
      </td>
      <td className={`${cell} text-muted`}>{s.week.usd ? $(s.week.usd) : "·"}</td>
    </tr>
  );
}

function Share({ t, tone: colour, strong = false }: { t: { good: number; all: number; pct: number | null }; tone?: ReturnType<typeof tone>; strong?: boolean }) {
  if (!t.all) return <span className="text-muted">No work</span>;
  return (
    <>
      <span className={`${strong ? "text-[16px] font-semibold" : ""} ${colour ? toneText(colour) : ""}`}>{t.pct === null ? "Too few" : `${t.pct}%`}</span>
      <span className="ml-1.5 whitespace-nowrap text-[12.5px] text-muted">
        {k(t.good)} of {k(t.all)}
      </span>
      {strong && t.pct !== null ? <Bar share={t.pct / 100} tone={colour} /> : null}
    </>
  );
}
