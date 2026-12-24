// the small slice of a browser the portal engine needs. the cloud runner backs it with playwright; the chrome
// extension backs it with chrome.scripting in the applicant's own browser. same engine, same decisions.
import type { FileChooser, Frame, Page } from "playwright-core";
import { DOM_HELPER } from "@/lib/runner-dom";

export interface EngineFile {
  name: string;
  mime: string;
  buffer: Uint8Array;
}

export interface EngineFrame {
  readonly isMain: boolean;
  url(): string;
  // install the in-page helper (window.__am) if it isn't there yet
  helper(): Promise<void>;
  // run a self-contained function in the frame (it is serialised: no closures)
  evaluate<R, A>(fn: (arg: A) => R, arg: A): Promise<R>;
  click(selector: string, opts: { timeout: number }): Promise<void>;
  fill(selector: string, value: string, opts: { timeout: number }): Promise<void>;
  press(selector: string, key: "Enter"): Promise<void>;
  setInputFiles(selector: string, file: EngineFile): Promise<void>;
  // type into a box with real key presses, then Tab out: for widgets that ignore a value set by script
  // (salesforce lightning's date box only commits what was typed)
  typeKeys?(selector: string, text: string): Promise<void>;
  // press something that opens the file picker, and give the picker this file. false when no picker came up
  uploadTo?(selector: string, file: EngineFile): Promise<boolean>;
  // a box that only believes real typing, on the applicant's own phone: they tap it, with the answer ready above the
  // keyboard. true once the box holds something
  byHand?(selector: string, text: string): Promise<boolean>;
}

export interface EnginePage {
  url(): string | Promise<string>;
  mainFrame(): EngineFrame;
  frames(): EngineFrame[] | Promise<EngineFrame[]>;
  goto(url: string, opts?: { timeout?: number }): Promise<unknown>;
  waitForLoadState(state: "domcontentloaded" | "networkidle", opts?: { timeout?: number }): Promise<void>;
  pressEnter(): Promise<void>;
  // eyes and hands, for pages the DOM can't explain (custom dropdowns, canvas widgets, odd layouts). optional:
  // the cloud browser has them; where they're missing the engine simply doesn't look at the screen.
  screenshot?(): Promise<Uint8Array>; // jpeg of the viewport, in css pixels
  mouseClick?(x: number, y: number): Promise<void>;
  typeText?(text: string): Promise<void>;
  pressKey?(key: string): Promise<void>;
  scrollBy?(dy: number, x?: number, y?: number): Promise<void>;
  doubleClick?(x: number, y: number): Promise<void>;
  hover?(x: number, y: number): Promise<void>;
  goBack?(): Promise<void>;
  // click something that opens a file picker (or a file box) and give it this file
  uploadAt?(x: number, y: number, file: EngineFile): Promise<boolean>;
  // messages the page showed in alert/confirm boxes since the last call (accepted, so the page carries on)
  dialogs?(): string[];
}

// a file dropped on part of a page, as if dragged there from the desktop. runs in the page: no outer names
export function dropOn(a: { sel: string; b64: string; name: string; mime: string }) {
  const id = a.sel.match(/data-am-id="([^"]+)"/)?.[1] ?? "";
  const el = (window as unknown as { __am?: { byId?(i: string): Element | null } }).__am?.byId?.(id) ?? document.querySelector(a.sel);
  if (!el) throw new Error("nowhere to drop the file");
  const bin = atob(a.b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const dt = new DataTransfer();
  dt.items.add(new File([bytes], a.name, { type: a.mime }));
  for (const t of ["dragenter", "dragover", "drop"]) el.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, composed: true, dataTransfer: dt }));
  return true;
}

