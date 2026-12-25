import { describe, expect, it } from "vitest";
import { appStop, budgetKind, groupStops, jobStop, stopItems, type StopApp, type StopJob } from "@/lib/stops";
import { CEILING_REASON, LOCKED_REASON, MOVE_REASON, NO_CREDITS_REASON, RESEARCH_REASON } from "@/lib/credit-rules";

const NOW = Date.parse("2026-12-05T12:00:00Z");
const later = "2027-01-01T00:00:00Z";
const job = (o: Partial<StopJob> = {}): StopJob => ({
  id: "j1",
  user_id: "u1",
  agent: "recon",
  task: "research_program",
  status: "queued",
  last_error: null,
  run_at: later,
  locked_at: null,
  attempts: 0,
  max_attempts: 3,
  application_id: null,
  created_at: "2026-12-01T00:00:00Z",
  ...o,
});
const app = (o: Partial<StopApp> = {}): StopApp => ({
  id: "a1",
  user_id: "u1",
  status: "packet_approved",
  runner_status: "needs_you",
  runner_note: null,
  reason: null,
  paused: false,
  wait_until: null,
  wait_why: null,
  resting: null,
  updated_at: "2026-12-04T00:00:00Z",
  label: "McGill: MMA",
  ...o,
});

describe("budget messages", () => {
  it("sorts each parking reason by what restarts it", () => {
    expect(budgetKind(`budget: ${LOCKED_REASON}`)).toBe("no_credits");
    expect(budgetKind(`budget: ${NO_CREDITS_REASON}`)).toBe("no_credits");
    expect(budgetKind(`budget: ${CEILING_REASON}`)).toBe("app_ceiling");
    expect(budgetKind(`budget: ${RESEARCH_REASON}`)).toBe("monthly_limit");
    expect(budgetKind("budget: monthly writing limit reached")).toBe("monthly_limit");
    expect(budgetKind("budget: monthly limit reached")).toBe("monthly_limit");
    expect(budgetKind(`budget: ${MOVE_REASON}`)).toBe("agent_allowance");
    expect(budgetKind("budget: the checked list's growth used this month's allowance")).toBe("agent_allowance");
  });
});

describe("jobs", () => {
  it("failed and stuck-running jobs", () => {
    expect(jobStop(job({ status: "failed", last_error: "boom" }), NOW)).toBe("failed");
    const old = new Date(NOW - 20 * 60_000).toISOString();
    expect(jobStop(job({ status: "running", locked_at: old, attempts: 3 }), NOW)).toBe("stuck_running");
    // still has a retry: the queue reclaims it by itself
    expect(jobStop(job({ status: "running", locked_at: old, attempts: 2 }), NOW)).toBeNull();
    expect(jobStop(job({ status: "running", locked_at: new Date(NOW - 60_000).toISOString(), attempts: 3 }), NOW)).toBeNull();
  });
  it("queued work that is due, or scheduled on purpose, isn't a stop", () => {
    expect(jobStop(job({ run_at: new Date(NOW - 1000).toISOString(), last_error: "budget: monthly limit reached" }), NOW)).toBeNull();
    expect(jobStop(job({ last_error: null }), NOW)).toBeNull();
    expect(jobStop(job({ status: "done" }), NOW)).toBeNull();
  });
  it("parked, held, paused and retrying jobs", () => {
    expect(jobStop(job({ last_error: `budget: ${LOCKED_REASON}` }), NOW)).toBe("no_credits");
    expect(jobStop(job({ last_error: "hold: the platform is near today's AI limit" }), NOW)).toBe("daily_limit");
    expect(jobStop(job({ last_error: "hold: the applicant is away" }), NOW)).toBe("hold");
    expect(jobStop(job({ last_error: "AI is paused until 13:18: the provider account needs attention (credit or key)" }), NOW)).toBe("ai_paused");
    expect(jobStop(job({ last_error: "400 Your credit balance is too low" }), NOW)).toBe("ai_paused");
    expect(jobStop(job({ last_error: "Failed to parse structured output" }), NOW)).toBe("retrying");
  });
});

