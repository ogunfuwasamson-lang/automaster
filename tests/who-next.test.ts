import { describe, expect, it } from "vitest";
import { turnOf, type TurnApp } from "@/lib/who-next";

const a = (over: Partial<TurnApp>): TurnApp => ({ status: "preparing", runnerStatus: "idle", reason: null, note: null, essaysTotal: 2, essaysApproved: 0, essaysReady: 0, ...over });

describe("whose turn it is", () => {
  it("the agents' while they write, the applicant's once there's something to read", () => {
    expect(turnOf(a({}))).toEqual({ who: "agents", text: "writing your essays" });
    expect(turnOf(a({ essaysReady: 1 }))).toEqual({ who: "you", text: "read 1 essay" });
    expect(turnOf(a({ status: "ready_for_review", essaysApproved: 1 }))).toEqual({ who: "you", text: "read and approve 1 essay" });
    expect(turnOf(a({ status: "ready_for_review", essaysApproved: 2 }))).toEqual({ who: "you", text: "sign it" });
  });
  it("the applicant's while an essay waits for their answers, before any reading", () => {
    expect(turnOf(a({ asked: 3 }))).toEqual({ who: "you", text: "answer 3 questions for your essay" });
    expect(turnOf(a({ asked: 1, essaysReady: 1 }))).toEqual({ who: "you", text: "answer 1 question for your essay" });
    expect(turnOf(a({ asked: 1, status: "ready_for_review", essaysApproved: 2 }))).toEqual({ who: "you", text: "sign it" });
  });
  it("says what the form needs, and never blames the applicant for our problems", () => {
    expect(turnOf(a({ status: "packet_approved", runnerStatus: "needs_you", reason: "missing" }))).toEqual({ who: "you", text: "add a few details" });
    expect(turnOf(a({ status: "packet_approved", runnerStatus: "needs_you", reason: "stuck" })).who).toBe("agents");
    expect(turnOf(a({ status: "packet_approved", runnerStatus: "running" }))).toEqual({ who: "agents", text: "filling in the application form" });
  });
  it("a passed date comes before anything else", () => {
    expect(turnOf(a({ status: "ready_for_review", closed: true })).text).toMatch(/date has passed/);
    expect(turnOf(a({ status: "submitted", closed: true }))).toEqual({ who: "school", text: "deciding" });
  });
});
