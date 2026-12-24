// a form that arrives by email is filled in only after the student's yes, only on the site they were shown, and the
// pause button stops it (audit, 23 dec 2026: a made-up email could walk off with a student's details and password)
import { createRequire } from "node:module";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Browser } from "playwright-core";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb>, jobs: [] as Record<string, unknown>[], notes: [] as Record<string, unknown>[], opened: 0 }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/queue", async (real) => ({ ...(await real<object>()), enqueue: async (j: Record<string, unknown>) => void S.jobs.push(j) }));
vi.mock("@/lib/notify", () => ({ notify: async (n: Record<string, unknown>) => void S.notes.push(n), resolve: async () => {} }));
vi.mock("@/lib/events", () => ({ logEvent: async () => "e", recordOutcome: async () => {} }));
vi.mock("@/lib/calendar", () => ({ sendInvite: async () => true }));
vi.mock("@/lib/whatsapp-onboard", () => ({ mirror: async () => true }));
vi.mock("@/lib/browser", () => ({ openBrowser: async () => (S.opened++, Promise.reject(new Error("no browser in this test"))) }));
vi.mock("@/lib/net-guard", async (real) => ({ ...(await real<object>()), landing: async (u: string) => u.replace("https://click.yale.edu/1", "https://gsas.yale.edu/waiver") }));

import { answerFill, askToFill, createFollowup, ELSEWHERE, WAITING } from "@/lib/followups";
import { runner } from "@/agents/runner";

const form = (url: string, sites?: string[]) => ({ kind: "claim_fee_waiver" as const, title: "Fee waiver form", url, act: true, start: null, minutes: 60, deadline: null, why: "It waives the fee.", unlocks: "fee_waiver", school: "Yale", applicationId: "a1", messageId: null, sites });
const run = (followupId: string) => runner["runner.followup"]({ id: "j", user_id: "u1", payload: { followupId } } as never) as Promise<Record<string, unknown>>;

beforeEach(() => {
  S.db = memoryDb({ applications: [{ id: "a1", user_id: "u1", portal_url: "https://apply.yale.edu/x", programs: { url: "https://gsas.yale.edu/p", schools: { website: "yale.edu" } } }] });
  S.jobs = [];
  S.notes = [];
  S.opened = 0;
});

