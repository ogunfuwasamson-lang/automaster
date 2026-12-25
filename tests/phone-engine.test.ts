// the form engine as the phone apps run it (phone/src): one whole application on a made-up school's site, with a student
// who answers, types their passport number, passes the bot check, pays, and presses Submit. in the apps the page is a
// real iPhone or Android web view; here a chromium page stands in for it. skipped when no local browser is available
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import type { Browser, Page as PW } from "playwright-core";
import { DOM_HELPER } from "@/lib/runner-dom";
import type { Ask, PhoneApp, Reply, SecretBox, Show } from "../phone/src/app";
import { HANDS } from "../phone/src/hands";
import { mask, maskText } from "../phone/src/mask";
import { fromBase64, toBase64 } from "../phone/src/phone-page";
import { onlyTheirs, PRIVATE, type Run, runOnPhone, secretKind } from "../phone/src/run";
import { TinyURL } from "../phone/src/url";
import { CARD, ivyward, type Ivyward, OWN, PASSPORT, school, type School, SHEET } from "./phone-portal";

const req = createRequire(import.meta.url);
let chromium: { launch(): Promise<Browser> } | null = null;
try {
  chromium = req("playwright").chromium;
} catch {
  chromium = null;
}
const d = chromium ? describe : describe.skip;

describe("what the phone's JavaScript engine is missing", () => {
  it("reads addresses the way a browser does", () => {
    for (const u of ["https://apply.ox.ac.uk/a/b?x=1&y=a%20b#top", "http://127.0.0.1:3100/apply", "https://X.Example.COM", "https://a.test/p?q", "https://a.test:8443/?a=1&a=2", "https://a.test/caf%C3%A9?n=%C3%A9"]) {
      const a = new TinyURL(u);
      const b = new URL(u);
      expect([a.hostname, a.pathname, a.origin, a.protocol, a.hash, a.host], u).toEqual([b.hostname, b.pathname, b.origin, b.protocol, b.hash, b.host]);
      for (const k of ["x", "y", "a", "q", "n", "none"]) expect(a.searchParams.get(k), `${u} ${k}`).toBe(b.searchParams.get(k));
    }
    for (const [u, base] of [["/apply", "https://a.test/x/y"], ["next", "https://a.test/x/y?z"], ["?p=2", "https://a.test/x"], ["//b.test/z", "https://a.test"], ["../up", "https://a.test/a/b/c"]]) expect(new TinyURL(u, base).href, u).toBe(new URL(u, base).href);
    for (const bad of ["", "not an address", "/apply"]) expect(() => new TinyURL(bad)).toThrow();
  });
  it("turns bytes into text and back", () => {
    for (const n of [0, 1, 2, 3, 4, 255, 1000]) {
      const b = Uint8Array.from({ length: n }, (_, i) => (i * 37) % 256);
      expect(toBase64(b)).toBe(Buffer.from(b).toString("base64"));
      expect([...fromBase64(toBase64(b))]).toEqual([...b]);
    }
  });
  it("takes card and private numbers out of what's sent, and leaves ids and times alone", () => {
    expect(maskText(`Card ${CARD}, or 4242424242424242`)).toBe("Card •••• card, or •••• card");
    expect(maskText("Passport number B5001 7384 (b50017384)", [PASSPORT])).toBe("Passport number ••••• (•••••)");
    const same = { application: SHEET.application_id, since: 1797960874123, text: "Ref 7b0a3f52-0000-4000-8000-000000000001, +234 803 555 0142, 1797960874123, 2026-12-23" };
    expect(mask(same, [PASSPORT])).toEqual(same);
  });
  it("knows which numbers stay on the phone", () => {
    for (const l of ["Passport number", "Passport No.", "National ID number", "NIN", "Social Security Number", "ID card number", "Identity number"]) expect(PRIVATE.test(l), l).toBe(true);
    for (const l of ["Do you have a passport?", "Phone number", "Country of citizenship", "Student ID", "Passport expiry date", "Email address"]) expect(PRIVATE.test(l), l).toBe(false);
  });
  it("asks the student for the boxes agents leave alone, and knows what kind each is", () => {
    const f = (label: string, more = {}) => ({ label, type: "text", ...more });
    for (const l of ["Passport expiry date", "Country that issued your passport", "Signature", "Create a 4-digit PIN", "Reisepass gültig bis"]) expect(onlyTheirs(f(l)), l).toBe(true);
    // the vault, the payment page and the agents have these
    for (const l of ["Password", "Security question 1", "Name on card holder", "CVV", "Mot de passe", "Phone number", "Home address"]) expect(onlyTheirs(f(l)), l).toBe(false);
    expect(onlyTheirs({ label: "Passport copy", type: "file" })).toBe(false);
    expect([f("Passport number"), f("Passport expiry date"), f("Date of issue", { type: "date" }), f("Issuing country of passport", { type: "select", options: ["Ghana", "Nigeria"] }), f("Signature: type your name"), f("Place of issue of passport"), f("Passport expiry month", { type: "select", part: "month", options: ["01", "02"] })].map(secretKind))
      .toEqual(["number", "date", "date", "choice", "signature", "text", "date"]);
  });
});

