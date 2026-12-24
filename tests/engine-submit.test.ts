// what the form engine takes for "submitted", "pay here" and "bot check", and what it does when the last check before
// Submit can't be made. small fake application sites in a real chromium (december 2026 review).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import type { Browser, Page } from "playwright-core";
import { runEngine } from "@/lib/cloud-engine";
import { asksForCode, asksForIdentity, confirmationNumber, couldBeSubmitted, handoffReason, saysAlreadySubmitted } from "@/lib/engine-words";
import { type EngineDeps, type EngineState, type Login } from "@/lib/engine-types";
import { fromPlaywright } from "@/lib/engine-page";
import { DOM_HELPER } from "@/lib/runner-dom";
import { mapByRules, type Fill, type PageField } from "@/lib/runner-map";
import type { FillSheet } from "@/lib/fillsheet";

const req = createRequire(import.meta.url);
let chromium: { launch(): Promise<Browser> } | null = null;
try {
  chromium = req("playwright").chromium;
} catch {
  chromium = null;
}
const d = chromium ? describe : describe.skip;

const sheet: FillSheet = { application_id: "a", school: "Test University", program: "MSc Finance", portal_url: null, attested: true, fields: { first_name: "Ada", last_name: "Okafor", email: "ada@example.com" }, essays: [], files: [], missing: [] };

function deps(over: Partial<EngineDeps> = {}): EngineDeps & { logins: Login[] } {
  const logins: Login[] = [];
  return {
    logins,
    map: async (fields: PageField[]) => {
      const { fills, unresolved } = mapByRules(fields, sheet);
      return [...fills, ...unresolved.map((f) => ({ id: f.id, action: "skip", reason: "not in your profile" }) as Fill)];
    },
    file: async () => ({ name: "x.pdf", mime: "application/pdf", buffer: new Uint8Array() }),
    canSubmit: async () => ({ allowed: true, reason: "ok" }),
    existingLogin: async () => logins.at(-1) ?? null,
    createLogin: async (email) => {
      const l = { login_email: email, password: "Pw-first-1A" };
      logins.push(l);
      return l;
    },
    accountEmail: "ada@example.com",
    verification: async () => null,
    canReadMail: true,
    progress: async () => {},
    ...over,
  };
}
type Routes = Record<string, (q: URLSearchParams) => string>;
async function site(page: Page, routes: Routes) {
  await page.route("https://portal.test/**", (route) => {
    const u = new URL(route.request().url());
    const h = routes[u.pathname] as ((q: URLSearchParams) => string) | undefined;
    return route.fulfill({ status: h ? 200 : 404, contentType: "text/html", body: `<!doctype html><html><head><title>Application</title></head><body>${h ? h(u.searchParams) : "not found"}</body></html>` });
  });
}

describe("the number a school gives an application", () => {
  it("is read from the page that says it's in", () => {
    expect(confirmationNumber("Thank you for applying. Your confirmation number is NF-27-04418. Keep it safe.")).toBe("NF-27-04418");
    expect(confirmationNumber("Application submitted. Application ID: 100238847 Submitted 21 December 2026")).toBe("100238847");
    expect(confirmationNumber("Your reference: MBA2027/00412. We'll write to you.")).toBe("MBA2027/00412");
    expect(confirmationNumber("Submission complete\nReference No. A7731X\nPrint this page")).toBe("A7731X");
  });
  it("is never a word, a date, a year, a time or a price", () => {
    for (const t of ["Your confirmation number will be emailed to you", "Application ID will follow", "Reference: 21/12/2026", "Application code 2027", "Thank you. Reference letters are due on 5 January", "Your application is complete. Fee paid: 75.00"]) expect(confirmationNumber(t)).toBeNull();
  });
});

describe("could a page saying 'submitted' be about this application", () => {
  it("only after its Submit, its payment page or its last check", () => {
    expect(couldBeSubmitted({})).toBe(false);
    expect(couldBeSubmitted({ signedIn: true, formPages: ["a"] })).toBe(false);
    expect(couldBeSubmitted({ submitClicked: true })).toBe(true);
    expect(couldBeSubmitted({ signedIn: true, paymentAt: 1 })).toBe(true);
    expect(couldBeSubmitted({ paymentAt: 1 })).toBe(false); // a page about cards, before the application was ever entered
    expect(couldBeSubmitted({ accountAt: 1, reviewHeld: "x" })).toBe(true);
  });
  it("reads 'already submitted' as a statement, not as advice", () => {
    expect(saysAlreadySubmitted("You have already submitted an application for this term.")).toBe(true);
    expect(saysAlreadySubmitted("If you have already submitted your application, log in to check its status.")).toBe(false);
    expect(saysAlreadySubmitted("Welcome. Applicants who have already submitted an application can sign in below.")).toBe(false);
  });
});

