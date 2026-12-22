// WhatsApp's keys to an account: linking a number, signing, and what's said while the AI is paused (december 2026 review)
import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
let tables: Record<string, Row[]> = {};
const sent: { to: string; body: string; buttons?: { id: string }[] }[] = [];
const mails: string[] = [];
const approved: string[] = [];
let aiDown = false;
const at = (o: unknown, path: string): unknown => path.split(/->>?/).reduce((x, k) => (x as Row | null)?.[k], o);

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  admin: () => ({
    auth: { admin: { getUserById: async (id: string) => ({ data: { user: { email: `${id}@example.com` } } }) } },
    from: (t: string) => {
      const all = (tables[t] ??= []);
      let rows = [...all];
      let patch: Row | null = null;
      const q: Record<string, unknown> = {};
      const keep = (f: (r: Row) => boolean) => ((rows = rows.filter(f)), q);
      const run = () => {
        if (patch) rows.forEach((r) => Object.assign(r, patch));
        return { data: rows, count: rows.length, error: null };
      };
      Object.assign(q, {
        select: () => q,
        update: (p: Row) => ((patch = p), q),
        upsert: async (r: Row) => void all.push(r),
        insert: async (r: Row) => (all.push(r), { error: null }),
        eq: (k: string, v: unknown) => keep((r) => at(r, k) === v),
        neq: (k: string, v: unknown) => keep((r) => at(r, k) !== v),
        in: (k: string, v: unknown[]) => keep((r) => v.includes(at(r, k))),
        gte: (k: string, v: string) => keep((r) => String(at(r, k)) >= v),
        not: () => q,
        contains: () => q,
        order: () => q,
        limit: () => q,
        maybeSingle: async () => ({ ...run(), data: run().data[0] ?? null }),
        then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
      });
      return q;
    },
  }),
}));
vi.mock("@/lib/whatsapp", () => ({
  sendText: async (to: string, body: string) => void sent.push({ to, body }),
  sendButtons: async (to: string, body: string, buttons: { id: string }[]) => void sent.push({ to, body, buttons }),
  sendDocument: async (to: string) => void sent.push({ to, body: "[pdf]" }),
  sendList: async (to: string, body: string) => void sent.push({ to, body }),
  sendTemplate: async () => "",
  markRead: async () => null,
  approvedTemplates: async () => new Set(),
  whatsappReady: () => true,
  downloadMedia: async () => null,
}));
vi.mock("@/lib/mailer", () => ({ sendSystem: async (m: { to: string; subject: string }) => (mails.push(`${m.to}: ${m.subject}`), { id: "x" }), systemMailReady: () => true }));
vi.mock("@/lib/events", () => ({ logEvent: async (e: { userId: string; action: string; applicationId?: string; context?: unknown }) => ((tables.events ??= []).push({ user_id: e.userId, action: e.action, application_id: e.applicationId, context: e.context, created_at: new Date().toISOString() }), "") }));
vi.mock("@/lib/approve-packet", () => ({ NON_ESSAY: new Set(), askForChrome: async () => null, approvePacket: async (_u: string, id: string) => (approved.push(id), { ok: true }) }));
vi.mock("@/lib/pdf", () => ({ textPdf: () => Buffer.from("pdf") }));
vi.mock("@/lib/queue", () => ({ enqueue: async () => null }));
vi.mock("@/lib/ai-health", () => ({
  isOutage: () => aiDown,
  ensureAiWorks: async () => {
    if (aiDown) throw new Error("AI is paused until later");
  },
}));
vi.mock("@/agents/interviewer", () => ({ interviewTurn: async () => ({ reply: "Here you go.", ask: null }) }));

const from = (phone: string, text: string, reply: string | null = null) => ({ id: `m${Math.random()}`, from: phone, type: "text", text, reply, media: null, name: null });
const contact = (o: Row): Row => ({ user_id: "ada", code: "IVY-7K2Q9", status: "pending", phone: null, last_inbound_at: null, ...o });

beforeEach(() => {
  sent.length = mails.length = approved.length = 0;
  aiDown = false;
  tables = { whatsapp_contacts: [], events: [], applications: [], interview_turns: [], profiles: [], whatsapp_flows: [] };
});