describe("applications", () => {
  it("leaves submitted applications and normal running alone", () => {
    expect(appStop(app({ status: "submitted", runner_status: "failed" }), NOW)).toBeNull();
    expect(appStop(app({ runner_status: "running" }), NOW)).toBeNull();
    expect(appStop(app({ runner_status: "ready" }), NOW)).toBeNull();
  });
  it("the applicant's pause wins over everything", () => {
    expect(appStop(app({ paused: true, runner_status: "failed" }), NOW)).toBe("paused_by_applicant");
    expect(appStop(app({ runner_status: "ready", runner_note: "waiting: you paused the agents. Resume them on your dashboard and this one starts" }), NOW)).toBe("paused_by_applicant");
  });
  it("waits: resting, the ceiling, credits, the site", () => {
    const soon = new Date(NOW + 3600_000).toISOString();
    expect(appStop(app({ runner_status: "ready", resting: soon }), NOW)).toBe("resting");
    expect(appStop(app({ runner_status: "ready", wait_until: soon, wait_why: CEILING_REASON }), NOW)).toBe("app_ceiling");
    expect(appStop(app({ runner_status: "ready", wait_until: soon, wait_why: "this month's allowance for agent work is used up" }), NOW)).toBe("monthly_limit");
    expect(appStop(app({ runner_status: "ready", wait_until: soon, wait_why: "the site is down for maintenance" }), NOW)).toBe("timer");
    // a wait that has passed: just queued
    expect(appStop(app({ runner_status: "ready", wait_until: new Date(NOW - 1000).toISOString(), wait_why: "x" }), NOW)).toBeNull();
  });
  it("ours versus the applicant's turn", () => {
    expect(appStop(app({ runner_status: "failed" }), NOW)).toBe("ours");
    expect(appStop(app({ reason: "stuck" }), NOW)).toBe("ours");
    expect(appStop(app({ reason: "captcha" }), NOW)).toBe("applicant");
    expect(appStop(app({ reason: "question" }), NOW)).toBe("applicant");
    expect(appStop(app({ reason: "credits" }), NOW)).toBe("no_credits");
  });
});

describe("items and groups", () => {
  it("adds the platform's own stops", () => {
    const items = stopItems({ jobs: [], apps: [], cords: [], platform: { aiPausedUntil: NOW + 600_000, lastPickedUp: new Date(NOW - 30 * 60_000).toISOString(), dueJobs: 12, oldestDue: new Date(NOW - 40 * 60_000).toISOString() } }, NOW);
    // nothing is picked up while the AI is paused, on purpose: that isn't a stalled worker
    expect(items.map((i) => i.kind)).toEqual(["ai_paused"]);
    const stalled = stopItems({ jobs: [], apps: [], cords: [], platform: { aiPausedUntil: 0, lastPickedUp: new Date(NOW - 30 * 60_000).toISOString(), dueJobs: 12, oldestDue: new Date(NOW - 40 * 60_000).toISOString() } }, NOW);
    expect(stalled.map((i) => i.kind)).toEqual(["queue_stalled"]);
    const fine = stopItems({ jobs: [], apps: [], cords: [], platform: { aiPausedUntil: 0, lastPickedUp: new Date(NOW - 60_000).toISOString(), dueJobs: 12, oldestDue: null } }, NOW);
    expect(fine).toEqual([]);
  });
  it("groups by reason in the tab's order, with counts", () => {
    const items = stopItems(
      {
        jobs: [job({ id: "j1", last_error: `budget: ${LOCKED_REASON}` }), job({ id: "j2", user_id: "u2", last_error: `budget: ${NO_CREDITS_REASON}` }), job({ id: "j3", status: "failed", last_error: "x" })],
        apps: [app({ id: "a1", reason: "stuck" }), app({ id: "a2", user_id: "u2", reason: "captcha" })],
        cords: [{ user_id: "u3", scope_kind: "all", scope_value: null, created_at: "2026-12-01T00:00:00Z" }],
      },
      NOW,
    );
    const groups = groupStops(items);
    expect(groups.map((g) => g.kind)).toEqual(["ours", "failed", "no_credits", "applicant", "paused_by_applicant"]);
    const credits = groups.find((g) => g.kind === "no_credits")!;
    expect(credits).toMatchObject({ accounts: 2, jobs: 2, scope: "account", until: later });
    expect(groups.find((g) => g.kind === "paused_by_applicant")!.items[0].label).toBe("Everything paused");
  });
});
