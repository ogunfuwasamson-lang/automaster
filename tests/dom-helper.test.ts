import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { DOM_HELPER } from "@/lib/runner-dom";
import { looksLikePortal } from "@/lib/portal-url";
import { sameOption } from "@/lib/same-answer";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { chromium } = require("playwright");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let browser: any;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
});

const PAGE = `<!doctype html><body>
<h1>Application</h1>
<sf-form></sf-form>
<div class="question"><label for="v">Have you ever held a VISA in the UK? *</label><textarea id="v" required></textarea><span class="error">Answer is required</span></div>
<div class="question"><label for="lang">First language</label><select id="lang"><option>Select</option><option>English / Anglais</option><option>Français</option></select></div>
<script>
  customElements.define('sf-form', class extends HTMLElement {
    connectedCallback() {
      const r = this.attachShadow({ mode: 'open' });
      r.innerHTML = '<label for="m">Mobile number</label><input id="m" required><button>Start a new Application</button>';
    }
  });
</script></body>`;

describe("reading portal pages", () => {
  it("sees fields and buttons inside web components, ignores error text as a label, and picks native dropdown options", async () => {
    const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
    await page.setContent(PAGE);
    await page.evaluate(DOM_HELPER);
    type Snap = { fields: { label: string; id: string }[]; buttons: { label: string }[] };
    const s: Snap = await page.evaluate(() => (window as unknown as { __am: { snapshot(): { fields: { label: string; id: string }[]; buttons: { label: string }[] } } }).__am.snapshot());
    expect(s.fields.map((f) => f.label)).toContain("Mobile number");
    expect(s.buttons.map((b) => b.label)).toContain("Start a new Application");
    const visa = s.fields.find((f) => /visa/i.test(f.label));
    expect(visa?.label).not.toMatch(/answer is required/i);
    // the playwright selector the engine uses reaches into the component
    const mobile = s.fields.find((f) => f.label === "Mobile number")!;
    await page.fill(`[data-am-id="${mobile.id}"]`, "8031234567");
    expect(await page.evaluate(() => (document.querySelector("sf-form")!.shadowRoot!.querySelector("#m") as HTMLInputElement).value)).toBe("8031234567");
    // native dropdown chosen by value, at the point a screenshot showed it
    const box = await page.locator("#lang").boundingBox();
    const choose = (v: string) => page.evaluate((p: { x: number; y: number; v: string }) => (window as unknown as { __am: { selectAt(x: number, y: number, v: string): unknown } }).__am.selectAt(p.x, p.y, p.v), { x: box.x + 5, y: box.y + 5, v });
    // near isn't enough on the page itself: it says what's there, and the answer is matched outside it (lib/same-answer)
    const near = (await choose("English")) as { chose?: string; options?: string[] };
    expect(near.chose).toBeUndefined();
    expect(sameOption("English", near.options ?? [])).toBe("English / Anglais");
    expect(await choose("English / Anglais")).toEqual({ chose: "English / Anglais" });
    await page.close();
  }, 20_000);
  it("leaves a list alone when the answer isn't on it, however near one comes", async () => {
    const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
    const list = async (names: string[]) => (await page.goto("about:blank"), page.setContent(`<!doctype html><body><ul role="listbox">${names.map((n) => `<li role="option">${n}</li>`).join("")}</ul>
      <select id="c"><option value="">Select a country</option>${names.map((n) => `<option>${n}</option>`).join("")}</select>
      <script>window.took = []; for (const o of document.querySelectorAll('[role=option]')) o.addEventListener('click', () => window.took.push(o.textContent))</script></body>`));
    type Am = { __am: { offered(): string[]; pickOption(t: string): string | null; selectAt(x: number, y: number, v: string): { chose?: string; options?: string[] } }; took: string[] };
    const took = () => page.evaluate(() => (window as unknown as Am).took);
    // the part of the list on screen has Niger, and Nigeria is further down or not there at all
    await list(["Nicaragua", "Niger", "Norway"]);
    await page.evaluate(DOM_HELPER);
    const there = await page.evaluate(() => (window as unknown as Am).__am.offered());
    expect(there).toEqual(["Nicaragua", "Niger", "Norway"]);
    expect(sameOption("Nigeria", there)).toBeNull();
    expect(await page.evaluate(() => (window as unknown as Am).__am.pickOption("Nigeria"))).toBeNull();
    expect(await took()).toEqual([]);
    const box = (await page.locator("#c").boundingBox())!;
    const native = await page.evaluate((p: { x: number; y: number }) => (window as unknown as Am).__am.selectAt(p.x, p.y, "Nigeria"), { x: box.x + 8, y: box.y + 8 });
    expect(native.chose).toBeUndefined();
    expect(sameOption("Nigeria", native.options ?? [])).toBeNull();
    expect(await page.evaluate(() => (document.querySelector("#c") as HTMLSelectElement).value)).toBe("");
    // and when both are there, it's the right one
    await list(["Niger", "Nigeria"]);
    await page.evaluate(DOM_HELPER);
    const both = await page.evaluate(() => (window as unknown as Am).__am.offered());
    expect(await page.evaluate((t: string) => (window as unknown as Am).__am.pickOption(t), sameOption("Nigeria", both)!)).toBe("Nigeria");
    expect(await took()).toEqual(["Nigeria"]);
    await page.close();
  }, 20_000);
  it("never takes an enquiry form for the application portal", () => {
    expect(looksLikePortal("https://simon.rochester.edu/request-information")).toBe(false);
    expect(looksLikePortal("https://rooms.le.ac.uk/student_portal/Account/Login")).toBe(false);
    expect(looksLikePortal("https://apply.simon.rochester.edu/apply/")).toBe(true);
  });
});

import { mapByRules } from "@/lib/runner-map";
describe("date of birth known only by field name", () => {
  it("fills day, month and year dropdowns labelled 'My details'", () => {
    const days = ["Day", ...Array.from({ length: 31 }, (_, i) => String(i + 1))];
    const months = ["Month", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const years = ["Year", "2001", "2000", "1999", "1994", "1990"];
    const sheet = { fields: { dob_day: "17", dob_month: "05", dob_year: "1994", date_of_birth: "1994-05-17" }, essays: [], files: [], answers: [] } as never;
    const { fills } = mapByRules(
      [
        { id: "d", label: "My details", name: "createdobday", type: "select", options: days },
        { id: "m", label: "My details", name: "createdobmonth", type: "select", options: months },
        { id: "y", label: "My details", name: "createdobyear", type: "select", options: years },
      ] as never,
      sheet,
    );
    expect(fills).toEqual(expect.arrayContaining([expect.objectContaining({ id: "d", option: "17" }), expect.objectContaining({ id: "m", option: "May" }), expect.objectContaining({ id: "y", option: "1994" })]));
  });
});

describe("a payment page", () => {
  it("is a card form, not an ID card number (hkust's forgot-password page)", async () => {
    const page = await browser.newPage();
    const pay = async (html: string) => {
      await page.setContent(`<!doctype html><body>${html}</body>`);
      await page.evaluate(DOM_HELPER);
      return page.evaluate(() => (window as unknown as { __am: { snapshot(): { payment: boolean } } }).__am.snapshot().payment);
    };
    expect(await pay(`<h1>Forgot Password or Username</h1><label for="h">Hong Kong I.D. Card Number, if any</label><input id="h">`)).toBe(false);
    expect(await pay(`<h1>Application fee</h1><div><label for="c">Card number</label><input id="c"></div><div><label for="v">CVV</label><input id="v"></div>`)).toBe(true);
    await page.close();
  }, 20_000);
});