describe("linking a number", () => {
  it("spends the code, and tells the account's owner by email", async () => {
    tables.whatsapp_contacts = [contact({})];
    const { handleInbound } = await import("@/lib/whatsapp-server");
    expect(await handleInbound(from("2348031234567", "Hi Ivyward, my code is IVY-7K2Q9"))).toBe("linked");
    const c = tables.whatsapp_contacts[0];
    expect(c.phone).toBe("2348031234567");
    expect(c.code).toMatch(/^IVY-[A-Z2-9]{8}$/);
    expect(mails).toEqual(["ada@example.com: WhatsApp is connected to your Ivyward account"]);
    // someone who saw the code in the chat can't use it
    expect(await handleInbound(from("251911000000", "my code is IVY-7K2Q9"))).toBe("code refused");
    expect(tables.whatsapp_contacts[0].phone).toBe("2348031234567");
  });
  it("an old code on a linked account moves nothing", async () => {
    tables.whatsapp_contacts = [contact({ status: "active", phone: "2348031234567" })];
    const { handleInbound } = await import("@/lib/whatsapp-server");
    expect(await handleInbound(from("251911000001", "IVY-7K2Q9"))).toBe("code refused");
    expect(tables.whatsapp_contacts[0].phone).toBe("2348031234567");
  });
  it("Connect tapped twice is only said back, and a message Meta sends twice is read once", async () => {
    tables.whatsapp_contacts = [contact({ status: "active", phone: "2348031234567", code: "IVY-AAAABBBB" })];
    const { handleInbound } = await import("@/lib/whatsapp-server");
    const tap = from("2348031234567", "Connect", "IVY-7K2Q9");
    expect(await handleInbound(tap)).toBe("already linked");
    expect(await handleInbound(tap)).toBe("duplicate");
  });
  it("stops reading codes from a number after five wrong ones", async () => {
    tables.whatsapp_contacts = [contact({ code: "IVY-ZZZZ9" })];
    const { handleInbound } = await import("@/lib/whatsapp-server");
    for (let i = 2; i < 7; i++) expect(await handleInbound(from("251911000002", `IVY-AAAA${i}`))).toBe("code refused");
    expect(await handleInbound(from("251911000002", "IVY-ZZZZ9"))).toBe("code refused");
    expect(tables.whatsapp_contacts[0].phone).toBeNull();
  });
});

describe("the Sign button", () => {
  const app = (version: number, created: string): Row => ({
    id: "app1", user_id: "ada", status: "ready_for_review", target_deadline: null,
    programs: { name: "MSc Finance", schools: { name: "Test University" } },
    artifacts: [{ id: "e1", kind: "essay", title: "Statement", current_version: version, artifact_versions: [{ version, content: "My own words.", created_at: created }] }],
  });
  it("signs what was in the PDF, and sends a new PDF when the text has changed", async () => {
    tables.applications = [app(1, "2026-12-20T10:00:00Z")];
    const W = await import("@/lib/whatsapp-sign");
    await W.offerSign("ada", "234", "app1");
    const button = sent.at(-1)!.buttons![0].id;
    tables.applications = [app(2, "2026-12-21T10:00:00Z")];
    expect(await W.signHere("ada", "234", button.slice(5))).toBe("changed since: sent again");
    expect(approved).toEqual([]);
    const fresh = sent.at(-1)!.buttons![0].id;
    expect(fresh).not.toBe(button);
    expect(await W.signHere("ada", "234", fresh.slice(5))).toBe("signed");
    expect(approved).toEqual(["app1"]);
  });
  it("still takes a button from before it carried a mark, if nothing was written after it", async () => {
    tables.applications = [app(1, "2026-12-20T10:00:00Z")];
    tables.events = [{ user_id: "ada", application_id: "app1", action: "whatsapp.sign_offered", created_at: "2026-12-20T11:00:00Z" }];
    const W = await import("@/lib/whatsapp-sign");
    expect(await W.signHere("ada", "234", "app1")).toBe("signed");
    tables.applications = [app(2, "2026-12-20T12:00:00Z")];
    tables.events = tables.events.slice(0, 1);
    expect(await W.signHere("ada", "234", "app1")).toBe("changed since: sent again");
  });
});

describe("a question while the AI is paused", () => {
  it("is told so once a day and kept for later, then answered", async () => {
    tables.whatsapp_contacts = [contact({ status: "active", phone: "234", last_inbound_at: new Date().toISOString() })];
    const { replyWithAi } = await import("@/lib/whatsapp-server");
    aiDown = true;
    await expect(replyWithAi("ada", "Which schools take a third class?", "m1")).rejects.toThrow(/AI is paused/);
    await expect(replyWithAi("ada", "And in Canada?", "m2")).rejects.toThrow(/AI is paused/);
    expect(sent.map((s) => s.body)).toEqual([expect.stringMatching(/paused on our side/)]);
    aiDown = false;
    expect(await replyWithAi("ada", "Which schools take a third class?", "m1")).toBe("replied");
    expect(sent.at(-1)!.body).toBe("Here you go.");
  });
});
