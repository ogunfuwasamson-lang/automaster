import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { SUBJECTS, awardsMessage, matchesMessage, newPerson, onTap, onText, originFor, siteLink, type Person, type Say } from "@/lib/telegram-flow";
import { REGIONS } from "@/lib/profile";
import { openScholarships } from "@/lib/open-scholarships";
import { isPublicPath } from "@/lib/public-paths";

const datas = (s?: Say) => (s?.buttons ?? []).flat().map((b) => b.data).filter(Boolean) as string[];
const tapNamed = (s: Say | undefined, text: string) => (s?.buttons ?? []).flat().find((b) => b.text === text)!.data!;
const match = { school: "Test University", program: "MSc Public Health", country: "United Kingdom", deadline: { date: "2027-01-15" }, funding: "fully funded option", awards: 2 };

describe("the Telegram bot's questions", () => {
  it("goes from an ad to matches in three answers", () => {
    const start = onText(null, "/start et_jobs_1");
    expect(start.person).toMatchObject({ source: "et_jobs_1", step: "level" });
    expect(start.say!.text).toContain("What do you want to study for?");
    const level = onTap(start.person, tapNamed(start.say, "Master's"));
    expect(level.person).toMatchObject({ level: "masters", step: "field" });
    const field = onTap(level.person, tapNamed(level.replace, "Public Health"));
    expect(field.person).toMatchObject({ fields: ["Public Health"], step: "where" });
    const uk = onTap(field.person, tapNamed(field.replace, "United Kingdom"));
    expect(uk.replace!.buttons.flat().map((b) => b.text)).toContain("✓ United Kingdom");
    const canada = onTap(uk.person, tapNamed(uk.replace, "Canada"));
    const go = onTap(canada.person, tapNamed(canada.replace, "Show my matches"));
    expect(go.find).toBe(true);
    expect(go.person).toMatchObject({ level: "masters", fields: ["Public Health"], source: "et_jobs_1", step: "done" });
    expect([...go.person.regions].sort()).toEqual(["canada", "uk"]);
  });

  it("understands everything typed at once, and asks only for what is missing", () => {
    const p = onText(null, "/start").person;
    const all = onText(p, "masters in public health in the UK");
    expect(all.find).toBe(true);
    expect(all.person).toMatchObject({ level: "masters", fields: ["Public Health"], regions: ["uk"] });
    const some = onText(p, "PhD in chemistry");
    expect(some.find).toBeUndefined();
    expect(some.person).toMatchObject({ level: "phd", fields: ["Chemistry"], step: "where" });
  });

  it("asks again, kindly, when the answer isn't one", () => {
    const p = onText(null, "/start").person;
    expect(onText(p, "hello").say!.text).toContain("What do you want to study for?");
    const field: Person = { ...p, level: "masters", step: "field" };
    expect(onText(field, "hi").say!.text).toContain("Which subject?");
    const where: Person = { ...field, fields: ["Law"], step: "where" };
    expect(onText(where, "not sure").say!.text).toContain("Where would you like to study?");
    expect(onTap(where, "go:0")).toMatchObject({ toast: "Tap at least one place first." });
  });

  it("keeps the first ad's credit, and starts clean after /start", () => {
    const p: Person = { source: "first", level: "phd", fields: ["Law"], regions: ["us"], step: "done" };
    expect(onText(p, "/start second").person).toEqual({ ...newPerson("first") });
    expect(onText(null, "/start <script>").person.source).toBeNull();
  });

  it("changes one answer at a time after the matches", () => {
    const p: Person = { source: null, level: "masters", fields: ["Law"], regions: ["uk"], step: "done" };
    const t = onText(p, "in Canada");
    expect(t.find).toBe(true);
    expect(t.person).toMatchObject({ level: "masters", fields: ["Law"], regions: ["canada"] });
    expect(onText(p, "thanks!").say!.text).toContain("/match");
  });

  it("survives an old button, or one made up", () => {
    for (const d of ["r:3:1", "go:3"]) expect(onTap(null, d).say!.text).toContain("What do you want to study for?");
    for (const d of ["l:nope", "f:99", "f:", "zzz", ""]) expect(onTap(null, d)).toEqual({ person: newPerson() });
    const p: Person = { ...newPerson(), level: "masters", fields: ["Law"], step: "where" };
    expect(onTap(p, "r:99999:4").person.regions).toEqual([]);
    expect(onTap(p, "go:511").person.regions).toHaveLength(Object.keys(REGIONS).length);
  });

  it("/stop deletes, and says so", () => {
    const t = onText({ ...newPerson(), level: "phd" }, "/stop");
    expect(t.forget).toBe(true);
    expect(t.say!.text).toContain("deleted");
  });
});