const wrapped = new WeakMap<Frame, EngineFrame>();
function frame(f: Frame, page: Page): EngineFrame {
  const hit = wrapped.get(f);
  if (hit) return hit;
  const ef: EngineFrame = {
    get isMain() {
      return f === page.mainFrame();
    },
    url: () => f.url(),
    helper: async () => {
      await f.evaluate(DOM_HELPER);
    },
    evaluate: (fn, arg) => f.evaluate(fn as never, arg as never) as never,
    click: (sel, o) => f.click(sel, o),
    fill: (sel, v, o) => f.fill(sel, v, o),
    press: (sel, key) => f.press(sel, key),
    typeKeys: async (sel, text) => {
      const box = f.locator(sel);
      await box.click({ timeout: 8_000 });
      await box.fill("", { timeout: 8_000 });
      await box.pressSequentially(text, { delay: 25, timeout: 15_000 });
      await box.press("Tab");
    },
    setInputFiles: async (sel, file) => {
      const payload = { name: file.name, mimeType: file.mime, buffer: Buffer.from(file.buffer) };
      const isBox = await f.evaluate((q) => { const id = q.match(/data-am-id="([^"]+)"/)?.[1] ?? ""; const el = (window as unknown as { __am?: { byId?(i: string): Element | null } }).__am?.byId?.(id) ?? document.querySelector(q); return !el || (el instanceof HTMLInputElement && el.type === "file"); }, sel).catch(() => true);
      if (isBox) return f.setInputFiles(sel, payload);
      // not a file box: somewhere to drop one
      await f.evaluate(dropOn, { sel, b64: payload.buffer.toString("base64"), name: file.name, mime: file.mime });
    },
    uploadTo: async (sel, file) => {
      const caught = (page as unknown as { __amPickers?: FileChooser[] }).__amPickers ?? [];
      caught.splice(0, caught.length);
      await f.click(sel, { timeout: 4_000 });
      for (let i = 0; i < 20; i++) {
        const fc = caught.shift();
        if (fc) {
          await fc.setFiles({ name: file.name, mimeType: file.mime, buffer: Buffer.from(file.buffer) });
          return true;
        }
        await new Promise((r) => setTimeout(r, 150));
      }
      return false;
    },
  };
  wrapped.set(f, ef);
  return ef;
}

export function fromPlaywright(page: Page): EnginePage {
  // alert boxes ("The system does not understand the date you entered") carry the portal's error: keep the text
  const said: string[] = [];
  if (!(page as unknown as { __amDialogs?: boolean }).__amDialogs) {
    (page as unknown as { __amDialogs?: boolean }).__amDialogs = true;
    page.on("dialog", (d) => {
      said.push(d.message().slice(0, 300));
      d.accept().catch(() => {});
    });
  }
  // file pickers are caught from the start: switching the catch on is asynchronous, so waiting for a picker only
  // after deciding to click lost the race now and then, and the picker opened unseen
  const pickers: FileChooser[] = [];
  if (!(page as unknown as { __amPickers?: FileChooser[] }).__amPickers) {
    (page as unknown as { __amPickers?: FileChooser[] }).__amPickers = pickers;
    page.on("filechooser", (fc) => {
      pickers.push(fc);
    });
  }
  const caught = (page as unknown as { __amPickers: FileChooser[] }).__amPickers;
  return {
    dialogs: () => said.splice(0, said.length),
    url: () => page.url(),
    mainFrame: () => frame(page.mainFrame(), page),
    frames: () => page.frames().map((f) => frame(f, page)),
    goto: (url, o) => page.goto(url, { waitUntil: "domcontentloaded", timeout: o?.timeout ?? 45_000 }),
    waitForLoadState: async (state, o) => {
      await page.waitForLoadState(state, o);
    },
    pressEnter: () => page.keyboard.press("Enter"),
    screenshot: async () => new Uint8Array(await page.screenshot({ type: "jpeg", quality: 60, scale: "css", timeout: 10_000 })),
    mouseClick: async (x, y) => {
      await page.mouse.click(x, y);
    },
    typeText: (text) => page.keyboard.type(text, { delay: 25 }),
    pressKey: (key) => page.keyboard.press(key),
    scrollBy: async (dy, x, y) => {
      if (x !== undefined && y !== undefined) await page.mouse.move(x, y);
      await page.mouse.wheel(0, dy);
    },
    doubleClick: async (x, y) => {
      await page.mouse.dblclick(x, y);
    },
    hover: async (x, y) => {
      await page.mouse.move(x, y);
    },
    goBack: async () => {
      await page.goBack({ waitUntil: "domcontentloaded", timeout: 20_000 }).catch(() => null);
    },
    uploadAt: async (x, y, file) => {
      const payload = { name: file.name, mimeType: file.mime, buffer: Buffer.from(file.buffer) };
      // a file box under the pointer takes the file directly; anything else should open the picker when clicked
      const handle = await page.evaluateHandle(([px, py]) => {
        const el = document.elementFromPoint(px, py);
        const box = el?.closest("label")?.querySelector('input[type="file"]') ?? (el instanceof HTMLInputElement && el.type === "file" ? el : null) ?? el?.closest("div,section,form")?.querySelector('input[type="file"]');
        return box ?? null;
      }, [x, y] as const);
      const input = handle.asElement();
      if (input) {
        await (input as import("playwright-core").ElementHandle<HTMLInputElement>).setInputFiles(payload).catch(() => null);
        return true;
      }
      caught.splice(0, caught.length);
      await page.mouse.click(x, y);
      let fc: FileChooser | undefined;
      for (let i = 0; i < 30 && !fc; i++) {
        fc = caught.shift();
        if (!fc) await new Promise((r) => setTimeout(r, 200));
      }
      if (!fc) return false;
      await fc.setFiles(payload);
      return true;
    },
  };
}
