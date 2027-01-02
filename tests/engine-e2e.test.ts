// the portal engine against small fake portals in a real chromium: the failure cases applicants hit
// (a bilingual term dropdown, "Create account" as a tab, a rejected password, an "Apply online" link on a
// brochure page). skipped when no local browser is available.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createRequire } from "node:module";
import type { Browser, Page } from "playwright-core";
import { runEngine } from "@/lib/cloud-engine";
import { type EngineDeps, type EngineState, type Login } from "@/lib/engine-types";
import { fromPlaywright } from "@/lib/engine-page";
import { DOM_HELPER } from "@/lib/runner-dom";
import { mapByRules, resolve, type Fill, type PageField } from "@/lib/runner-map";
import type { FillSheet } from "@/lib/fillsheet";

const req = createRequire(import.meta.url);
let chromium: { launch(): Promise<Browser> } | null = null;
try {
  chromium = req("playwright").chromium;
} catch {
  chromium = null;
}
const d = chromium ? describe : describe.skip;

const sheet: FillSheet = {
  application_id: "a",
  school: "Test University",
  program: "MSc Finance",
  portal_url: null,
  attested: true,
  fields: { first_name: "Ada", last_name: "Okafor", email: "ada@example.com", date_of_birth: "1990-05-14", entry_term: "fall-2027", entry_season: "Fall", entry_year: "2027", application_type: "Graduate", country: "Nigeria", level: "Master's" },
  essays: [],
  files: [],
  missing: [],
};

function deps(over: Partial<EngineDeps> = {}): EngineDeps & { logins: Login[]; notes: string[] } {
  const logins: Login[] = [];
  const notes: string[] = [];
  return {
    logins,
    notes,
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
    progress: async (n) => {
      notes.push(n);
    },
    ...over,
  };
}

// a tiny portal: routes answer by path; forms post back as GET so the fake server sees the values
type Routes = Record<string, (q: URLSearchParams) => string>;
async function portal(page: Page, routes: Routes) {
  await page.route("https://portal.test/**", (route) => {
    const u = new URL(route.request().url());
    const h = routes[u.pathname] as ((q: URLSearchParams) => string) | undefined;
    return route.fulfill({ status: h ? 200 : 404, contentType: "text/html", body: `<!doctype html><html><head><title>Portal</title></head><body>${h ? h(u.searchParams) : "not found"}</body></html>` });
  });
}

d("portal engine end to end", () => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await chromium!.launch();
  });
  afterAll(async () => {
    await browser?.close();
  });
  const fresh = (): EngineState => ({ steps: 0 });

  it("picks Fall 2027 from a bilingual 'Application type' list and moves on", async () => {
    const page = await browser.newPage();
    let got = "";
    await portal(page, {
      "/form": () => `<form action="/done"><h1>Program</h1><label for="t">Application type *</label>
        <select id="t" name="t" required><option value="">Select</option><option value="F27">Fall / Automne 2027</option><option value="W28">Winter / Hiver 2028</option></select>
        <label for="fn">First name *</label><input id="fn" name="fn" required>
        <button type="submit">Save and continue</button></form>`,
      "/done": (q) => ((got = `${q.get("t")}|${q.get("fn")}`), `<h1>Review</h1><p>Thank you for submitting your application.</p>`),
    });
    await page.goto("https://portal.test/form");
    const st = fresh();
    st.submitClicked = true;
    const r = await runEngine(fromPlaywright(page), deps(), st, 30_000);
    expect(got).toBe("F27|Ada");
    expect(r.outcome.kind).toBe("submitted");
    await page.close();
  }, 60_000);

  it("asks the applicant about a statement on AI, and never ticks it for them", async () => {
    const page = await browser.newPage();
    let sent = "";
    await portal(page, {
      "/form": () => `<form action="/done"><h1>Declaration</h1><label for="fn">First name *</label><input id="fn" name="fn" required>
        <input type="checkbox" id="c" name="c" value="y" required><label for="c">I certify that all information is true and complete</label>
        <input type="checkbox" id="ai" name="ai" value="y" required><label for="ai">I confirm that no artificial intelligence was used to write my statement</label>
        <button type="submit">Save and continue</button></form>`,
      "/done": (q) => ((sent = q.toString()), `<h1>Review</h1>`),
    });
    await page.goto("https://portal.test/form");
    const r = await runEngine(fromPlaywright(page), deps(), fresh(), 30_000);
    expect(sent).toBe("");
    expect(await page.isChecked("#c")).toBe(true);
    expect(await page.isChecked("#ai")).toBe(false);
    expect(r.outcome).toMatchObject({ kind: "needs_you", reason: "question" });
    expect(r.state.questions?.map((q) => q.label).join()).toContain("artificial intelligence");
    await page.close();
  }, 60_000);

  it("finds 'Create account' when it's a tab on the sign-in page", async () => {
    const page = await browser.newPage();
    let created = "";
    await portal(page, {
      "/login": () => `<div role="tablist"><div role="tab" tabindex="0" onclick="location.href='/register'">Create account</div><div role="tab" tabindex="0">Sign in</div></div>
        <form><label for="e">Email</label><input id="e" type="email"><label for="p">Password</label><input id="p" type="password"><button type="button">Sign in</button></form>`,
      "/register": () => `<form action="/made"><label for="fn">First name</label><input id="fn" name="fn"><label for="e">Email</label><input id="e" name="e" type="email">
        <label for="p1">Password</label><input id="p1" name="p1" type="password"><label for="p2">Confirm password</label><input id="p2" name="p2" type="password"><button type="submit">Create account</button></form>`,
      "/made": (q) => ((created = `${q.get("e")}|${q.get("p1") === q.get("p2")}`), `<h1>Check your email</h1><p>We've sent you an email. Check your inbox to verify your account.</p>`),
    });
    await page.goto("https://portal.test/login");
    const dp = deps({ canReadMail: false });
    const r = await runEngine(fromPlaywright(page), dp, fresh(), 30_000);
    expect(created).toBe("ada@example.com|true");
    expect(dp.logins).toHaveLength(1);
    expect(r.outcome.kind).toBe("needs_you"); // waits on the verification email (no gmail in this test)
    await page.close();
  }, 60_000);

  it("resets a rejected password through 'Forgot password' and signs in with the new one", async () => {
    const page = await browser.newPage();
    let current = "Portal-only-9Z"; // what the portal has; our vault has something else
    await portal(page, {
      "/login": (q) =>
        q.get("p") && q.get("p") !== current
          ? `<p class="error">Invalid email or password.</p><form action="/login"><label for="e">Email</label><input id="e" name="e" type="email"><label for="p">Password</label><input id="p" name="p" type="password"><button>Sign in</button></form><a href="/forgot">Forgot your password?</a>`
          : q.get("p") === current
            ? `<h1>Your applications</h1><p>Thank you for submitting your application.</p>`
            : `<form action="/login"><label for="e">Email</label><input id="e" name="e" type="email"><label for="p">Password</label><input id="p" name="p" type="password"><button>Sign in</button></form><a href="/forgot">Forgot your password?</a>`,
      "/forgot": () => `<form action="/sent"><label for="e">Email address</label><input id="e" name="e" type="email"><button>Send reset link</button></form>`,
      "/sent": () => `<p>If an account exists, we've sent a reset link.</p>`,
      "/reset": () => `<form action="/set"><label for="a">New password</label><input id="a" name="a" type="password"><label for="b">Confirm new password</label><input id="b" name="b" type="password"><button>Save password</button></form>`,
      "/set": (q) => ((current = q.get("a") ?? current), `<p>Password changed.</p><a href="/login">Sign in</a>`),
    });
    await page.goto("https://portal.test/login");
    const dp = deps({
      resetLink: async () => "https://portal.test/reset?token=abc",
      rotatePassword: async () => {
        const l = { login_email: "ada@example.com", password: "Rotated-2B!" };
        dp.logins.push(l);
        return l;
      },
    });
    dp.logins.push({ login_email: "ada@example.com", password: "Stale-1A!" });
    const st = fresh();
    st.signedIn = true; // it worked before; the portal changed it since
    st.submitClicked = true;
    let r = await runEngine(fromPlaywright(page), dp, st, 30_000);
    // the first run may stop to wait for the email; the next run picks it up
    for (let i = 0; i < 3 && r.outcome.kind === "wait"; i++) r = await runEngine(fromPlaywright(page), dp, r.state, 30_000);
    expect(current).toBe("Rotated-2B!");
    expect(r.outcome.kind).toBe("submitted");
    await page.close();
  }, 90_000);

  it("follows 'Apply online' from a program page to the application", async () => {
    const page = await browser.newPage();
    await portal(page, {
      "/course": () => `<nav><a href="/news">News</a><a href="/fees">Fees and funding</a></nav><h1>MSc Finance</h1><p>Entry requirements...</p><a href="https://portal.test/apply/start">Apply online &raquo;</a><a href="/events">Open days</a>`,
      "/apply/start": () => `<h1>Start your application</h1><form><label for="e">Email</label><input id="e" type="email"><label for="p">Password</label><input id="p" type="password"><button type="button">Log in</button></form>`,
    });
    await page.goto("https://portal.test/course");
    const dp = deps();
    dp.logins.push({ login_email: "ada@example.com", password: "x" });
    await runEngine(fromPlaywright(page), dp, fresh(), 8_000);
    expect(page.url()).toContain("/apply/start");
    await page.close();
  }, 60_000);

  it("asks the decide pass before asking the applicant", async () => {
    const page = await browser.newPage();
    let got = "";
    await portal(page, {
      "/q": () => `<form action="/next"><h1>About you</h1><label for="h">How did you hear about us? *</label><select id="h" name="h" required><option value="">Select</option><option>Friend</option><option>Internet search</option></select><button>Next</button></form>`,
      "/next": (q) => ((got = q.get("h") ?? ""), `<h1>Done</h1><p>Thank you for submitting your application.</p>`),
    });
    await page.goto("https://portal.test/q");
    const st = fresh();
    st.submitClicked = true;
    const r = await runEngine(fromPlaywright(page), deps({ decide: async (fields) => fields.map((f) => ({ id: f.id, action: "choose", option: "Internet search", source: "decide:none" }) as Fill) }), st, 30_000);
    expect(got).toBe("Internet search");
    expect(r.outcome.kind).toBe("submitted");
    await page.close();
  }, 60_000);
});

