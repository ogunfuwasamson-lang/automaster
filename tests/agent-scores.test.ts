import { describe, expect, it } from "vitest";
import { COUNTED, ENOUGH, MEASURES, percent, scores, summary, tone, type EventRow, type Facts, type JobRow } from "@/lib/agent-scores";

const NOW = new Date("2027-01-08T12:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();
const ev = (action: string, days: number, n = 1, more: Partial<EventRow> = {}): EventRow[] => Array.from({ length: n }, () => ({ action, created_at: ago(days), application_id: null, context: null, ...more }));
const job = (agent: string, task: string, days: number, result: Record<string, unknown>, n = 1, more: Partial<JobRow> = {}): JobRow[] => Array.from({ length: n }, () => ({ agent, task, status: "done", created_at: ago(days), finished_at: ago(days), result, ...more }));
const facts = (f: Partial<Facts>): Facts => ({ jobs: [], events: [], mails: [], runs: [], ...f });
const one = (key: string, f: Partial<Facts>) => scores(facts(f), NOW).find((s) => s.measure.key === key)!;

describe("the agents' weekly scores", () => {
  it("is the share of a week's work that came out as it should, beside the week before", () => {
    const s = one("checks", { events: [...ev("program.shortlisted", 2, 6), ...ev("program.dropped", 3, 2), ...ev("program.researching", 1, 2), ...ev("program.shortlisted", 9, 4), ...ev("program.researching", 10, 6)] });
    expect(s.week).toMatchObject({ good: 8, all: 10, pct: 80 });
    expect(s.before).toMatchObject({ good: 4, all: 10, pct: 40 });
    expect(s.base).toMatchObject({ good: 12, all: 20, pct: 60 });
    expect([s.change, tone(s)]).toEqual([40, "go"]);
  });
  it("says too few rather than make a score of a handful", () => {
    expect(percent({ good: ENOUGH - 1, all: ENOUGH - 1 })).toBeNull();
    const s = one("papers", { events: ev("document.extracted", 1, 3) });
    expect([s.week.all, s.week.pct, s.change, tone(s)]).toEqual([3, null, null, undefined]);
  });
  it("marks one below its target, and softens that while it's climbing", () => {
    const at = (good: number, before: number) => one("checks", { events: [...ev("program.shortlisted", 1, good), ...ev("program.researching", 1, 10 - good), ...ev("program.shortlisted", 8, before), ...ev("program.researching", 8, 10 - before)] });
    expect([tone(at(4, 4)), tone(at(6, 4)), tone(at(8, 8))]).toEqual(["stop", "signal", undefined]);
  });
  it("counts what each agent is for", () => {
    const week = 1;
    expect(one("plans", { events: [...ev("application.planned", week, 3, { context: { prompts: "yes" } }), ...ev("application.planned", week, 3, { context: { prompts: "unknown" } }), ...ev("application.planned", week, 9)] }).week).toMatchObject({ good: 3, all: 6 }); // one with no record of its question isn't counted
    expect(one("awards", { events: [...ev("scholarships.found", week, 4, { context: { strong: 2 } }), ...ev("scholarships.found", week, 1, { context: { strong: 0 } })] }).week).toMatchObject({ good: 4, all: 5 });
    expect(one("letters", { mails: [{ purpose: "reference_request", status: "sent", created_at: ago(1) }, { purpose: "fee_waiver", status: "draft", created_at: ago(1) }, { purpose: null, status: "sent", created_at: ago(1) }, { purpose: "fee_waiver", status: "cancelled", created_at: ago(1) }] }).week).toMatchObject({ good: 1, all: 2 }); // the student's own emails and cancelled ones don't count
    expect(one("doors", { jobs: [...job("runner", "find_form", week, { url: "https://apply.lakemoor.edu" }, 3), ...job("runner", "find_form", week, { found: false }, 2), ...job("runner", "find_form", week, { skipped: "gone" })] }).week).toMatchObject({ good: 3, all: 5 });
    expect(one("forms", { jobs: [...job("runner", "run", week, { outcome: "continue" }, 2), ...job("runner", "run", week, { outcome: "needs_you" }, 3), ...job("runner", "run", week, { skipped: "not queued" }), ...job("runner", "run", week, { outcome: "resting" })] }).week).toMatchObject({ good: 2, all: 5 });
    expect(one("inbox", { events: [...ev("inbox.decision_admit", week, 1, { application_id: "a1" }), ...ev("inbox.action_required", week), ...ev("inbox.info_or_marketing", week, 4)] }).week).toMatchObject({ good: 1, all: 2 });
    expect(one("pages", { jobs: [...job("library", "read_page", week, { status: "read" }, 3), ...job("library", "read_page", week, { status: "refused" })] }).week).toMatchObject({ good: 3, all: 4 });
    expect(one("chat", { jobs: [...job("whatsapp", "reply", week, { result: "replied" }, 2), ...job("whatsapp", "reply", week, { result: "replied" }, 1, { created_at: ago(3) })] }).week).toMatchObject({ good: 2, all: 3 }); // one that waited two days wasn't an answer in time
    expect(one("after", { jobs: [...job("planner", "daily", week, {}, 2), ...job("travel", "search", week, {}, 1, { status: "failed" })] }).week).toMatchObject({ good: 2, all: 3 });
  });
  it("adds up what each agent's model calls cost that week", () => {
    const runs = [{ agent: "writer", cost_usd: 0.2, started_at: ago(1) }, { agent: "redteam", cost_usd: 0.1, started_at: ago(2) }, { agent: "writer", cost_usd: 5, started_at: ago(9) }, { agent: "recon", cost_usd: 1, started_at: ago(1) }];
    const s = one("essays", { runs });
    expect([s.week.usd, s.before.usd].map((n) => Number(n.toFixed(2)))).toEqual([0.3, 5]);
  });
  it("opens with what moved", () => {
    expect(summary(scores(facts({}), NOW))).toBe("No score moved by five points or more. No agent had any work this week.");
    const f = facts({ events: [...ev("document.extracted", 1, 10), ...ev("document.extracted", 8, 5), ...ev("document.unreadable", 8, 5)] });
    expect(summary(scores(f, NOW))).toBe(`1 up since the week before. ${MEASURES.length - 1} agents had no work this week.`);
  });
  it("reads every entry it counts", () => {
    const counted = new Set(COUNTED);
    for (const action of COUNTED) expect(MEASURES.some((m) => m.count(facts({ events: ev(action, 1, 1, { context: { prompts: "yes", strong: 1 } }) }), () => true).all === 1)).toBe(true);
    expect(counted.size).toBe(COUNTED.length);
  });
});