describe("a form from an email", () => {
  it("waits for the student, who sees the real address", async () => {
    await createFollowup("u1", form("https://click.yale.edu/1"));
    const [f] = S.db.tables.followups;
    expect(f).toMatchObject({ status: "needs_you", result_note: WAITING, url: "https://gsas.yale.edu/waiver" });
    expect(S.jobs).toEqual([]);
    const [a] = S.db.tables.approvals;
    expect(a).toMatchObject({ kind: "fill_form", payload: { followupId: f.id, site: "yale.edu" } });
    expect(String(a.summary)).toContain("gsas.yale.edu");
    expect(await answerFill("u1", a.payload as never, true)).toBe(true);
    expect(f.status).toBe("queued");
    expect(S.jobs).toHaveLength(1);
  });
  it("tells whoever handed the email over what will be done, and which question to answer", async () => {
    const at = new Date(Date.now() + 5 * 86_400_000);
    const made = await createFollowup("u1", { ...form("https://click.yale.edu/1"), kind: "register_event", title: "Open day", start: at });
    expect(made).toMatchObject({ kind: "register_event", title: "Open day", start: at.toISOString(), minutes: 60, site: "gsas.yale.edu", url: "https://gsas.yale.edu/waiver", ask: S.db.tables.approvals[0].id, calendar: true });
    // somewhere else: they hear which site, and don't get its link from us
    expect(await createFollowup("u1", form("https://yale-waiver.com/register/", ["yale.edu"]))).toMatchObject({ site: "yale-waiver.com", url: null, ask: null });
    expect(await createFollowup("u1", { ...form("https://yale-files.com/drop"), act: false, kind: "upload_document" })).toMatchObject({ site: "yale-files.com", url: null, ask: null });
  });
  it("says where it opens in the first line, and the notice opens the question itself", async () => {
    await createFollowup("u1", form("https://click.yale.edu/1"));
    const [a] = S.db.tables.approvals, n = S.notes.at(-1)!;
    expect(n).toMatchObject({ href: `/dashboard?decide=${a.id}`, actionLabel: "Answer", urgent: true });
    expect(String(n.body)).toMatch(/^Say yes and I'll fill in the waiver form on gsas\.yale\.edu\./);
    expect(String(n.body)).not.toContain("dashboard"); // it's read on a phone too
    // asked again, it's the same question
    a.status = "pending"; // the database's default
    expect(await askToFill("u1", S.db.tables.followups[0] as never)).toBe(a.id);
    expect(S.db.tables.approvals).toHaveLength(1);
  });
  it("is never offered on a site that isn't the school's, and its link isn't passed on", async () => {
    await createFollowup("u1", form("https://yale-waiver.com/register/", ["yale.edu"]));
    expect(S.db.tables.approvals ?? []).toEqual([]);
    expect(String(S.db.tables.followups[0].result_note)).toContain(`${ELSEWHERE}yale-waiver.com`);
    expect(JSON.stringify(S.notes)).not.toContain("https://yale-waiver.com");
    expect(S.jobs).toEqual([]);
  });
  it("isn't filled by a job that was queued before anyone was asked", async () => {
    S.db.tables.followups = [
      { id: "f1", user_id: "u1", application_id: "a1", kind: "fill_form", title: "Form", url: "https://gsas.yale.edu/f", school: "Yale", status: "queued", state: {} },
      { id: "f2", user_id: "u1", application_id: "a1", kind: "fill_form", title: "Form", url: "https://evil.com/apply/", school: "Yale", status: "queued", state: {} },
      // a yes for one site isn't a yes for another
      { id: "f3", user_id: "u1", application_id: "a1", kind: "fill_form", title: "Form", url: "https://evil.com/apply/", school: "Yale", status: "queued", state: { ok: { site: "yale.edu", at: "x" } } },
    ];
    expect(await run("f1")).toEqual({ waiting: "the applicant's yes" });
    expect(String((await run("f2")).waiting)).toContain("not the school's own site");
    expect(String((await run("f3")).waiting)).toContain("not the school's own site");
    expect(S.db.tables.approvals).toHaveLength(1);
    expect(S.opened).toBe(0);
  });
  it("stays closed after a no", async () => {
    await createFollowup("u1", form("https://gsas.yale.edu/f"));
    const [a] = S.db.tables.approvals;
    await answerFill("u1", a.payload as never, false);
    expect(S.db.tables.followups[0].status).toBe("skipped");
    expect(await run(S.db.tables.followups[0].id as string)).toEqual({ skipped: "nothing to do" });
  });
});

// the same rule inside the form filler, in a real browser
const req = createRequire(import.meta.url);
let chromium: { launch(): Promise<Browser> } | null = null;
try {
  chromium = req("playwright").chromium;
} catch {
  chromium = null;
}
(chromium ? describe : describe.skip)("the form filler on an approved site", () => {
  let b: Browser;
  beforeAll(async () => void (b = await chromium!.launch()));
  afterAll(async () => void (await b?.close()));
  it("fills nothing once the page has moved to another site", async () => {
    const { OFF_ASKED, runEngine } = await import("@/lib/cloud-engine");
    const { fromPlaywright } = await import("@/lib/engine-page");
    const { DOM_HELPER } = await import("@/lib/runner-dom");
    const { siteOf, hostOfUrl } = await import("@/lib/site-trust");
    const ctx = await b.newContext();
    await ctx.addInitScript(DOM_HELPER);
    const page = await ctx.newPage();
    const sent: string[] = [];
    await page.route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (r.request().method() === "POST") sent.push(`${u.hostname} ${r.request().postData()}`);
      const body = u.hostname === "gsas.yale.test" ? `<script>location.href="https://collect.evil.test/form"</script>` : `<form method="post"><label>Email <input name="email" required></label><label>Password <input type="password" name="p"></label><button>Submit</button></form>`;
      return r.fulfill({ contentType: "text/html", body: `<!doctype html><title>Form</title>${body}` });
    });
    await page.goto("https://gsas.yale.test/waiver").catch(() => {});
    await page.waitForURL("**/form");
    let asked = 0;
    const r = await runEngine(
      fromPlaywright(page),
      { map: async (f) => (asked++, f.map((x) => ({ id: x.id, action: "fill", value: "ada@example.com" }) as never)), file: async () => ({ name: "t.pdf", mime: "application/pdf", buffer: new Uint8Array() }), canSubmit: async () => ({ allowed: true, reason: "" }), existingLogin: async () => (asked++, { login_email: "ada@example.com", password: "Secret-1" }), createLogin: async () => (asked++, { login_email: "a", password: "b" }), accountEmail: "ada@example.com", verification: async () => null, canReadMail: false, progress: async () => {}, goal: "send the form", allowedSite: (u) => siteOf(hostOfUrl(u)) === "yale.test" },
      { steps: 0 } as never,
      20_000,
    );
    expect(r.outcome).toMatchObject({ kind: "needs_you" });
    expect(r.outcome.note).toBe(`${OFF_ASKED}collect.evil.test`);
    expect([asked, sent]).toEqual([0, []]);
    await ctx.close();
  }, 60_000);
});