describe("what the Telegram bot says", () => {
  const p: Person = { source: "et_1", level: "masters", fields: ["R&D <b>"], regions: ["uk"], step: "done" };

  it("shows the programme, its date and its funding, and escapes what people and schools wrote", () => {
    const s = matchesMessage(p, [{ ...match, program: "Arts & <Design>" }]);
    expect(s.text).toContain("Arts &amp; &lt;Design&gt;");
    expect(s.text).toContain("R&amp;D &lt;b&gt;");
    expect(s.text).toContain("Closes 15 January 2027. Fully funded option. 2 scholarships on file.");
    expect(matchesMessage(p, [{ ...match, deadline: null }]).text).toContain("Deadline being checked");
  });

  it("carries the answers and the ad into sign-up", () => {
    const u = new URL(matchesMessage({ ...p, fields: ["Public Health"] }, [match]).buttons[0][0].url!);
    expect(u.pathname).toBe("/login");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ mode: "signup", utm_source: "telegram", utm_medium: "bot", utm_campaign: "et_1" });
    const next = new URL(u.searchParams.get("next")!, "https://x.test");
    expect(next.pathname).toBe("/onboarding");
    expect(next.searchParams.get("fields")).toBe("Public Health");
    expect(next.searchParams.get("regions")).toBe("uk");
    expect(new URL(siteLink("/match", { source: null })).searchParams.get("utm_campaign")).toBe("bot");
  });

  it("never promises an admission, and says who signs", () => {
    const s = matchesMessage(p, [match]).text;
    expect(s).toContain("You check and sign before anything is sent.");
    expect(s).not.toMatch(/guarantee|we apply for you|get admitted/i);
  });

  it("lists the scholarships a passport opens, by country or nationality", () => {
    expect(originFor("ethiopian")!.name).toBe("Ethiopia");
    expect(originFor(" The Gambia ")!.name).toBe("The Gambia");
    const s = awardsMessage(p, "Ethiopia", openScholarships("Ethiopia", []));
    expect(s.text).toContain("Ethiopian students");
    expect(s.text).toContain("https://tryivyward.com/scholarships/");
    expect(awardsMessage(p, "Atlantis <i>", []).text).toContain("Atlantis &lt;i&gt;");
  });

  it("is for everyone: a country with no list of its own still gets the awards that take any nationality", () => {
    const s = awardsMessage(p, "Mongolia", []).text;
    for (const name of ["Clarendon", "Erasmus Mundus", "Gates Cambridge"]) expect(s).toContain(name);
    expect(s).not.toContain("Commonwealth");
    expect(onText(p, "/scholarships").say!.text).not.toContain("Ethiopia");
    for (const c of ["Nigeria", "India", "Brazil"]) expect(originFor(c)).toBeTruthy();
  });

  it("stays inside Telegram's limits: 64 bytes in a button, 4,096 characters in a message", () => {
    const places: Person = { ...newPerson(), level: "undergraduate", fields: ["Law"], step: "where" };
    const says = [onText(null, "/start").say, onTap(newPerson(), "l:undergraduate").replace, onTap(places, "r:511:8").replace, onText(p, "/help").say, onText(p, "/scholarships").say];
    for (const d of says.flatMap((s) => datas(s))) expect(Buffer.byteLength(d)).toBeLessThanOrEqual(64);
    const long = matchesMessage({ ...p, fields: Array(4).fill("x".repeat(40)) }, Array(6).fill({ ...match, program: "&".repeat(300), school: "&".repeat(300) }));
    // Telegram counts what people read: the tags gone, and each escaped sign as one
    expect(long.text.replace(/<[^>]+>/g, "").replace(/&(amp|lt|gt|quot);/g, "x").length).toBeLessThan(4096);
    expect(SUBJECTS.length).toBeLessThanOrEqual(10); // f:<one digit>
  });
});

describe("only Telegram is listened to", () => {
  beforeEach(() => vi.stubEnv("TELEGRAM_BOT_TOKEN", "123456:abcdefghijklmnopqrstuvwxyz"));
  afterEach(() => vi.unstubAllEnvs());

  it("checks the word Telegram sends back", async () => {
    const { fromTelegram, telegramReady } = await import("@/lib/telegram");
    const word = createHmac("sha256", "123456:abcdefghijklmnopqrstuvwxyz").update("ivyward telegram webhook").digest("base64url");
    expect(word).toMatch(/^[\w-]{1,256}$/); // the letters Telegram allows
    expect(fromTelegram(word)).toBe(true);
    for (const bad of [null, "", "x", word.slice(1), `${word}a`]) expect(fromTelegram(bad)).toBe(false);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    expect(telegramReady()).toBe(false);
    expect(fromTelegram(word)).toBe(false);
  });

  it("says on its page what Ivyward does, inside Telegram's limits", async () => {
    const { ABOUT, DESCRIPTION } = await import("@/lib/telegram");
    expect(ABOUT.length).toBeLessThanOrEqual(120);
    expect(DESCRIPTION.length).toBeLessThanOrEqual(512);
    for (const s of [ABOUT, DESCRIPTION, onText(null, "/start").say!.text, onText(null, "/help").say!.text]) expect(s).toContain("from your first application to your first day in school");
  });

  it("fills in each part of the bot's page by itself, and says when the token is wrong", async () => {
    const { ABOUT, DESCRIPTION, keepTelegram } = await import("@/lib/telegram");
    const said: string[] = [];
    // the description was typed in @BotFather already; the "about" text and the commands weren't
    const has: Record<string, unknown> = { getMyDescription: { description: DESCRIPTION }, getMyShortDescription: { short_description: "" }, getMyCommands: [] };
    vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
      const method = url.split("/").pop()!;
      said.push(method);
      if (method === "setMyShortDescription") expect(JSON.parse(init.body)).toEqual({ short_description: ABOUT });
      return { json: async () => ({ ok: true, result: has[method] ?? true }) };
    });
    expect(await keepTelegram()).toBe(true);
    expect(said).toContain("setWebhook");
    expect(said.filter((m) => /^setMy/.test(m)).sort()).toEqual(["setMyCommands", "setMyShortDescription"]);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "Use this token: 123");
    await expect(keepTelegram()).rejects.toThrow(/doesn't look like a token/);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    expect(await keepTelegram()).toBe(false);
    vi.unstubAllGlobals();
  });

  it("answers without a sign-in", () => {
    expect(isPublicPath("/api/telegram/webhook")).toBe(true);
    expect(isPublicPath("/api/telegram")).toBe(false);
  });
});