// ---------- the app, played by a chromium page ----------
interface Student {
  shown: Show[];
  asked: Ask[];
  secrets: SecretBox[][];
  looks: number;
  presses: number;
  masked: number;
}
type Answers = (q: Ask, page: PW, run: () => Run) => Promise<Reply> | Reply;
function phoneOver(page: PW, server: Ivyward, answer: Answers, run: () => Run, more: Partial<PhoneApp> = {}): PhoneApp & Student {
  const held = new Map<string, { name: string; mime: string; bytes: Uint8Array }>();
  const frameOf = (id: string) => (id === "main" ? page.mainFrame() : page.frames()[Number(id.slice(1))]);
  const inFrame = (id: string, source: string, arg: unknown) => frameOf(id).evaluate(([s, a]) => (0, eval)(`(${s})`)(a ?? undefined), [source, arg] as [string, unknown]);
  const me: PhoneApp & Student = {
    shown: [], asked: [], secrets: [], looks: 0, presses: 0, masked: 0,
    frames: async () => page.frames().map((f, i) => ({ id: f === page.mainFrame() ? "main" : `f${i}`, url: f.url(), main: f === page.mainFrame() })),
    run: inFrame,
    helper: async (id) => void (await frameOf(id).evaluate(DOM_HELPER)),
    url: async () => page.url(),
    load: async (u, timeout) => void (await page.goto(u, { timeout }).catch(() => null)),
    wait: async (timeout, quiet) => {
      await page.waitForLoadState("load", { timeout }).catch(() => {});
      if (quiet) await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
    },
    back: async () => void (await page.goBack().catch(() => null)),
    shot: async () => (await page.screenshot({ type: "jpeg", quality: 60 })).toString("base64"),
    attach: async (frame, selector, handle, name, mime) => {
      const f = held.get(handle)!;
      await inFrame(frame, HANDS.files, { sel: selector, b64: toBase64(f.bytes), name, mime });
    },
    tapIn: async () => false,
    // what the app's own code does before anything leaves: the student's private numbers come out
    api: async (path, o) => {
      const body = mask(o?.body, [PASSPORT]);
      if (JSON.stringify(body) !== JSON.stringify(o?.body)) me.masked++;
      return server.api(path, o ? { ...o, body } : undefined);
    },
    fetchFile: async (path) => {
      const f = server.file(path);
      held.set(path, f);
      return { handle: path, name: f.name, mime: f.mime };
    },
    ask: async (q) => {
      me.asked.push(q);
      return answer(q, page, run);
    },
    secret: async (_host, boxes) => {
      me.secrets.push(boxes);
      const numbers = boxes.filter((b) => b.kind === "number");
      for (const b of numbers) {
        const sel = `[data-am-id="${b.id}"]`;
        await inFrame(b.frame, HANDS.fill, { sel, value: OWN.number });
        await inFrame(b.frame, HANDS.keep, sel);
      }
      return { filled: numbers.map((b) => b.id), say: boxes.filter((b) => b.kind !== "number").map((b) => ({ id: b.id, value: OWN[b.kind] })) };
    },
    press: async (t) => {
      const spot = (await inFrame(t.frame, HANDS.where, { sel: t.selector, x: t.x, y: t.y })) as { x: number; y: number; w: number; h: number };
      const seen = inFrame(t.frame, HANDS.pressed, { sel: t.selector, x: t.x, y: t.y }).catch(() => true);
      await page.mouse.click(spot.x + spot.w / 2, spot.y + spot.h / 2);
      me.presses++;
      return !!(await seen);
    },
    show: (e) => {
      if (e.kind === "look") me.looks++;
      else me.shown.push(structuredClone(e));
    },
    ...more,
  };
  return me;
}