d("follow-up forms", () => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await chromium!.launch();
  });
  afterAll(async () => {
    await browser?.close();
  });
  it("registers for a webinar and recognises the confirmation", async () => {
    const page = await browser.newPage();
    let got = "";
    await portal(page, {
      "/webinar": () => `<h1>Graduate admissions webinar</h1><p>Nov 5, 12pm ET</p><form action="/thanks"><label for="a">First name *</label><input id="a" name="a" required><label for="b">Last name *</label><input id="b" name="b" required><label for="c">Email *</label><input id="c" name="c" type="email" required><button>Register</button></form>`,
      "/thanks": (q) => ((got = `${q.get("a")} ${q.get("b")} ${q.get("c")}`), `<h1>You're registered!</h1><p>A confirmation email is on its way.</p>`),
    });
    await page.goto("https://portal.test/webinar");
    const r = await runEngine(fromPlaywright(page), deps({ goal: "register for this event", finalButton: /^(register|rsvp|submit)\b/i, isDone: (s) => /you're registered/i.test(s.body) }), { steps: 0 }, 30_000);
    expect(got).toBe("Ada Okafor ada@example.com");
    expect(r.outcome.kind).toBe("submitted");
    await page.close();
  }, 60_000);
});

d("screenshot steps", () => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await chromium!.launch();
  });
  afterAll(async () => {
    await browser?.close();
  });
  it("works a custom dropdown the page structure can't explain, by numbered marks", async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await portal(page, {
      "/term": () => `<h1>Your intake</h1>
        <div role="combobox" id="cb" style="border:1px solid #999;padding:8px;width:240px">Choose term</div>
        <div id="list" role="listbox" style="display:none"><div role="option" data-v="W28">Winter / Hiver 2028</div><div role="option" data-v="F27">Fall / Automne 2027</div></div>
        <div id="next" style="display:none"><a href="#" id="go">Continue</a></div>
        <script>
          cb.onclick = () => { list.style.display = "block"; };
          for (const o of list.children) o.onclick = () => { cb.textContent = o.textContent; list.style.display = "none"; next.style.display = "block"; go.href = "/done?t=" + o.dataset.v; };
        </script>`,
      "/done": () => `<h1>Saved</h1>`,
    });
    await page.goto("https://portal.test/term");
    const seen: number[] = [];
    const r = await runEngine(
      fromPlaywright(page),
      deps({
        see: async (v) => {
          seen.push(v.marks.length);
          const opt = v.marks.find((m) => /fall/i.test(m.label) && m.type === "option");
          if (opt) return { action: "click", mark: opt.n, x: 0, y: 0, sheet_key: "", text: "", key: "", file: "", direction: "", note: "pick fall 2027" };
          const cont = v.marks.find((m) => /continue/i.test(m.label));
          if (cont) return { action: "done", mark: 0, x: 0, y: 0, sheet_key: "", text: "", key: "", file: "", direction: "", note: "" };
          const box = v.marks.find((m) => m.type === "combobox");
          return { action: "click", mark: box?.n ?? 0, x: 0, y: 0, sheet_key: "", text: "", key: "", file: "", direction: "", note: "open the list" };
        },
      }),
      { steps: 0 },
      20_000,
    );
    expect(seen.length).toBeGreaterThan(1);
    expect(page.url()).toContain("/done?t=F27");
    void r;
    await page.close();
  }, 60_000);
});

