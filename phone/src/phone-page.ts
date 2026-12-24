// the engine's browser when it runs inside the Ivyward app: the school's site in the app's own web view. the same
// engine and the same hands as the Chrome extension, so a form that works there works here
import type { EngineFile, EngineFrame, EnginePage } from "@/lib/engine-page";
import { catchPicker, pageClick, pageEnter, pageFill, pageFiles, pickerCaught, ptClick, ptKey, ptScroll, ptType } from "../../extension/src/chrome-page";
import type { PhoneHost } from "./host";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function toBase64(b: Uint8Array) {
  let s = "";
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < b.length ? B64[n & 63] : "=");
  }
  return s;
}
export function fromBase64(s: string) {
  const t = s.replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((t.length * 3) / 4));
  let n = 0;
  let bits = 0;
  let k = 0;
  for (let i = 0; i < t.length; i++) {
    n = (n << 6) | B64.indexOf(t[i]);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[k++] = (n >> bits) & 255;
      n &= (1 << bits) - 1;
    }
  }
  return out;
}

// --- in-page helpers (each is sent to the page as text: no outer names) ---
const FILE_BOX = "data-am-file";
// the file box at, or beside, a point on the screen: marked, so the file can be put in it
function markBoxAt(a: { x: number; y: number; mark: string }) {
  document.querySelectorAll(`[${a.mark}]`).forEach((e) => e.removeAttribute(a.mark));
  const el = document.elementFromPoint(a.x, a.y);
  const label = el?.closest("label") as HTMLLabelElement | null | undefined;
  const box = (el instanceof HTMLInputElement ? el : null) ?? label?.querySelector("input[type=file]") ?? label?.control ?? el?.closest("div,section,form")?.querySelector("input[type=file]");
  if (!(box instanceof HTMLInputElement) || box.type !== "file") return false;
  box.setAttribute(a.mark, "1");
  return true;
}

// a file the app holds: its bytes never pass through the engine
export type HeldFile = EngineFile & { handle?: string };

export interface PhoneFrame extends EngineFrame {
  id: string; // the app's name for the frame
}
export interface PhonePage extends EnginePage {
  mainFrame(): PhoneFrame;
  frames(): Promise<PhoneFrame[]>;
  // the app tells the page about an alert or confirm box it accepted
  said(text: string): void;
}

export function phonePage(host: PhoneHost, seen?: (selector: string, frame: string) => Promise<void>): PhonePage {
  let mainUrl = "";
  const said: string[] = [];
  const call = <R>(frame: string, fn: (a: never) => R, arg?: unknown) => host.run(frame, fn.toString(), arg) as Promise<R>;

  const frame = (id: string, url: string, main: boolean): PhoneFrame => ({
    id,
    isMain: main,
    url: () => (main ? mainUrl || url : url),
    helper: () => host.helper(id),
    evaluate: (fn, arg) => host.run(id, fn.toString(), arg) as never,
    click: async (sel) => {
      await seen?.(sel, id);
      await call(id, pageClick, sel);
    },
    fill: async (sel, value) => {
      await seen?.(sel, id);
      await call(id, pageFill, { sel, value });
    },
    press: async (sel) => {
      await call(id, pageEnter, sel);
    },
    typeKeys: async (sel, text) => {
      await seen?.(sel, id);
      await call(id, pageClick, sel);
      await call(id, pageFill, { sel, value: "" });
      await call(id, ptType, text);
      await call(id, ptKey, "Tab");
      await sleep(250);
    },
    // the site throws away whatever a script types (salesforce's date box does): the student is right here
    byHand: async (sel, text) => {
      await seen?.(sel, id);
      return host.tapIn(id, sel, text);
    },
    setInputFiles: async (sel, file: HeldFile) => {
      if (!sel.includes(FILE_BOX)) await seen?.(sel, id);
      if (file.handle) await host.attach(id, sel, file.handle, file.name, file.mime);
      else await call(id, pageFiles, { sel, b64: toBase64(file.buffer), name: file.name, mime: file.mime });
    },
    uploadTo: async (sel, file: HeldFile) => {
      await seen?.(sel, id);
      const me = frame(id, url, main);
      return caught(id, () => call(id, pageClick, sel), () => me.setInputFiles(`[${FILE_BOX}]`, file));
    },
  });
  // press something that opens the phone's file picker: the box it was for is caught and given the file instead
  const caught = async (id: string, press: () => Promise<unknown>, put: () => Promise<void>) => {
    const picker = (on: boolean) => host.run(id, catchPicker.toString(), { mark: FILE_BOX, on }, "page");
    await picker(true);
    try {
      await press();
      for (let i = 0; i < 15; i++) {
        if (await call(id, pickerCaught, FILE_BOX)) {
          await put();
          return true;
        }
        await sleep(150);
      }
      return false;
    } finally {
      await picker(false).catch(() => {});
    }
  };

  const wait = async (timeout: number, quiet: number) => {
    // a click's navigation starts a moment after the click
    await sleep(250);
    await host.wait(timeout, quiet);
    mainUrl = (await host.url()) || mainUrl;
  };

  return {
    said: (text) => {
      if (text) said.push(text.slice(0, 300));
    },
    dialogs: () => said.splice(0, said.length),
    url: async () => (mainUrl = (await host.url()) || mainUrl),
    mainFrame: () => frame("main", mainUrl, true),
    frames: async () => {
      const all = await host.frames();
      const main = all.find((f) => f.main);
      if (main) mainUrl = main.url;
      return all.map((f) => frame(f.main ? "main" : f.id, f.url, f.main));
    },
    goto: async (url, o) => {
      await host.load(url, o?.timeout ?? 45_000);
      await wait(o?.timeout ?? 45_000, 600);
    },
    waitForLoadState: (state, o) => wait(o?.timeout ?? 15_000, state === "networkidle" ? 700 : 0),
    pressEnter: async () => {
      await call("main", pageEnter, null);
    },
    screenshot: async () => {
      // already text, and it leaves as text: kept beside the bytes so a phone doesn't turn it round twice
      const b64 = await host.shot();
      return Object.assign(fromBase64(b64), { b64 });
    },
    mouseClick: async (x, y) => {
      await call("main", ptClick, { x, y });
    },
    doubleClick: async (x, y) => {
      await call("main", ptClick, { x, y, double: true });
    },
    hover: async (x, y) => {
      await call("main", ptClick, { x, y, hover: true });
    },
    typeText: async (text) => {
      await call("main", ptType, text);
    },
    pressKey: async (key) => {
      await call("main", ptKey, key);
    },
    scrollBy: async (dy, x, y) => {
      await call("main", ptScroll, { dy, x, y });
    },
    goBack: async () => {
      await host.back().catch(() => {});
      await wait(20_000, 500);
    },
    uploadAt: async (x, y, file: HeldFile) => {
      const put = () => frame("main", mainUrl, true).setInputFiles(`[${FILE_BOX}]`, file);
      if (await call("main", markBoxAt, { x, y, mark: FILE_BOX })) {
        await put();
        return true;
      }
      return caught("main", () => call("main", ptClick, { x, y }), put);
    },
  };
}
