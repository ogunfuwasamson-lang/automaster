// no db and no network of its own: everything outside the page comes in through deps, so the same
// engine runs on vercel against browserbase and in tests against a local chromium.
import type { EngineFrame as Frame, EnginePage as Page } from "@/lib/engine-page";
import { keyForLabel } from "@/lib/fillsheet";
import { type EngineDeps, type Snapshot } from "@/lib/engine-types";
import { clean } from "@/lib/engine-words";

// reading the page in the browser, and the single acts on it: look, find, click, type

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// some portals (peoplesoft, older systems) put the form inside a frame: work in whichever frame holds it
const active = new WeakMap<Page, Frame>();
export const frameOf = (page: Page): Frame => active.get(page) ?? page.mainFrame();

async function snapFrame(f: Frame): Promise<Snapshot | null> {
  try {
    await f.helper();
    return await f.evaluate(() => (window as unknown as { __am: { snapshot(): Snapshot } }).__am.snapshot(), undefined);
  } catch {
    return null; // cross-origin ad frames and the like
  }
}

// a page mid-navigation has no document to read: wait for it to settle, then treat it as blank
async function snapMain(page: Page): Promise<Snapshot> {
  for (let i = 0; i < 3; i++) {
    const s = await snapFrame(page.mainFrame());
    if (s) return s;
    await page.waitForLoadState("domcontentloaded", { timeout: 10_000 }).catch(() => {});
    await sleep(800);
  }
  const url = await page.url();
  return { url, title: "", body: "", captcha: false, payment: false, confirmation: false, fingerprint: `blank:${url}`, fields: [], allFields: [], buttons: [] };
}

// the last alert-box messages per page, kept until the page moves on
export const recentDialogs = new WeakMap<Page, string[]>();
export async function snap(page: Page): Promise<Snapshot> {
  const main = await snapMain(page);
  let best: { f: Frame; s: Snapshot } = { f: page.mainFrame(), s: main };
  const score = (x: Snapshot) => x.allFields.length * 3 + x.buttons.length;
  let confirmation = main.confirmation;
  let captcha = main.captcha;
  for (const f of await page.frames()) {
    if (f.isMain || !f.url().startsWith("http")) continue;
    const s = await snapFrame(f);
    if (!s) continue;
    confirmation ||= s.confirmation;
    captcha ||= s.captcha;
    if ((s.allFields.length || s.buttons.length > main.buttons.length) && score(s) > score(best.s)) best = { f, s };
  }
  active.set(page, best.f);
  // a message in an alert box is the portal saying what's wrong: treat it as an error on the page
  const said = page.dialogs?.() ?? [];
  if (said.length) recentDialogs.set(page, said);
  const shown = recentDialogs.get(page) ?? [];
  // page-level signals (bot checks, confirmations) count from any frame
  return { ...best.s, captcha, confirmation, title: main.title || best.s.title, ...(shown.length ? { errors: [...(best.s.errors ?? []), ...shown], body: `${shown.join(" ")} ${best.s.body}` } : {}) };
}

// a peoplesoft lookup ("Look Up Country"): its own frame holds a search box and a Look Up button. type the profile's
// value for what's being looked up, search, and press the matching result. false when it can't
export async function lookUp(page: Page, deps: EngineDeps, title: string): Promise<boolean> {
  const what = title.replace(/^\s*look ?up\s*/i, "").trim();
  const key = keyForLabel(what) ?? keyForLabel(`${what} *`);
  if (!what || !key) return false;
  for (const f of await page.frames()) {
    const s = await snapFrame(f);
    if (!s) continue;
    const box = s.allFields.find((x) => x.type === "text" && /\b(description|descr|search|name)\b/i.test(`${x.label} ${x.name ?? ""}`));
    const go = s.buttons.find((b) => /^(look ?up|search|find)$/i.test(clean(b.label)));
    if (!box || !go) continue;
    const fill = await deps.fillFromKey!({ ...box, label: what }, key);
    if (!fill || fill.action !== "fill") return false;
    active.set(page, f);
    await fillText(page, box.id, fill.value);
    await click(page, go.id);
    await settle(page);
    const after = await snapFrame(f);
    const want = fill.value.toLowerCase().replace(/\s+/g, " ").trim();
    const label = (b: { label: string }) => clean(b.label).toLowerCase();
    const hit = after?.buttons.find((b) => label(b) === want) ?? after?.buttons.find((b) => label(b).startsWith(want) && label(b).length <= want.length + 20);
    if (!hit) return false;
    await click(page, hit.id);
    await settle(page);
    return true;
  }
  return false;
}