const helpful: Answers = async (q, page) => {
  if (q.kind === "questions") return { yes: true, answers: q.items.map((i) => ({ id: i.id, answer: i.options.find((o) => /^no$/i.test(o)) ?? "No" })) };
  if (q.kind === "check") await page.click("#human");
  if (q.kind === "payment") {
    await page.fill("#cn", CARD);
    await page.click("#paynow");
  }
  return { yes: q.kind === "review" || q.kind === "page" };
};

d("a whole application on the phone", () => {
  let browser: Browser;
  let site: School;
  beforeAll(async () => {
    browser = await chromium!.launch();
  });
  afterAll(async () => browser?.close());

  async function apply(server: (s: School) => Ivyward, answer: Answers, o: { more?: (r: () => Run) => Partial<PhoneApp>; approval?: "page" | "end"; handBack?: boolean; during?: (r: Run, p: PW, app: Student) => void } = {}) {
    site = await school();
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
    const page = await ctx.newPage();
    const iv = server(site);
    const on: { run?: Run } = {};
    const app = phoneOver(page, iv, answer, () => on.run!, o.more?.(() => on.run!));
    page.on("dialog", (dlg) => {
      on.run?.said(dlg.message());
      void dlg.accept();
    });
    page.on("framenavigated", (f) => f === page.mainFrame() && on.run?.went(f.url()));
    const run = (on.run = runOnPhone(app, SHEET.application_id, { approval: o.approval ?? "end", handBack: o.handBack ?? false }));
    o.during?.(run, page, app);
    await run.done;
    const url = page.url();
    await ctx.close();
    await site.close();
    return { app, iv, url, end: app.shown.filter((e) => e.kind === "end").at(-1) as (Show & { kind: "end" }) | undefined };
  }

  it("goes from the programme page to the school's thank-you page", async () => {
    let run: Run | null = null;
    const { app, iv, url, end } = await apply((s) => ivyward(s), helpful, {
      during: (r, _p, a) => {
        run = r;
        // no inbox connected: the phone offers the emailed code, and the student taps it
        const t = setInterval(() => {
          if (a.shown.some((e) => e.kind === "code" && e.on)) {
            clearInterval(t);
            run!.code("417 203");
          }
        }, 200);
      },
    });
    expect(end?.how, JSON.stringify([end, iv.outcome, url, app.shown.filter((e) => e.kind === "phase").slice(-6), iv.sent.slice(-6).map((x) => [x.path, x.op, x.text.slice(0, 300)])])).toBe("sent");
    expect(site.submitted).toBe(true);
    // the school's own Submit was pressed once, by a person
    expect(site.submits).toEqual([{ trusted: true }]);
    expect(app.presses).toBe(1);
    expect(site.answers).toMatchObject({ given: "Ada", family: "Okafor", dob: "1994-03-14", citizenship: "Nigeria", passport: PASSPORT, institution: "University of Ibadan", degree: "Bachelor's degree", city: "Lagos", childcare: "No" });
    expect(site.files.map((f) => f.split(":")[0]).sort()).toEqual(["cv", "transcript"]);
    // each step only a person can take was asked for once, in order
    expect(app.asked.map((q) => q.kind)).toEqual(["questions", "check", "payment", "review"]);
    // the passport page, then the signature: numbers, dates and choices each asked for as what they are
    expect(app.secrets.map((b) => b.map((x) => [x.label, x.kind])), JSON.stringify(app.secrets).slice(0, 900)).toEqual([[["Passport number", "number"], ["Passport expiry date", "date"], ["Country that issued your passport", "choice"]], [["Electronic signature: type your full name", "signature"]]]);
    expect(site.answers).toMatchObject({ ped: "4", pem: "8", pey: "2031", issued: "Nigeria", signature: OWN.signature });
    // the passport and card numbers never left the phone, not even in the review page's text
    const out = iv.sent.map((x) => x.text).join("\n");
    expect(out).not.toContain(PASSPORT);
    expect(out).not.toContain(CARD);
    expect(app.masked).toBeGreaterThan(0);
    expect(JSON.stringify(app.shown)).not.toContain(PASSPORT);
    // the readable copy of the form has every page the agents filled
    const review = app.asked.find((q) => q.kind === "review") as Ask & { kind: "review" };
    const all = review.pages.flatMap((p) => p.boxes);
    expect(all.find((b) => /given name/i.test(b.label))?.value).toBe("Ada");
    expect(all.find((b) => /passport/i.test(b.label))).toMatchObject({ state: "yours", value: "" });
    // a paper is listed by its own file name, and a question without its answers in it
    expect(all.filter((b) => b.kind === "file").map((b) => b.value).sort()).toEqual(SHEET.files.filter((f) => /cv|transcript/.test(f.key)).map((f) => f.filename).sort());
    expect(all.find((b) => /childcare/i.test(b.label))?.label).toBe("Will you bring children who need childcare?");
    expect(app.looks).toBeGreaterThan(10);
  }, 120_000);

  it("reads the emailed code itself when the inbox is connected, and asks before each page if the student wants that", async () => {
    const { app, end } = await apply((s) => ivyward(s, { codeArrives: true }), helpful, { approval: "page" });
    expect(end?.how).toBe("sent");
    expect(app.shown.some((e) => e.kind === "code" && e.on)).toBe(false);
    expect(app.asked.filter((q) => q.kind === "page").length).toBeGreaterThanOrEqual(3);
  }, 120_000);

  it("gives the form back to the cloud once the student is signed in", async () => {
    const { iv, end } = await apply((s) => ivyward(s, { codeArrives: true, toCloud: true, start: { backToCloud: true } }), helpful, { handBack: true });
    expect(end?.how, JSON.stringify(iv.outcome)).toBe("cloud");
    expect(site.submitted).toBe(false);
  }, 120_000);

  it("stops the moment the student takes the page, learns what they changed, and carries on", async () => {
    let took = false;
    let still = false;
    const { iv, end } = await apply((s) => ivyward(s, { codeArrives: true }), helpful, {
      more: (run) => ({
        // when the citizenship box has been answered the student grabs the page and corrects their phone number
        show(e) {
          if (took || e.kind !== "box" || e.value !== "Nigeria") return;
          took = true;
          run().hold("mine");
        },
      }),
      during: (run, page) => {
        const t = setInterval(async () => {
          if (!took) return;
          clearInterval(t);
          const before = await page.inputValue("#a4");
          await new Promise((ok) => setTimeout(ok, 400)); // a quick fix: over before the agents have noticed
          still = (await page.inputValue("#a4")) === before; // nothing moves while it's theirs
          await page.fill("#a4", "+234 700 111 2222");
          run.carryOn();
        }, 100);
      },
    });
    expect([took, still]).toEqual([true, true]);
    expect(site.submitted, JSON.stringify([end, iv.outcome])).toBe(true);
    expect(site.answers.phone).toBe("+234 700 111 2222");
    expect(iv.sent.find((x) => x.op === "corrections")?.text).toContain("+234 700 111 2222");
  }, 120_000);

  it("sends nothing when the student doesn't press Submit, and can still submit next time", async () => {
    let tries = 0;
    const { iv, end } = await apply((s) => ivyward(s, { codeArrives: true }), helpful, {
      more: (run) => ({
        press: async () => {
          tries++;
          setTimeout(() => run().stop(), 300);
          return false;
        },
      }),
    });
    expect(tries).toBe(1);
    expect(site.submitted).toBe(false);
    expect(end?.how).toBe("stopped");
    const last = JSON.parse(iv.sent.filter((x) => x.op === "finish").at(-1)!.text) as { state: { submitClicked?: boolean }; outcome: { reason: string } };
    expect(last.state.submitClicked).toBe(false);
    expect(last.outcome.reason).toBe("phone"); // their turn, on their phone
  }, 120_000);

  it("keeps going when the phone's connection drops for a moment", async () => {
    const { iv, end } = await apply((s) => {
      const v = ivyward(s, { codeArrives: true });
      const real = v.api;
      let n = 0;
      v.api = (p, o) => {
        if (++n % 9 === 0) v.drop = 1;
        return real(p, o);
      };
      return v;
    }, helpful);
    expect(end?.how, JSON.stringify(iv.outcome)).toBe("sent");
  }, 180_000);
});