d("screenshot uploads", () => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await chromium!.launch();
  });
  afterAll(async () => {
    await browser?.close();
  });
  it("uploads a document through a styled button that opens the file picker", async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await portal(page, {
      "/docs": () => `<h1>Documents</h1><input type="file" id="f" style="display:none"><button type="button" id="b" onclick="f.click()">Upload your CV</button><p id="out"></p>
        <script>f.onchange = () => { out.textContent = "Uploaded: " + f.files[0].name; }</script>`,
    });
    await page.goto("https://portal.test/docs");
    let done = false;
    await runEngine(
      fromPlaywright(page),
      deps({
        files: () => ["cv"],
        file: async () => ({ name: "Ada-CV.pdf", mime: "application/pdf", buffer: new Uint8Array([37, 80, 68, 70]) }),
        see: async (v) => {
          if (done || (await page.textContent("#out"))) return { action: "done", mark: 0, x: 0, y: 0, sheet_key: "", text: "", key: "", file: "", direction: "", note: "" };
          done = true;
          const b = v.marks.find((m) => /upload/i.test(m.label));
          return { action: "upload", mark: b?.n ?? 0, x: 0, y: 0, sheet_key: "", text: "", key: "", file: "cv", direction: "", note: "" };
        },
      }),
      { steps: 0 },
      30_000,
    );
    await page.waitForFunction(() => !!document.querySelector("#out")?.textContent, undefined, { timeout: 5000 }).catch(() => null);
    expect(await page.textContent("#out")).toBe("Uploaded: Ada-CV.pdf");
    await page.close();
  }, 60_000);
});