export async function click(page: Page, id: string) {
  const sel = `[data-am-id="${id}"]`;
  // "start your application" links often open a new tab: follow them here instead
  const href = await frameOf(page)
    .evaluate((q) => {
      const id = q.match(/data-am-id="([^"]+)"/)?.[1] ?? "";
      const a = ((window as unknown as { __am?: { byId?(i: string): Element | null } }).__am?.byId?.(id) ?? document.querySelector(q)) as HTMLAnchorElement | null;
      return a && a.tagName === "A" && a.target && a.target !== "_self" && /^https?:/.test(a.href) ? a.href : null;
    }, sel)
    .catch(() => null);
  if (href) {
    await page.goto(href, { timeout: 45_000 });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    await sleep(1200);
    return;
  }
  try {
    await Promise.all([page.waitForLoadState("domcontentloaded").catch(() => {}), frameOf(page).click(sel, { timeout: 8_000 })]);
  } catch {
    // something overlaps the button (peoplesoft's invisible layers, cookie bars): press it directly
    await frameOf(page).evaluate((i) => (((window as unknown as { __am?: { byId?(x: string): Element | null } }).__am?.byId?.(i) ?? document.querySelector(`[data-am-id="${i}"]`)) as HTMLElement | null)?.click(), id);
  }
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
  await sleep(1200);
}

// a box the page redrew away while typing (peoplesoft, salesforce re-render on every change) isn't a failed run:
// the next pass finds it again. anything else is still an error
export async function fillText(page: Page, id: string, value: string) {
  try {
    await frameOf(page).fill(`[data-am-id="${id}"]`, value, { timeout: 10_000 });
  } catch (e) {
    if (/detached|Timeout \d+ms exceeded|not attached|not visible/i.test(String((e as Error)?.message ?? e))) throw new Redrawn();
    throw e;
  }
}

export class Redrawn extends Error {
  constructor() {
    super("the page redrew the box while it was being filled");
  }
}

// an answer went back to the school's server: wait for what it sends, the form drawn again or a whole new page. ms: how
// long that may take to start
export async function reply(page: Page, ms: number) {
  await frameOf(page)
    .evaluate((n: number) => (window as unknown as { __am?: { reply?(n: number): Promise<boolean> } }).__am?.reply?.(n) ?? true, ms)
    .catch(() => {}); // the page went, and this with it
  await page.waitForLoadState("domcontentloaded").catch(() => {});
}

// wait until the page stops changing: no DOM changes for 700ms (5s at most). a form that posts back on every
// choice redraws itself a moment later, and typing before that is lost
export async function settle(page: Page) {
  await sleep(300);
  await frameOf(page)
    .evaluate(
      (max: number) =>
        new Promise<boolean>((done) => {
          let last = Date.now();
          const start = last;
          const mo = new MutationObserver(() => (last = Date.now()));
          mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
          const t = setInterval(() => {
            if (Date.now() - last > 700 || Date.now() - start > max) {
              clearInterval(t);
              mo.disconnect();
              done(true);
            }
          }, 100);
        }),
      5000,
    )
    .catch(() => {});
  await page.waitForLoadState("domcontentloaded").catch(() => {});
}