describe("why the navigator hands over", () => {
  it("an emailed code is waited for, an identity number is the applicant's, the rest is ours", () => {
    const code = "Imperial has emailed a verification code to you. Please open that inbox, copy the code into the Verification Code box and press Verify code.";
    expect(asksForCode(code)).toBe(true);
    expect(handoffReason(code)).toBe("verification");
    const id = "Please enter your passport or ID card number and upload a copy of your identity document in your own browser.";
    expect(asksForIdentity(id)).toBe(true);
    expect(handoffReason(id)).toBe("personal");
    expect(handoffReason("Please choose a password for the account.")).toBe("account");
    expect(handoffReason("The page has no way to go on.")).toBe("stuck");
  });
});

d("on the page", () => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await chromium!.launch();
  });
  afterAll(async () => {
    await browser?.close();
  });
  const read = async (html: string) => {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><body>${html}</body>`);
    await page.evaluate(DOM_HELPER);
    const s = await page.evaluate(() => (window as unknown as { __am: { snapshot(): { captcha: boolean; payment: boolean; confirmation: boolean } } }).__am.snapshot());
    await page.close();
    return s;
  };

  it("knows a submission from advice about one, and from an emailed code", async () => {
    expect((await read("<h1>Thank you</h1><p>Your application has been submitted.</p>")).confirmation).toBe(true);
    expect((await read("<p>Application No 12345. Your application has been submitted.</p>")).confirmation).toBe(true);
    expect((await read("<p>Once your application has been submitted you can't change it.</p>")).confirmation).toBe(false);
    expect((await read("<p>Application submitted: No</p>")).confirmation).toBe(false);
    expect((await read("<p>Enter the confirmation code we sent to your email.</p>")).confirmation).toBe(false);
  });

  it("knows a page to pay on from a page that mentions cards", async () => {
    expect((await read("<h1>Before you start</h1><p>The application fee can be paid by credit card at the end.</p><label>Name <input></label>")).payment).toBe(false);
    expect((await read("<h1>Payment</h1><p>Pay by credit card or bank transfer.</p>")).payment).toBe(true);
    expect((await read("<p>We take credit card.</p><button>Pay now</button>")).payment).toBe(true);
    expect((await read("<label>Card number <input></label><label>CVV <input></label>")).payment).toBe(true);
    expect((await read('<iframe src="https://js.stripe.com/v3/controller.html" style="width:1px;height:1px;border:0"></iframe><p>Personal details</p>')).payment).toBe(false);
  });

  it("stops for a bot check in view, not for an invisible one or one already done", async () => {
    const box = '<div class="g-recaptcha" data-sitekey="k" style="width:300px;height:78px"></div>';
    expect((await read(box)).captcha).toBe(true);
    expect((await read(`${box}<textarea name="g-recaptcha-response" style="display:none">${"x".repeat(60)}</textarea>`)).captcha).toBe(false);
    expect((await read('<div class="grecaptcha-badge" style="width:256px;height:60px"><iframe src="https://www.google.com/recaptcha/api2/anchor?size=invisible" style="width:256px;height:60px"></iframe></div>')).captcha).toBe(false);
    expect((await read('<button class="g-recaptcha" data-sitekey="k" style="width:200px;height:40px">Next</button>')).captcha).toBe(false);
  });

  it("never records a forgot-password form's thank-you as a submission (hkust)", async () => {
    const page = await browser.newPage();
    await site(page, {
      "/": () => `<h1>Forgot Password or Username</h1><form action="/sent"><label>Family name * <input name="a" required></label><label>Given names * <input name="b" required></label><label>Email * <input name="e" type="email" required></label><button>Submit</button></form>`,
      "/sent": () => `<h1>Request received</h1><p>Thank you for your application enquiry. Confirmation number 4471 is in your email.</p>`,
    });
    await page.goto("https://portal.test/");
    const r = await runEngine(fromPlaywright(page), deps({ reviewSubmit: async () => ({ ok: true, problems: [], wrongPage: "a password recovery form" }) }), { steps: 0, accountAt: 1 }, 20_000);
    expect(r.outcome.kind).not.toBe("submitted");
    expect(r.state.reachedSubmit).toBeFalsy();
    await page.close();
  }, 60_000);

  const lastPage = () => `<h1>Review</h1><p>MSc Finance</p><form action="/in"><button>Submit application</button></form>`;
  it("doesn't submit when the last page couldn't be checked: it comes back, then asks", async () => {
    let sent = 0;
    const page = await browser.newPage();
    await site(page, { "/": lastPage, "/in": () => ((sent += 1), "<p>Your application has been submitted.</p>") });
    const st: EngineState = { steps: 0, signedIn: true };
    for (let i = 0; i < 3; i++) {
      await page.goto("https://portal.test/");
      const r = await runEngine(fromPlaywright(page), deps({ reviewSubmit: async () => null }), st, 20_000);
      expect(r.outcome).toMatchObject({ kind: "wait" });
    }
    await page.goto("https://portal.test/");
    const r = await runEngine(fromPlaywright(page), deps({ reviewSubmit: async () => null }), st, 20_000);
    expect(r.outcome).toMatchObject({ kind: "needs_you", reason: "review" });
    expect(sent).toBe(0);
    // they've looked and chose to go on
    await page.goto("https://portal.test/");
    const done = await runEngine(fromPlaywright(page), deps({ reviewSubmit: async () => null }), st, 20_000);
    expect(done.outcome.kind).toBe("submitted");
    expect(sent).toBe(1);
    await page.close();
  }, 90_000);

  it("ends the run when the AI is down at the last check, instead of submitting unread", async () => {
    let sent = 0;
    const page = await browser.newPage();
    await site(page, { "/": lastPage, "/in": () => ((sent += 1), "in") });
    await page.goto("https://portal.test/");
    const down = async () => {
      throw new Error("AI is paused until 2026-12-22T09:00:00.000Z: the provider account needs attention (credit or key)");
    };
    await expect(runEngine(fromPlaywright(page), deps({ reviewSubmit: down }), { steps: 0, signedIn: true }, 20_000)).rejects.toThrow(/AI is paused/);
    expect(sent).toBe(0);
    await page.close();
  }, 60_000);

  it("waiting for a reset email isn't a page that won't move on", async () => {
    const page = await browser.newPage();
    await site(page, { "/reset": () => `<h1>Password reset</h1><p>We've sent a reset link.</p><form><label for="e">Email address *</label><input id="e" name="e" type="email" required><button>Send</button></form>` });
    const st: EngineState = { steps: 0, reset: { stage: "sent", at: Date.now(), tries: 1 } };
    const dp = deps({ resetLink: async () => null, rotatePassword: async () => ({ login_email: "ada@example.com", password: "x" }), existingLogin: async () => ({ login_email: "ada@example.com", password: "x" }) });
    for (let i = 0; i < 8; i++) {
      await page.goto("https://portal.test/reset");
      const r = await runEngine(fromPlaywright(page), dp, st, 15_000);
      expect(r.outcome, `look ${i + 1}`).toMatchObject({ kind: "wait" });
    }
    await page.close();
  }, 90_000);

  it("gets through a sign-up that checks the email address with a code first (imperial)", async () => {
    const page = await browser.newPage();
    let made = "";
    let asked = 0;
    await site(page, {
      "/": () => `<h1>Create your account</h1><form action="/made" id="f">
        <label for="em">Email Address *</label><input id="em" name="em" type="email" required>
        <button type="button" id="send" onclick="fetch('/code');document.getElementById('box').hidden=false;this.hidden=true">Send verification code</button>
        <div id="box" hidden><p>We have sent a code to your email.</p><label for="c">Verification Code</label><input id="c"><button type="button" onclick="if(document.getElementById('c').value==='481516'){document.getElementById('box').remove();document.getElementById('rest').hidden=false}">Verify code</button></div>
        <div id="rest" hidden><label for="p1">New Password *</label><input id="p1" name="p1" type="password" required><label for="p2">Confirm New Password *</label><input id="p2" name="p2" type="password" required>
        <label for="g">First name *</label><input id="g" name="g" required><button type="submit">Create</button></div></form>`,
      "/code": () => ((asked += 1), "ok"),
      "/made": (q) => ((made = `${q.get("em")}|${q.get("g")}|${q.get("p1") === q.get("p2")}`), "<h1>Check your email</h1><p>We've sent you an email. Check your inbox to verify your account.</p>"),
    });
    await page.goto("https://portal.test/");
    const dp = deps({ verification: async () => (asked ? { code: "481516", link: null } : null) });
    const r = await runEngine(fromPlaywright(page), dp, { steps: 0 }, 45_000);
    expect(made, JSON.stringify([r.outcome, r.state.navHistory, asked])).toBe("ada@example.com|Ada|true");
    expect(asked).toBe(1);
    expect(r.outcome.kind).not.toBe("failed");
    await page.close();
  }, 90_000);
});