// the light on a button, and the press that ends it, on pages that don't keep still
d("the button they press themselves", () => {
  let browser: Browser;
  let page: PW;
  beforeAll(async () => {
    browser = await chromium!.launch();
    page = await browser.newPage({ viewport: { width: 390, height: 700 } });
  });
  afterAll(() => browser?.close());
  const on = (fn: keyof typeof HANDS, a: unknown) => page.evaluate(`(${HANDS[fn]})(${JSON.stringify(a)})`) as Promise<Record<string, unknown> & { x: number; y: number; h: number; words: string; typing: boolean }>;
  const put = (body: string) => page.setContent(`<body style="margin:0;font:16px sans-serif">${body}</body>`);

  it("is found again wherever the page has moved it to, even when only its place was known", async () => {
    await put('<div id="top" style="height:900px">Your application</div><button id="go">Submit application</button><div style="height:900px"></div>');
    const first = await on("where", { sel: "#go", scroll: true });
    expect(first.words).toBe("Submit application");
    // the page grows above it, and scrolls
    await page.evaluate("document.getElementById('top').style.height='1300px'; scrollTo(0, 1100)");
    const now = await on("where", { sel: ".gone", again: true, scroll: false });
    const real = await page.evaluate("document.getElementById('go').getBoundingClientRect().top");
    expect([now.words, Math.round(now.y)]).toEqual(["Submit application", Math.round(real as number)]);
    // it was only looked at: the page stays where they put it
    expect(await page.evaluate("scrollY")).toBe(1100);
  });

  it("leaves the light off while they're writing in another box", async () => {
    await put('<input id="name"><input type="checkbox" id="yes"><button id="go">Submit</button>');
    await page.focus("#name");
    expect((await on("where", { sel: "#go" })).typing).toBe(true);
    await page.focus("#yes");
    expect((await on("where", { sel: "#go" })).typing).toBe(false); // ticking a box isn't writing
    await page.focus("#go");
    expect((await on("where", { sel: "#go" })).typing).toBe(false);
  });

  it("counts a press on the button that took its place when the page drew itself again", async () => {
    for (const [label, counts] of [["Submit application", true], ["Save and exit", false]] as const) {
      await put('<div id="root"><button id="go" value="1" style="padding:20px">Submit application</button></div>');
      const seen = Promise.race([on("pressed", { sel: "#go" }), new Promise((r) => setTimeout(() => r("nothing"), 700))]);
      await page.evaluate(`document.getElementById('root').innerHTML = '<button class="new" value="1" style="padding:20px">${label}</button>'`);
      await page.click(".new");
      expect(await seen, label).toBe(counts ? true : "nothing");
    }
  });

  it("a script's own click is never theirs", async () => {
    await put('<button id="go">Submit</button>');
    const seen = Promise.race([on("pressed", { sel: "#go" }), new Promise((r) => setTimeout(() => r("nothing"), 500))]);
    await page.evaluate("document.getElementById('go').click()");
    expect(await seen).toBe("nothing");
  });
});