d("portal engine: failures seen in production", () => {
  let browser: Browser;
  beforeAll(async () => {
    browser = await chromium!.launch();
  });
  afterAll(async () => {
    await browser?.close();
  });

  it("stays on a form page that mentions an emailed link instead of leaving it (stirling)", async () => {
    const page = await browser.newPage();
    let got = "";
    let followed = 0;
    await portal(page, {
      "/app": () => `<p>If you have already started an application you should have received an email containing a link to allow you to complete the form.</p>
        <form action="/done"><label for="fn">First name *</label><input id="fn" name="fn" required>
        <label for="ln">Last name *</label><input id="ln" name="ln" required>
        <label for="c">Country *</label><input id="c" name="c" required>
        <button type="submit">Save and continue</button></form>`,
      "/done": (q) => ((got = `${q.get("fn")}|${q.get("ln")}|${q.get("c")}`), `<h1>Review</h1><p>Thank you for submitting your application.</p>`),
      "/elsewhere": () => `<h1>Resume</h1>`,
    });
    await page.goto("https://portal.test/app");
    const st: EngineState = { steps: 0, submitClicked: true };
    const r = await runEngine(fromPlaywright(page), deps({ resumeLink: async () => ((followed += 1), "https://portal.test/elsewhere") }), st, 30_000);
    expect(followed).toBe(0);
    expect(got).toBe("Ada|Okafor|Nigeria");
    expect(r.outcome.kind).toBe("submitted");
    await page.close();
  }, 60_000);

  it("finds a form nested below hundreds of shadow roots (salesforce experience sites)", async () => {
    const page = await browser.newPage();
    let got = "";
    await portal(page, {
      "/sf": () => `<div id="host"></div><script>
        // 600 components, each in its own shadow root, before the one that holds the form
        let parent = document.getElementById("host");
        for (let i = 0; i < 600; i++) { const el = document.createElement("div"); parent.appendChild(el); const sr = el.attachShadow({ mode: "open" }); const inner = document.createElement("span"); inner.textContent = ""; sr.appendChild(inner); if (i % 50 === 49) { parent = inner; } }
        const last = document.createElement("div"); parent.appendChild(last);
        const sr = last.attachShadow({ mode: "open" });
        sr.innerHTML = '<form action="/sfdone"><label for="fn">First name *</label><input id="fn" name="fn" required><button type="submit">Save and continue</button></form>';
        sr.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); location.href = "/sfdone?fn=" + encodeURIComponent(sr.getElementById("fn").value); });
      </script>`,
      "/sfdone": (q) => ((got = q.get("fn") ?? ""), `<h1>Review</h1><p>Thank you for submitting your application.</p>`),
    });
    await page.goto("https://portal.test/sf");
    const st: EngineState = { steps: 0, submitClicked: true };
    const r = await runEngine(fromPlaywright(page), deps(), st, 30_000);
    expect(got).toBe("Ada");
    expect(r.outcome.kind).toBe("submitted");
    await page.close();
  }, 60_000);

  // lightning web components fake shadow dom: the page's own querySelectorAll is rewritten to hide what's inside
  // a component, though the elements are ordinary children (ut dallas's salesforce portal)
  const FAKE_SHADOW = `<script>
    const inside = (el) => { for (let p = el.parentElement; p; p = p.parentElement) if (p.hasAttribute("data-lwc")) return true; return false; };
    for (const proto of [Document.prototype, Element.prototype, DocumentFragment.prototype]) {
      const qsa = proto.querySelectorAll, qs = proto.querySelector;
      proto.querySelectorAll = function (s) { const r = [...qsa.call(this, s)].filter((e) => this instanceof Element && this.hasAttribute("data-lwc") ? true : !inside(e)); return r; };
      proto.querySelector = function (s) { return this.querySelectorAll(s)[0] || null; };
    }
  </script>`;

  it("sees fields and step buttons inside salesforce lightning components (ut dallas)", async () => {
    const page = await browser.newPage();
    let got = "";
    await portal(page, {
      "/gradapp": () => `${FAKE_SHADOW}<header><button>Home</button><button>Applications</button></header>
        <c-steps data-lwc><nav><a href="/profile">Profile You've not yet viewed this step.</a><a href="/edu">Education Information You've not yet viewed this step.</a></nav></c-steps>`,
      "/profile": () => `${FAKE_SHADOW}<header><button>Home</button></header>
        <c-form data-lwc><form action="/done"><label for="fn">First name *</label><input id="fn" name="fn" required>
        <fieldset><legend>Do you have a preferred first name?</legend><label><input type="radio" name="pf" value="y">Yes</label><label><input type="radio" name="pf" value="n">No</label></fieldset>
        <button type="submit">Save and continue</button></form></c-form>`,
      "/done": (q) => ((got = q.get("fn") ?? ""), `<h1>Review</h1><p>Thank you for submitting your application.</p>`),
    });
    await page.goto("https://portal.test/gradapp");
    await page.evaluate(DOM_HELPER);
    const labels = await page.evaluate(() => (window as unknown as { __am: { snapshot(): { buttons: { label: string }[] } } }).__am.snapshot().buttons.map((b) => b.label));
    expect(labels.some((l) => l.startsWith("Profile"))).toBe(true);
    await page.goto("https://portal.test/profile");
    await page.evaluate(DOM_HELPER);
    const fields = await page.evaluate(() => (window as unknown as { __am: { snapshot(): { fields: { label: string; type: string; options?: string[] }[] } } }).__am.snapshot().fields);
    expect(fields.map((f) => f.type)).toEqual(["text", "radio"]);
    expect(fields[1].options).toEqual(["Yes", "No"]);
    const st: EngineState = { steps: 0, submitClicked: true };
    const r = await runEngine(fromPlaywright(page), deps(), st, 30_000);
    expect(got).toBe("Ada");
    expect(r.outcome.kind).toBe("submitted");
    await page.close();
  }, 60_000);

  it("reads the sign-up page's message box and retries a taken username with a number (calgary eID)", async () => {
    const page = await browser.newPage();
    const tried: string[] = [];
    await page.exposeFunction("tryName", (n: string) => (tried.push(n), /\d/.test(n)));
    await portal(page, {
      "/register": () => `<h1>eID Account Registration</h1><div id="container_message"></div>
        <form id="f"><label for="u">Username</label><input id="u" name="username" value="ada.okafor" required>
        <label for="e">Email address</label><input id="e" name="emailaddress" type="email">
        <label for="p1">Password</label><input id="p1" name="newPassword" type="password" required>
        <label for="p2">Confirm Password</label><input id="p2" name="confirmPassword" type="password" required>
        <input type="submit" value="Create eID"></form>
        <script>document.getElementById("f").addEventListener("submit", async (e) => { e.preventDefault();
          if (await window.tryName(document.getElementById("u").value)) { location.href = "/welcome"; return; }
          document.getElementById("container_message").innerHTML = '<div class="message-container fade in error"><div class="message pull-left"><div>This eID is already taken. Please choose another.</div></div></div>';
          document.getElementById("p1").value = ""; document.getElementById("p2").value = ""; });</script>`,
      "/welcome": () => `<h1>Your eID was created</h1><p>Thank you for submitting your application.</p>`,
    });
    await page.goto("https://portal.test/register");
    const st: EngineState = { steps: 0, submitClicked: true };
    await runEngine(fromPlaywright(page), deps(), st, 40_000);
    expect(tried.length).toBeGreaterThanOrEqual(2);
    expect(tried[0]).not.toMatch(/\d/);
    expect(tried.at(-1)).toMatch(/2/);
    expect(page.url()).toContain("/welcome");
    await page.close();
  }, 60_000);

  it("starts again from the portal when the portal ends the session (manchester peoplesoft)", async () => {
    const page = await browser.newPage();
    let got = "";
    await portal(page, {
      "/psc/broken": () => `<a href="#">New Window</a> <a href="#">Personalize Page</a><p>An error has occurred that has stopped this transaction from continuing.</p>`,
      "/start": () => `<form action="/done"><label for="fn">First name *</label><input id="fn" name="fn" required><button type="submit">Save and continue</button></form>`,
      "/done": (q) => ((got = q.get("fn") ?? ""), `<h1>Review</h1><p>Thank you for submitting your application.</p>`),
    });
    await page.goto("https://portal.test/psc/broken");
    const st: EngineState = { steps: 0, submitClicked: true };
    const r = await runEngine(fromPlaywright(page), deps({ portalUrl: "https://portal.test/start" }), st, 30_000);
    expect(got).toBe("Ada");
    expect(r.outcome.kind).toBe("submitted");
    expect(st.restarts).toBe(1);
    await page.close();
  }, 60_000);

  it("goes back to the front page to create the account when a saved login was never valid (hec montréal)", async () => {
    const page = await browser.newPage();
    let created = false;
    await portal(page, {
      "/front": () => `<p>First connection? Click on Create account.</p><form action="/signin"><label for="u">User ID</label><input id="u" name="u"><label for="p">Password</label><input id="p" name="p" type="password">
        <input type="button" value="Create account" onclick="location.href='/register'"> <input type="submit" value="Sign in"></form>`,
      "/signin": () => `<p>Your HEC ID and/or Password are invalid.</p><form action="/signin"><label for="u">User ID</label><input id="u" name="u"><label for="p">Password</label><input id="p" name="p" type="password"><input type="submit" value="Sign in"></form>`,
      "/register": () => `<h1>Create your account</h1><form action="/made"><label for="e">Email</label><input id="e" name="e" type="email"><label for="p1">Password</label><input id="p1" name="p1" type="password"><label for="p2">Confirm password</label><input id="p2" name="p2" type="password"><input type="submit" value="Create account"></form>`,
      "/made": () => ((created = true), `<h1>Your account was created</h1><p>Thank you for submitting your application.</p>`),
    });
    await page.goto("https://portal.test/front");
    const st: EngineState = { steps: 0, submitClicked: true };
    const d = deps({ portalUrl: "https://portal.test/front" });
    d.logins.push({ login_email: "ada@example.com", password: "Pw-first-1A", status: "created" });
    await runEngine(fromPlaywright(page), d, st, 40_000);
    expect(created).toBe(true);
    expect(st.wentBackToCreate).toBe(true);
    await page.close();
  }, 60_000);

  it("opens slate's registration page when a saved login never worked (bu, auburn)", async () => {
    const page = await browser.newPage();
    let registered = "";
    await portal(page, {
      "/account/login": () => `<p>You have entered an invalid email address or password.</p><form action="/account/login"><label for="e">Email Address</label><input id="e" name="email" type="email"><label for="p">Password</label><input id="p" name="password" type="password"><button type="submit">Login</button><a href="/account/forgot">Forgot Your Password?</a></form>`,
      "/account/register": (q) => `<h1>Register</h1><p>${q.get("r") ?? ""}</p><form action="/made"><label for="e">Email Address</label><input id="e" name="email" type="email" required><label for="f">First Name</label><input id="f" name="first" required><label for="l">Last Name</label><input id="l" name="last" required><button type="submit">Continue</button></form>`,
      "/made": (q) => ((registered = q.get("email") ?? ""), `<h1>A temporary PIN has been sent to your email address.</h1><p>Thank you for submitting your application.</p>`),
    });
    await page.goto("https://portal.test/account/login?r=https%3a%2f%2fportal.test%2fapply%2f");
    const st: EngineState = { steps: 0, submitClicked: true };
    const d = deps();
    d.logins.push({ login_email: "ada@example.com", password: "Pw-first-1A", status: "created" });
    await runEngine(fromPlaywright(page), d, st, 40_000);
    expect(registered).toBe("ada@example.com");
    await page.close();
  }, 60_000);

  it("stops and waits when the AI is out of credit, instead of calling the page stuck", async () => {
    const page = await browser.newPage();
    await portal(page, { "/odd": () => `<h1>Application</h1><p>Choose a section to continue.</p><a href="#a">Section A</a>` });
    await page.goto("https://portal.test/odd");
    const credit = new Error('400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API."}}');
    const d = deps({ navigate: async () => { throw credit; }, see: async () => { throw credit; } });
    await expect(runEngine(fromPlaywright(page), d, { steps: 0 }, 30_000)).rejects.toThrow(/credit balance is too low/);
    await page.close();
  }, 60_000);

  it("never creates a second account when the saved login has failed before (hec montréal)", async () => {
    const page = await browser.newPage();
    let created = false;
    await portal(page, {
      "/front": () => `<p>First connection? Click on Create account.</p><form action="/signin"><label for="u">User ID</label><input id="u" name="u"><label for="p">Password</label><input id="p" name="p" type="password">
        <input type="button" value="Create account" onclick="location.href='/register'"> <input type="submit" value="Sign in"></form>`,
      "/signin": () => `<p>Your HEC ID and/or Password are invalid.</p><form action="/signin"><label for="u">User ID</label><input id="u" name="u"><label for="p">Password</label><input id="p" name="p" type="password"><input type="submit" value="Sign in"></form>`,
      "/register": () => ((created = true), `<h1>Create your account</h1>`),
    });
    await page.goto("https://portal.test/front");
    const st: EngineState = { steps: 0, submitClicked: true };
    const d = deps({ portalUrl: "https://portal.test/front" });
    d.logins.push({ login_email: "ada@example.com", password: "Pw-first-1A", status: "failed" });
    await runEngine(fromPlaywright(page), d, st, 40_000);
    expect(created).toBe(false);
    await page.close();
  }, 60_000);

  it("changes the password when the portal requires it, saving the new one first (hec montréal)", async () => {
    const page = await browser.newPage();
    let sent: Record<string, string> = {};
    await portal(page, {
      "/change": () => `<h1>Change password</h1><p>You must change your password before continuing.</p><form action="/home"><label for="u">User ID</label><input id="u" name="u"><label for="o">Current password</label><input id="o" name="o" type="password"><label for="n">New password</label><input id="n" name="n" type="password"><label for="c">Confirm new password</label><input id="c" name="c" type="password"><input type="submit" value="Change Password"></form>`,
      "/home": (q) => ((sent = Object.fromEntries(q)), `<h1>Welcome</h1><p>Thank you for submitting your application.</p>`),
    });
    await page.goto("https://portal.test/change");
    const st: EngineState = { steps: 0, submitClicked: true, signedIn: true };
    const d = deps();
    d.logins.push({ login_email: "samplename", password: "Issued-9Ab/7x", status: "created" });
    let rotated = "";
    d.rotatePassword = async () => ((rotated = "Fresh-Pw-12345!"), { login_email: "samplename", password: rotated, status: "created" });
    await runEngine(fromPlaywright(page), d, st, 30_000);
    expect(sent.u).toBe("samplename");
    expect(sent.o).toBe("Issued-9Ab/7x");
    expect(sent.n).toBe(rotated);
    expect(sent.c).toBe(rotated);
    await page.close();
  }, 60_000);

  it("chooses from a button dropdown whose list appears only when opened (ut dallas salesforce)", async () => {
    const page = await browser.newPage();
    let got = "";
    await portal(page, {
      "/addr": () => `${FAKE_SHADOW}<c-form data-lwc><form action="/done"><input type="hidden" name="country" id="hv">
        <label id="lbl">Mailing Address Country *</label>
        <button type="button" role="combobox" aria-haspopup="listbox" aria-labelledby="lbl" aria-controls="lst" aria-expanded="false" id="cb">Select an Option</button>
        <div id="lst" role="listbox"></div>
        <button type="submit">Save and continue</button></form></c-form>
        <script>
          const cb = document.getElementById("cb"), lst = document.getElementById("lst");
          cb.addEventListener("click", () => {
            lst.innerHTML = ["Ghana", "Nigeria", "Niger"].map((c) => '<div role="option" tabindex="-1">' + c + "</div>").join("");
            cb.setAttribute("aria-expanded", "true");
            for (const o of lst.children) o.addEventListener("click", () => { cb.textContent = o.textContent; document.getElementById("hv").value = o.textContent; lst.innerHTML = ""; });
          });
        </script>`,
      "/done": (q) => ((got = q.get("country") ?? ""), `<h1>Review</h1><p>Thank you for submitting your application.</p>`),
    });
    await page.goto("https://portal.test/addr");
    const st: EngineState = { steps: 0, submitClicked: true };
    await runEngine(fromPlaywright(page), deps(), st, 40_000);
    expect(got).toBe("Nigeria");
    await page.close();
  }, 60_000);

  it("opens Add Address before sending a sign-up (manchester peoplesoft)", async () => {
    const page = await browser.newPage();
    let address = "";
    let created = false;
    await portal(page, {
      "/register": () => `<h1>Create Application Account</h1><form action="/made"><label for="f">First Name *</label><input id="f" name="f" required>
        <label for="e">Email *</label><input id="e" name="e" type="email" required><label for="p1">Password *</label><input id="p1" name="p1" type="password" required>
        <label for="p2">Confirm Password *</label><input id="p2" name="p2" type="password" required>
        <p>Address *</p><a id="ADDR_LINK" href="/address"><img src="x.png" alt="Add Address"></a>
        <input type="submit" value="Submit"></form>`,
      "/address": () => `<h1>Home Address</h1><form action="/saved"><label for="a1">Address 1 *</label><input id="a1" name="a1" required><label for="c">City *</label><input id="c" name="c" required><input type="submit" value="OK"></form>`,
      "/saved": (q) => ((address = q.get("a1") ?? ""), `<script>location.href = "/register2"</script>`),
      "/register2": () => `<h1>Create Application Account</h1><form action="/made"><label for="f">First Name *</label><input id="f" name="f" required>
        <label for="e">Email *</label><input id="e" name="e" type="email" required><label for="p1">Password *</label><input id="p1" name="p1" type="password" required>
        <label for="p2">Confirm Password *</label><input id="p2" name="p2" type="password" required><p>Address: 1 Ada Way</p><input type="submit" value="Submit"></form>`,
      "/made": () => ((created = true), `<h1>Your account was created</h1><p>Thank you for submitting your application.</p>`),
    });
    await page.goto("https://portal.test/register");
    const st: EngineState = { steps: 0, submitClicked: true };
    const d = deps();
    d.map = async (fields: PageField[]) => fields.map((f) => /address 1/i.test(f.label) ? { id: f.id, action: "fill" as const, value: "1 Ada Way", source: "address_line1" } : /city/i.test(f.label) ? { id: f.id, action: "fill" as const, value: "Lagos", source: "city" } : /first/i.test(f.label) ? { id: f.id, action: "fill" as const, value: "Ada", source: "first_name" } : /email/i.test(f.label) ? { id: f.id, action: "fill" as const, value: "ada@example.com", source: "email" } : { id: f.id, action: "skip" as const, reason: "n/a" });
    await runEngine(fromPlaywright(page), d, st, 40_000);
    expect(address).toBe("1 Ada Way");
    expect(created).toBe(true);
    await page.close();
  }, 60_000);

  it("a list already on a real first option isn't empty; a placeholder is (manchester)", async () => {
    const page = await browser.newPage();
    await page.setContent(`<p>*Are you acting on behalf of applicants?</p><select id="a" required><option value="N">No</option><option value="Y">Yes</option></select>
      <label for="t">Title *</label><select id="t" required><option value="">Select...</option><option>Mr</option></select>`);
    await page.evaluate(DOM_HELPER);
    const empty = await page.evaluate(() => (window as unknown as { __am: { snapshot(): { fields: { label: string }[] } } }).__am.snapshot().fields.map((f) => f.label));
    expect(empty).toEqual(["Title *"]);
    await page.close();
  }, 30_000);

  it("reports a box the browser's own checks reject, and doesn't re-choose a shown answer (calgary, manchester)", async () => {
    const page = await browser.newPage();
    await page.setContent(`<form><label for="u">eID</label><input id="u" required pattern="^([A-Za-z0-9.]+(\\.[A-Za-z]+))$" title="Must be in the pattern first.last" value="samson.ogunfuwa2">
      <label for="e">Email</label><input id="e" type="email" required>
      <label for="s">On behalf?</label><select id="s"><option value="N">No</option><option value="Y">Yes</option></select></form>`);
    await page.evaluate(DOM_HELPER);
    const errors = await page.evaluate(() => (window as unknown as { __am: { snapshot(): { errors: string[] } } }).__am.snapshot().errors);
    expect(errors).toEqual(["eID: Must be in the pattern first.last"]);
    const changes = await page.evaluate(() => {
      let n = 0;
      document.getElementById("s")!.addEventListener("change", () => n++);
      const am = (window as unknown as { __am: { snapshot(): { allFields: { id: string; label: string }[] }; apply(f: unknown): boolean } }).__am;
      const id = am.snapshot().allFields.find((f) => /behalf/.test(f.label))!.id;
      const ok = am.apply({ id, action: "choose", option: "No" });
      return { ok, n };
    });
    expect(changes).toEqual({ ok: true, n: 0 });
    await page.close();
  }, 30_000);

  it("reports each answer it puts in, and holds before the next page until the applicant approves (chrome side panel)", async () => {
    const page = await browser.newPage();
    let reached = false;
    await portal(page, {
      "/form": () => `<form action="/next"><h1>Personal details</h1><label for="fn">First name *</label><input id="fn" name="fn" required>
        <label for="em">Email *</label><input id="em" name="em" type="email" required><button type="submit">Next</button></form>`,
      "/next": () => ((reached = true), `<h1>Thanks</h1>`),
    });
    await page.goto("https://portal.test/form");
    const filled: string[] = [];
    const asked: string[] = [];
    const d = deps({ onFilled: (f) => filled.push(`${f.label}=${f.value}`), beforeNext: async (p) => (asked.push(p.label), false) });
    const r = await runEngine(fromPlaywright(page), d, ({ steps: 0 } as EngineState), 30_000);
    expect(filled).toEqual(["First name *=Ada", "Email *=ada@example.com"]);
    expect(asked).toEqual(["Next"]);
    expect(reached).toBe(false);
    expect(r.outcome).toMatchObject({ kind: "needs_you", reason: "review" });
    // approved: the same page goes on (its boxes are already filled, and it still asks)
    const r2 = await runEngine(fromPlaywright(page), deps({ beforeNext: async (p) => (asked.push(p.label), true) }), r.state, 30_000);
    expect(asked).toEqual(["Next", "Next"]);
    expect(reached).toBe(true);
    void r2;
    await page.close();
  }, 60_000);

  it("hands the sign-in page to the applicant when they use their password manager", async () => {
    const page = await browser.newPage();
    let typed = false;
    await portal(page, {
      "/login": () => `<form action="/home"><h1>Sign in</h1><label for="u">Email</label><input id="u" name="u" type="email"><label for="p">Password</label><input id="p" name="p" type="password"><button type="submit">Sign in</button></form>`,
      "/home": () => ((typed = true), `<h1>Home</h1>`),
    });
    await page.goto("https://portal.test/login");
    const d = deps({ signInYourself: () => true });
    d.logins.push({ login_email: "ada@example.com", password: "Pw-saved-1A", status: "verified" });
    const r = await runEngine(fromPlaywright(page), d, ({ steps: 0 } as EngineState), 30_000);
    expect(r.outcome).toMatchObject({ kind: "needs_you", reason: "login" });
    expect(typed).toBe(false);
    expect(await page.inputValue("#p")).toBe("");
    await page.close();
  }, 60_000);

  it("types a date into a box that ignores values set by script (ut dallas lightning date)", async () => {
    const page = await browser.newPage();
    let got = "";
    await portal(page, {
      // the box keeps only what real key presses put in: a script-set value is wiped when it loses focus
      "/form": () => `<form action="/next"><label for="b">*Birthdate</label><input id="b" name="b" type="text" placeholder="Jun 11, 1993">
        <label for="fn">First name *</label><input id="fn" name="fn" required><button type="submit">Next</button></form>
        <script>const b=document.getElementById('b');let typed=false;b.addEventListener('keydown',e=>{if(e.isTrusted)typed=true});
        b.addEventListener('blur',()=>{if(!typed)b.value='';});document.querySelector('form').addEventListener('submit',e=>{if(!b.value){e.preventDefault();}});</script>`,
      "/next": (q) => ((got = q.get("b") ?? ""), `<h1>Thanks</h1><p>Thank you for submitting your application.</p>`),
    });
    await page.goto("https://portal.test/form");
    const r = await runEngine(fromPlaywright(page), deps({ hasValue: (l) => /birth|first/i.test(l) }), { steps: 0, submitClicked: true } as EngineState, 30_000);
    expect(got).not.toBe("");
    expect(r.state.questions ?? []).toEqual([]);
    await page.close();
  }, 60_000);

  it("signs in instead when the sign-up says the email has an account already (hec montréal)", async () => {
    const page = await browser.newPage();
    let signups = 0;
    await portal(page, {
      "/register": () => `<h1>New Account</h1><form action="/register2"><label for="e">Email *</label><input id="e" name="e" type="email" required>
        <label for="p">Password *</label><input id="p" name="p" type="password" required><label for="p2">Confirm password *</label><input id="p2" name="p2" type="password" required>
        <button type="submit">Create account</button></form><p>Already have an account? <a href="/login">Sign in</a></p>`,
      "/register2": () => ((signups += 1), `<h1>New Account</h1><p class="error">The email address ada@example.com is already assigned to user ID 25000282.</p>
        <form action="/register2"><label for="e">Email *</label><input id="e" name="e" type="email" required><label for="p">Password *</label><input id="p" name="p" type="password" required>
        <button type="submit">Create account</button></form><p><a href="/login">Sign in</a></p>`),
      "/login": () => `<h1>Sign in</h1><form action="/home"><label for="u">Email</label><input id="u" name="u" type="email"><label for="pw">Password</label><input id="pw" name="pw" type="password"><button type="submit">Sign in</button></form>`,
      "/home": () => `<h1>My applications</h1>`,
    });
    await page.goto("https://portal.test/register");
    const r = await runEngine(fromPlaywright(page), deps(), { steps: 0 } as EngineState, 30_000);
    void r;
    // one sign-up, then signed in with the login on file: never a second account
    expect(signups).toBe(1);
    expect(page.url()).toContain("/home");
    await page.close();
  }, 60_000);

  it("works a peoplesoft lookup: searches the profile's value and picks it (manchester country)", async () => {
    const page = await browser.newPage();
    let picked = "";
    await portal(page, {
      "/lookup": () => `<title>Look Up Country</title><h1>Look Up Country</h1><form action="/results"><label for="d">Description</label><input id="d" name="d" type="text">
        <button type="submit">Look Up</button><button type="button">Cancel</button></form>`,
      "/results": (q) => `<title>Look Up Country</title><h1>Look Up Country</h1><p>Search Results</p><a href="/pick?c=NGA">NGA</a> <a href="/pick?c=NGA">${q.get("d")}</a> <a href="/pick?c=NER">Niger</a>`,
      "/pick": (q) => ((picked = q.get("c") ?? ""), `<title>Registration</title><h1>Registration</h1><p>Thank you for submitting your application.</p>`),
    });
    await page.goto("https://portal.test/lookup");
    await runEngine(fromPlaywright(page), deps({ fillFromKey: (f, k) => resolve(f, k, sheet) }), { steps: 0, submitClicked: true } as EngineState, 30_000);
    expect(picked).toBe("NGA");
    await page.close();
  }, 60_000);

  it("names buttons that have no text from their picture or id (manchester peoplesoft)", async () => {
    const page = await browser.newPage();
    await page.setContent(`<form><label for="fn">First name</label><input id="fn"><button type="button" id="CIBAA_REG_WRK_SUBMIT_PB"></button><button type="button"><img alt="Next page" src="data:,"></button><button type="button" id="x1"></button></form>`);
    await page.evaluate(DOM_HELPER);
    const labels = await page.evaluate(() => (window as unknown as { __am: { snapshot(): { buttons: { label: string }[] } } }).__am.snapshot().buttons.map((b) => b.label));
    expect(labels).toContain("submit");
    expect(labels).toContain("Next page");
    expect(labels).toHaveLength(2);
    await page.close();
  }, 30_000);

  it("presses the button the page names when it won't move on (stirling 'Save Education')", async () => {
    const page = await browser.newPage();
    let saved = false;
    let done = false;
    await portal(page, {
      "/edu": (q) => {
        if (q.get("save") === "1") saved = true;
        if (q.get("go") === "1" && saved) return ((done = true), `<h1>Review</h1><p>Thank you for submitting your application.</p>`);
        return `<h1>My education</h1><p>Remember to "Save Education" below once you have completed this section.</p>
          <form action="/edu"><input type="hidden" name="go" value="1"><label for="fn">First name *</label><input id="fn" name="fn" required value="Ada"><button type="submit">Save and continue</button></form>
          <form action="/edu"><input type="hidden" name="save" value="1"><button type="submit">Save Education</button></form>`;
      },
    });
    await page.goto("https://portal.test/edu");
    const st: EngineState = { steps: 0, submitClicked: true };
    const r = await runEngine(fromPlaywright(page), deps(), st, 30_000);
    expect(saved).toBe(true);
    expect(done).toBe(true);
    expect(r.outcome.kind).toBe("submitted");
    await page.close();
  }, 60_000);

  it("answers sign-up security questions with the login's made-up answers (manchester)", async () => {
    const page = await browser.newPage();
    let got = "";
    await portal(page, {
      "/register": () => `<h1>Create your account</h1><p>Register as a new user. Already have an account? Sign in.</p><form action="/made">
        <label for="e">Email *</label><input id="e" name="e" type="email" required>
        <label for="p1">Password *</label><input id="p1" name="p1" type="password" required>
        <label for="p2">Confirm password *</label><input id="p2" name="p2" type="password" required>
        <label for="q2">*Question 2</label><select id="q2" name="q2"><option value=""></option><option>Your Pet's name</option><option>Your favourite city</option></select>
        <label for="a2">*Answer 2</label><input id="a2" name="a2" required>
        <label for="q3">*Question 3</label><select id="q3" name="q3"><option value=""></option><option>Your Pet's name</option><option>Your favourite city</option></select>
        <label for="a3">*Answer 3</label><input id="a3" name="a3" required>
        <button type="submit">Create account</button></form>`,
      "/made": (q) => ((got = [q.get("q2"), q.get("a2"), q.get("q3"), q.get("a3")].join("|")), `<h1>Account created</h1><p>Thank you for submitting your application.</p>`),
    });
    await page.goto("https://portal.test/register");
    const d0 = deps();
    const r = await runEngine(fromPlaywright(page), deps({ createLogin: async (email) => { const l = { login_email: email, password: "Pw-first-1A", answers: ["alpha1", "bravo2", "charl3"] }; d0.logins.push(l); return l; }, existingLogin: async () => d0.logins.at(-1) ?? null }), { steps: 0, submitClicked: true }, 30_000);
    expect(got).toBe("Your favourite city|bravo2|Your Pet's name|charl3");
    expect(r.outcome.kind).toBe("submitted");
    await page.close();
  }, 60_000);

  it("uploads each document through a choose-type, pick-file, Go area (stirling)", async () => {
    const page = await browser.newPage();
    const got: string[] = [];
    await page.route("https://portal.test/up", (route) => {
      const body = route.request().postData() ?? "";
      const t = (body.match(/name="dtype"\r\n\r\n([^\r]*)/) ?? [])[1];
      if (t) got.push(t);
      return route.fulfill({ status: 200, contentType: "text/html", body: docs() });
    });
    const docs = () => `<!doctype html><html><head><title>Portal</title></head><body><h1>6. My documents</h1><p>Uploaded: ${got.join(", ") || "none"}</p>
      <form action="/up" method="post" enctype="multipart/form-data"><label for="dt">Document type *</label><select id="dt" name="dtype" required><option value="">Select</option><option>CV</option><option>Transcript</option><option>Degree certificate</option><option>Passport</option></select>
      <label for="f">Upload document</label><input id="f" name="f" type="file"><button type="submit">Go</button></form></body></html>`;
    await page.route("https://portal.test/docs", (route) => route.fulfill({ status: 200, contentType: "text/html", body: docs() }));
    await page.goto("https://portal.test/docs");
    await runEngine(fromPlaywright(page), deps({ files: () => ["cv", "transcript", "degree_cert"] }), { steps: 0 }, 20_000);
    expect(got).toEqual(["CV", "Transcript", "Degree certificate"]);
    await page.close();
  }, 60_000);

  it("types the date again in the page's format after the page complains (manchester)", async () => {
    const page = await browser.newPage();
    let got = "";
    await portal(page, {
      "/dob": (q) => {
        const v = q.get("dob");
        if (v === "05/14/1990") return ((got = v), `<h1>Review</h1><p>Thank you for submitting your application.</p>`);
        const msg = v ? `<p>Message The system does not understand the date you entered. Example date: 12/31/2000</p>` : "";
        return `<h1>Your details</h1>${msg}<form action="/dob"><label for="d">Date of Birth *</label><input id="d" name="dob" required value="${v ?? ""}"><button type="submit">Save and continue</button></form>`;
      },
    });
    await page.goto("https://portal.test/dob");
    const r = await runEngine(fromPlaywright(page), deps(), { steps: 0, submitClicked: true }, 30_000);
    expect(got).toBe("05/14/1990");
    expect(r.outcome.kind).toBe("submitted");
    await page.close();
  }, 60_000);

  // an application went round the common app's news pages for three days (dec 2026)
  it("stops after three failed tries on pages that only lead to each other", async () => {
    const page = await browser.newPage();
    const loads: string[] = [];
    await portal(page, {
      "/": () => (loads.push("/"), `<h1>Our next chapter</h1><p>The challenge and the impact since 2020.</p><a href="/report">Read the impact report</a>`),
      "/report": () => (loads.push("/report"), `<h1>Impact report</h1><p>Our moonshot, in numbers.</p><a href="/">Our next chapter</a>`),
    });
    await page.goto("https://portal.test/");
    const asked: string[] = [];
    const d1 = deps({ navigate: async (x) => (asked.push(x.snapshot.title), { action: "click", target_id: x.snapshot.buttons[0].id, url: "", sheet_key: "", note: "" }) as never });
    const r = await runEngine(fromPlaywright(page), d1, { steps: 0 }, 60_000);
    expect(r.outcome).toMatchObject({ kind: "needs_you", reason: "stuck" });
    expect((r.outcome as { note: string }).note).toMatch(/three tries/);
    expect(loads.length).toBeLessThanOrEqual(9);
    await page.close();
  }, 60_000);

  it("walks a list of finished sections without calling it going round", async () => {
    const page = await browser.newPage();
    const opened: string[] = [];
    const section = (n: number) => () => (opened.push(`s${n}`), `<h1>Section ${n}</h1><form action="/hub"><label>Note ${n} <input name="note" value="done"></label><button>Save and continue</button></form>`);
    await portal(page, {
      "/hub": () => `<h1>Your application</h1><ul>${[1, 2, 3, 4, 5, 6].map((n) => `<li><a href="/s${n}">Section ${n}</a> <span>${opened.includes(`s${n}`) ? "Complete" : "Incomplete"}</span></li>`).join("")}</ul>${opened.length >= 6 ? '<a href="/done">Continue</a>' : ""}`,
      ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`/s${n}`, section(n)])),
      "/done": () => `<h1>Thank you</h1><p>Your application has been submitted. Your application number is 4471.</p>`,
    });
    await page.goto("https://portal.test/hub");
    const r = await runEngine(fromPlaywright(page), deps(), { steps: 0, signedIn: true, formPages: ["a"], submitClicked: true }, 90_000);
    expect(new Set(opened).size).toBe(6);
    expect((r.outcome as { note?: string }).note ?? "").not.toMatch(/three tries/);
    await page.close();
  }, 120_000);

  // the applicant made the account themselves, and the password doesn't match: never a second account
  it("signs in with the account the applicant made, and asks them when it's refused", async () => {
    const page = await browser.newPage();
    const seen: string[] = [];
    const form = (say = "") => `<h1>Sign in</h1><p>${say}</p><form action="/login"><label>Email <input type="email" name="email"></label><label>Password <input type="password" name="pw"></label><button>Sign in</button></form><a href="/new">Create an account</a>`;
    await portal(page, { "/": () => form(), "/login": () => (seen.push("login"), form("Invalid email or password.")), "/new": () => (seen.push("new"), "<h1>New account</h1>") });
    await page.goto("https://portal.test/");
    const d1 = deps({ canReadMail: false });
    d1.logins.push({ login_email: "ada@example.com", password: "Pw-given-1A", status: "created" });
    const r = await runEngine(fromPlaywright(page), d1, { steps: 0, accountAt: Date.now(), accountBy: "them", triedCreate: true }, 60_000);
    expect(r.outcome).toMatchObject({ kind: "needs_you", reason: "account" });
    expect(seen).toEqual(["login"]);
    await page.close();
  }, 60_000);

  it("never presses 'Start a new application' twice (ut dallas)", async () => {
    const page = await browser.newPage();
    let started = 0;
    await portal(page, {
      "/home": () => `<h1>Applicant portal</h1><a href="/new">Start a new Application</a><a href="/home">Applications</a>`,
      "/new": () => ((started += 1), `<h1>Applicant portal</h1><p>Your application was created.</p><a href="/new">Start a new Application</a><a href="/home">Applications</a>`),
    });
    await page.goto("https://portal.test/home");
    // a navigator that always wants to start a new application
    const nav = async (input: { snapshot: { buttons: { id: string; label: string }[] } }) => {
      const b = input.snapshot.buttons.find((x) => /start a new application/i.test(x.label));
      return b ? { action: "click" as const, target_id: b.id, note: "start" } : { action: "handoff" as const, note: "no" };
    };
    await runEngine(fromPlaywright(page), deps({ navigate: nav as unknown as EngineDeps["navigate"] }), { steps: 0 }, 20_000);
    expect(started).toBeLessThanOrEqual(1);
    await page.close();
  }, 60_000);
});

describe("dropdown answers from related keys", () => {
  it("answers 'Application type' with the term when its options are terms", () => {
    const f: PageField = { id: "t", label: "Application type", type: "select", options: ["Select", "Fall / Automne 2027", "Winter / Hiver 2028"] };
    expect(resolve(f, "application_type", sheet)).toMatchObject({ action: "choose", option: "Fall / Automne 2027" });
  });
});
