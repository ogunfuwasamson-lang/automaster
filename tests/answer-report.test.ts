// anyone can say that an answer was offensive, unsafe or wrong without leaving where they read it: Google Play's rule for
// apps that answer with AI, and Apple's for what people can be shown
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const S = vi.hoisted(() => ({ events: [] as { userId: string; action: string; context: Record<string, unknown> }[], mails: [] as { key: string; subject: string; details: Record<string, unknown> }[], who: "u1" }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ requireUser: async () => ({ user: { id: S.who }, sb: {} }) }));
vi.mock("@/lib/events", () => ({ logEvent: async (e: (typeof S.events)[number]) => (S.events.push(e), "e") }));
vi.mock("@/lib/alerts", () => ({ alert: async (key: string, subject: string, details: Record<string, unknown>) => void S.mails.push({ key, subject, details }) }));

import { NextRequest } from "next/server";
import { POST } from "@/app/api/answers/report/route";
import { REPORT_WHY, answerReport } from "@/lib/answer-reports";
import { isPublicPath } from "@/lib/public-paths";

const send = (body: unknown) => POST(new NextRequest("https://tryivyward.com/api/answers/report", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }));

beforeEach(() => {
  S.events.length = 0;
  S.mails.length = 0;
  S.who = `u${Math.random()}`; // each test is somebody new, so nobody's hourly limit is met
});

describe("reporting an answer", () => {
  it("keeps the answer as they saw it, and why", async () => {
    const r = await send({ why: "unsafe", where: "ask", text: "Send your passport to this address.", note: "This looks like a scam" });
    expect([r.status, await r.json()]).toEqual([200, { ok: true }]);
    expect(S.events).toEqual([{ userId: S.who, actor: "user", action: "answer.reported", context: { why: "unsafe", where: "ask", text: "Send your passport to this address.", note: "This looks like a scam" } }]);
  });
  it("tells the operator there is one, and never what it said or who it was", async () => {
    await send({ why: "offensive", where: "essay", text: "SECRET WORDS", note: "MY NOTE" });
    expect(S.mails).toHaveLength(1);
    expect(JSON.stringify(S.mails)).not.toMatch(/SECRET|MY NOTE/);
    expect(JSON.stringify(S.mails)).not.toContain(S.who);
  });
  it("takes their own words alone, but not nothing at all", async () => {
    expect((await send({ why: "other", note: "The letter to my referee was rude" })).status).toBe(200);
    expect((await send({ why: "other" })).status).toBe(400);
    expect((await send({ why: "made-up", text: "x" })).status).toBe(400);
  });
  it("stops at twenty in an hour", async () => {
    for (let i = 0; i < 20; i++) expect((await send({ why: "wrong", text: `answer ${i}` })).status).toBe(200);
    expect((await send({ why: "wrong", text: "one more" })).status).toBe(429);
  });
  it("reads well on the operator's page, whatever is in it", () => {
    expect(answerReport({ id: "1", created_at: "2026-12-25T10:00:00Z", user_id: "u1", context: { why: "wrong", where: "practice", text: "No.", note: " " } })).toMatchObject({ why: "It's wrong or made up", where: "Interview practice", text: "No.", note: null });
    expect(answerReport({ id: "1", created_at: "", user_id: "u1", context: null })).toMatchObject({ why: "Something else", where: "Somewhere else", text: "" });
    expect(REPORT_WHY.every((w) => w.label.length < 40)).toBe(true);
  });
});

describe("the page that says how to delete an account", () => {
  it("opens for anyone, signed in or not, and so does the one that says how to reach a person", () => {
    expect(isPublicPath("/delete-account")).toBe(true);
    expect(isPublicPath("/support")).toBe(true);
  });
  it("gives the periods the code and the backups keep to", () => {
    const page = readFileSync("src/app/delete-account/page.tsx", "utf8");
    const backups = readFileSync("docs/BACKUPS.md", "utf8");
    expect(page).toContain("RETENTION.visitsMonths");
    expect(backups).toMatch(/by Supabase every day \(Pro plan\) \| 7 days/);
    expect(page).toContain("daily backups are replaced after 7");
    expect(backups).toContain("30 days after it is deleted");
    expect(page).toContain("within 31 days");
  });
});
