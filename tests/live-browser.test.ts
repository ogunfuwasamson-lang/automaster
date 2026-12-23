// the live browser never takes a payment, and what's typed in it can't be read from the database (audit, 23 dec 2026)
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { chromium, type Browser } from "playwright-core";
import { existsSync } from "node:fs";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>, page: null as unknown as import("playwright-core").Page, queued: [] as unknown[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/supabase/server", () => ({ requireUser: async () => ({ user: { id: "u1" } }) }));
vi.mock("@/lib/runner", () => ({ loadApp: async () => ({ program_id: "p1", portal_url: "https://apply.test/", programs: { url: null } }), loadSheet: async () => ({ fields: {} }) }));
vi.mock("@/lib/browser", () => ({ openBrowser: async () => ({ page: S.page, storage: async () => null, close: async () => {}, sessionId: null }) }));
vi.mock("@/lib/cloud-engine", () => ({ runEngine: async (_p: unknown, _d: unknown, state: object) => ({ state, filled: 0, outcome: { kind: "needs_you", reason: "stuck", note: "one step needs you" } }) }));
vi.mock("@/lib/runner-deps", () => ({ serverDeps: () => ({}) }));
vi.mock("@/lib/gmail", () => ({ canReadMail: async () => false }));
vi.mock("@/lib/queue", () => ({ enqueue: async (j: unknown) => void S.queued.push(j) }));
vi.mock("@/lib/events", () => ({ logEvent: async () => "e" }));
vi.mock("@/lib/vault", () => ({ getLogin: async () => null, markLogin: async () => {} }));
vi.mock("@/lib/runner-after", () => ({ markSubmitted: async () => {} }));
vi.mock("@/lib/runner-state", () => ({ setRunner: async () => {}, userHalted: async () => null }));
vi.mock("@/lib/portal-questions", () => ({ recordQuestions: async () => 0 }));

process.env.TOKEN_ENCRYPTION_KEY ??= "07".repeat(32);
const { POST } = await import("@/app/api/live/[id]/route");
const { runLiveSession } = await import("@/lib/live");
const { looksLikeCard, PAY_OUTSIDE } = await import("@/lib/live-rules");

const send = (inputs: object[]) => POST(new Request("https://x/api/live/s1", { method: "POST", body: JSON.stringify({ inputs }) }) as never, { params: Promise.resolve({ id: "s1" }) });
const session = () => S.db.tables.live_sessions[0];
const until = async (f: () => boolean) => {
  for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 100));
  expect(f()).toBe(true);
};
beforeEach(() => {
  S.db = memoryDb({ live_sessions: [{ id: "s1", user_id: "u1", application_id: "a1", status: "starting", frame_seq: 0, updated_at: new Date().toISOString() }], live_inputs: [], applications: [{ id: "a1", runner_state: {} }] }, ["live_inputs"]);
  S.queued = [];
});

describe("card numbers", () => {
  it("are recognised, and student numbers and phones aren't", () => {
    for (const t of ["4242424242424242", "my card is 4242 4242 4242 4242", "5555-5555-5555-4444", "378282246310005"]) expect([t, looksLikeCard(t)]).toEqual([t, true]);
    for (const t of ["4242424242424241", "+234 803 123 4567", "20270001234", "0000000000000000", "A12345678", "2027-01-15 to 2027-03-15"]) expect([t, looksLikeCard(t)]).toEqual([t, false]);
  });
  it("are refused before they're stored", async () => {
    expect((await send([{ kind: "type", data: { text: "4242 4242" } }, { kind: "type", data: { text: " 4242 4242" } }])).status).toBe(422);
    expect(S.db.tables.live_inputs).toEqual([]);
  });
  it("and nothing typed is readable in the table", async () => {
    expect((await send([{ kind: "type", data: { text: "my-password" } }, { kind: "click", data: { x: 5, y: 6 } }])).status).toBe(200);
    expect(JSON.stringify(S.db.tables.live_inputs)).not.toContain("my-password");
    expect(S.db.tables.live_inputs[1].data).toEqual({ x: 5, y: 6 });
  });
});

const exe = process.env.CHROMIUM_PATH ?? chromium.executablePath();
describe.skipIf(!existsSync(exe))("in a real browser", () => {
  let browser: Browser;
  beforeAll(async () => void (browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] })));
  afterAll(() => browser?.close());
  it("types what's asked for into the form, and closes when the page asks for a card", async () => {
    S.page = await browser.newPage();
    await S.page.route("**/*", (r) => r.fulfill({ contentType: "text/html", body: new URL(r.request().url()).pathname === "/pay" ? `<h1>Application fee</h1><label>Card number <input id="c" autofocus></label><label>CVV <input id="v"></label>` : `<h1>About you</h1><label>Town <input id="t" autofocus></label>` }));
    const run = runLiveSession("s1");
    await until(() => session().status === "you");
    await S.page.focus("#t");
    await send([{ kind: "type", data: { text: "Ibadan" } }]);
    await until(() => S.db.tables.live_inputs.length === 0);
    await expect.poll(() => S.page.inputValue("#t").catch(() => "")).toBe("Ibadan");
    let typed = "";
    await S.page.exposeFunction("sawKey", (k: string) => void (typed += k));
    await S.page.goto("https://apply.test/pay");
    await S.page.evaluate(() => document.addEventListener("keydown", (e) => (window as unknown as { sawKey(k: string): void }).sawKey(e.key)));
    await send([{ kind: "type", data: { text: "4242" } }]).catch(() => {});
    await run;
    expect(typed).toBe("");
    expect(session()).toMatchObject({ status: "ended", frame: null, prompt: PAY_OUTSIDE });
    expect(S.db.tables.live_inputs).toEqual([]);
    // the agents look again later, to confirm the submission
    expect(S.queued).toHaveLength(1);
  }, 40_000);
});
