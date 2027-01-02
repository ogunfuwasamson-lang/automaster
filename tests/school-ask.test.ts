// what a school still waits for. a newer newsletter used to hide it: the list said "needs you", and the conversation said
// "nothing for you to do" (2 jan 2027)
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>, said: [] as Record<string, unknown>[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/supabase/server", () => ({ requireUser: async () => ({ user: { id: "ada" } }) }));
vi.mock("@/lib/events", () => ({ logEvent: async (e: Record<string, unknown>) => void S.said.push(e), recordOutcome: async () => {} }));
vi.mock("@/lib/outbox", () => ({ cancel: async () => true, schedule: async () => ({ ok: true }), sendDue: async () => {}, sendNow: async () => true, sentOrGone: async () => {}, waiverAsked: async () => {} }));
vi.mock("@/lib/wallet", () => ({ releaseRequest: async () => {} }));
vi.mock("@/lib/school-memory", () => ({ learnWaiver: async () => {} }));

import { NextRequest } from "next/server";
import { POST } from "@/app/api/messages/[id]/route";
import { openAsk, type AskMail } from "@/lib/school-ask";

const mail = (on: string, o: Partial<AskMail> = {}): AskMail => ({ direction: "in", status: "received", action_needed: null, due_date: null, sent_at: `${on}T09:00:00Z`, created_at: `${on}T09:00:00Z`, ...o });
const TODAY = "2027-01-02";

describe("what a school still waits for", () => {
  const transcript = mail("2026-12-10", { action_needed: "send your transcript", due_date: "2027-01-15" });
  it("is there whatever came after it", () => {
    expect(openAsk([transcript, mail("2026-12-20")], TODAY)).toBe(transcript);
  });
  it("is the newest of them, and an older one again once the newer one's date has passed", () => {
    const webinar = mail("2026-12-12", { action_needed: "join the webinar", due_date: "2026-12-18" });
    expect(openAsk([transcript, webinar], "2026-12-15")).toBe(webinar);
    expect(openAsk([transcript, webinar], TODAY)).toBe(transcript);
    expect(openAsk([transcript, webinar], "2027-01-15")).toBe(transcript); // the last day still counts
    expect(openAsk([transcript, webinar], "2027-01-16")).toBeNull();
  });
  it("is answered by a letter they've sent since, or one on its way, and not by a draft", () => {
    const out = (status: string) => mail("2026-12-11", { direction: "out", status });
    expect(openAsk([transcript, out("sent")], TODAY)).toBeNull();
    expect(openAsk([transcript, out("scheduled")], TODAY)).toBeNull();
    expect(openAsk([transcript, out("draft")], TODAY)).toBe(transcript);
    expect(openAsk([mail("2026-12-01", { direction: "out", status: "sent" }), transcript], TODAY)).toBe(transcript);
  });
  it("is nothing when nobody asked", () => {
    expect(openAsk([mail("2026-12-10")], TODAY)).toBeNull();
    expect(openAsk([], TODAY)).toBeNull();
  });
});

describe("saying it's done", () => {
  const press = async (id: string) => {
    const r = await POST(new NextRequest("https://ivyward.test/api", { method: "POST", body: JSON.stringify({ action: "done" }) }), { params: Promise.resolve({ id }) });
    return r.status;
  };
  beforeEach(() => {
    S.said = [];
    S.db = memoryDb({ messages: [
      { id: "m1", user_id: "ada", thread_id: "t", direction: "in", action_needed: "send your transcript", threads: { application_id: "a" } },
      { id: "m2", user_id: "ada", thread_id: "t", direction: "out", status: "draft", threads: { application_id: "a" } },
      { id: "m3", user_id: "bola", thread_id: "u", direction: "in", action_needed: "pay the deposit", threads: null },
    ] });
  });
  it("takes it off their list, and keeps what it was", async () => {
    expect(await press("m1")).toBe(200);
    expect(S.db.tables.messages[0].action_needed).toBeNull();
    expect(S.said).toEqual([expect.objectContaining({ action: "email.ask_done", context: { messageId: "m1", asked: "send your transcript" } })]);
  });
  it("only for a school's email, and only their own", async () => {
    expect([await press("m2"), await press("m3")]).toEqual([400, 404]);
    expect(S.db.tables.messages[2].action_needed).toBe("pay the deposit");
  });
});
