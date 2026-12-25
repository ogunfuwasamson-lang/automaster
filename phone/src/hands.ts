// the small functions the app itself runs in the school's page. they are written here, beside the engine's own, and
// handed to the app as text (__hands), so the app's native code carries no JavaScript and both phones run the same ones.
// each must stand alone: no outer names. they run in the agents' private script world, which the site can't see
import { pageFill, pageFiles } from "../../extension/src/chrome-page";

export interface Spot {
  sel?: string;
  x?: number;
  y?: number;
  scroll?: boolean;
  again?: boolean; // the thing asked about last time, wherever the page has moved it to
}

// where a box or button is on the page, for the ring and the camera. scrolls it to the middle first
function where(a: Spot) {
  const w = window as unknown as { __am?: { byId?(i: string): Element | null }; __ivLit?: HTMLElement | null };
  const id = /data-am-id="([^"]+)"/.exec(a.sel ?? "")?.[1];
  const had = a.again && w.__ivLit?.isConnected ? w.__ivLit : null;
  const el = (had || (id && w.__am?.byId?.(id)) || (a.sel ? document.querySelector(a.sel) : null) || (a.x != null && a.y != null ? document.elementFromPoint(a.x, a.y) : null)) as HTMLElement | null;
  if (!el) return null;
  w.__ivLit = el;
  // a hidden or tiny box (a styled radio, an upload behind a button): what the eye sees is its label or its frame
  const eye = (() => {
    const r = el.getBoundingClientRect();
    if (r.width >= 12 && r.height >= 12) return el;
    const l = (el as HTMLInputElement).labels?.[0] ?? el.closest("label") ?? el.parentElement;
    return (l as HTMLElement | null) ?? el;
  })();
  if (a.scroll !== false) eye.scrollIntoView({ block: "center", inline: "nearest" });
  const r = eye.getBoundingClientRect();
  let x = r.left;
  let y = r.top;
  // inside frames of the same site: add up where each frame sits
  let outer = true;
  try {
    for (let win: Window = window; win !== win.top; win = win.parent) {
      const f = win.frameElement;
      if (!f) {
        outer = false;
        break;
      }
      const b = f.getBoundingClientRect();
      x += b.left;
      y += b.top;
    }
  } catch {
    outer = false; // a frame from another site: the app looks its place up from the main page
  }
  const words = (el.tagName === "INPUT" ? (el as HTMLInputElement).value : el.innerText || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 80);
  // they're writing in another box: a light on this one would leave them typing in the dark
  const at = document.activeElement as HTMLElement | null;
  const typing = !!at && at !== el && !el.contains(at) && (at.isContentEditable || at.tagName === "TEXTAREA" || at.tagName === "SELECT" || (at.tagName === "INPUT" && !/^(submit|button|image|reset|checkbox|radio|file)$/.test((at as HTMLInputElement).type)));
  return { x, y, w: r.width, h: r.height, radius: parseFloat(getComputedStyle(eye).borderTopLeftRadius) || 0, words, outer, typing, url: location.href };
}

// resolves once the student has really pressed this button (a script's click doesn't count)
function pressed(a: Spot) {
  const w = window as unknown as { __am?: { byId?(i: string): Element | null }; __ivLit?: HTMLElement | null };
  const id = /data-am-id="([^"]+)"/.exec(a.sel ?? "")?.[1];
  // a button known only by its place has moved since: the light found it first, and remembers it
  const el = ((id && w.__am?.byId?.(id)) || (a.sel ? document.querySelector(a.sel) : null) || (w.__ivLit?.isConnected ? w.__ivLit : null) || (a.x != null && a.y != null ? document.elementFromPoint(a.x, a.y) : null)) as HTMLElement | null;
  // what it says on it. a <button>'s value is for the form ("1", "save"): two different buttons can share one
  const words = (e: Element | null) => (!e ? "" : e.tagName === "INPUT" ? (e as HTMLInputElement).value : (e as HTMLElement).innerText || e.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().toLowerCase();
  return new Promise<boolean>((done) => {
    if (!el) return done(false);
    const said = words(el);
    const on = (e: Event) => {
      if (!e.isTrusted) return;
      const t = e.target as Element;
      // a page that draws itself again has a new button in the old one's place, with the same words on it
      const twin = !el.isConnected && !!said && words(t.closest?.('button, a, input[type="submit"], input[type="button"], [role="button"]') ?? null) === said;
      if (!(e.composedPath().includes(el) || el.contains(t) || twin)) return;
      document.removeEventListener("click", on, true);
      // said twice: a page that leaves at once takes this answer with it, but a message already sent arrives
      (window as unknown as { __ivTell?(m: object): void }).__ivTell?.({ kind: "pressed" });
      done(true);
    };
    document.addEventListener("click", on, true);
  });
}

// the boxes the app typed a private number into: remembered here so they can be shown as dots
function keep(sel: string) {
  const w = window as unknown as { __am?: { byId?(i: string): Element | null }; __ivKept?: Element[] };
  const id = /data-am-id="([^"]+)"/.exec(sel)?.[1];
  const el = (id && w.__am?.byId?.(id)) || document.querySelector(sel);
  if (el) (w.__ivKept ??= []).push(el);
  return !!el;
}
// before a picture leaves the phone: private boxes as dots. says false when a private number is written anywhere else on
// the page (a review page repeats answers as text), so no picture is taken at all. "shapes": a number the phone keeps but
// can't open without the student's finger is known by its first and last two characters, written as a pattern
function cover(a: { on: boolean; values: string[]; shapes?: string[] }) {
  const w = window as unknown as { __ivKept?: HTMLElement[] };
  for (const el of w.__ivKept ?? []) if (el.isConnected) el.style.setProperty("-webkit-text-security", a.on ? "disc" : "none", "important");
  const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const text = a.on && a.values.length ? flat(document.body?.innerText ?? "") : "";
  if (a.values.some((v) => flat(v).length >= 5 && text.includes(flat(v)))) return false;
  const all = a.on && a.shapes?.length ? (document.body?.innerText ?? "") : "";
  return !(a.shapes ?? []).some((p) => all && new RegExp(p, "i").test(all));
}

// first thing in every frame, and again when the page comes back: tells the app the frame is there, when it leaves, and
// which box the student is typing in (the camera goes to it). the site can't see or call any of this
function hello() {
  const w = window as unknown as { __ivFrame?: string; __ivTell?(m: object): void; webkit?: { messageHandlers?: Record<string, { postMessage(s: string): void }> }; ivyward?: { postMessage(s: string): void } };
  if (w.__ivFrame) return;
  const id = (w.__ivFrame = "f" + Math.random().toString(36).slice(2, 11));
  const main = window === window.top;
  // held on to from the start: on an older android this runs beside the site's own scripts, and the app takes it away
  // from them once this has it
  const app = w.webkit?.messageHandlers?.ivyward ?? w.ivyward;
  const tell = (w.__ivTell = (m: object) => {
    // an old library (prototype.js) teaches arrays and texts to write themselves out wrongly: not while this does
    const taught = [Array.prototype, String.prototype, Number.prototype].map((p) => [p, Object.getOwnPropertyDescriptor(p, "toJSON")] as const);
    for (const [p, had] of taught) if (had) delete (p as { toJSON?: unknown }).toJSON;
    let s: string;
    try {
      s = JSON.stringify({ frame: id, main, ...m });
    } finally {
      for (const [p, had] of taught) if (had) Object.defineProperty(p, "toJSON", had);
    }
    app?.postMessage(s);
  });
  const here = () => tell({ kind: "here", url: location.href });
  here();
  addEventListener("pagehide", () => tell({ kind: "gone" }));
  addEventListener("pageshow", (e) => {
    if (e.persisted) here();
  });
  document.addEventListener(
    "focusin",
    (e) => {
      const el = e.composedPath()[0] as HTMLElement | undefined;
      if (!el?.matches?.("input, textarea, select, [contenteditable=true], [contenteditable='']")) return;
      const r = el.getBoundingClientRect();
      tell({ kind: "focus", x: r.left, y: r.top, w: r.width, h: r.height, url: location.href });
    },
    true,
  );
  if (!main) return;
  // one css pixel is one point, and the page itself never zooms: the app's camera does that
  const fit = () => {
    const head = document.head;
    if (!head) return;
    let m = head.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!m) {
      m = document.createElement("meta");
      m.name = "viewport";
      head.append(m);
    }
    const want = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no";
    if (m.content !== want) m.content = want;
  };
  fit();
  document.addEventListener("DOMContentLoaded", fit);
}

// the box the student was asked to tap: do they have it, and does it hold anything yet?
function box(sel: string) {
  const w = window as unknown as { __am?: { byId?(i: string): Element | null } };
  const id = /data-am-id="([^"]+)"/.exec(sel)?.[1];
  const el = ((id && w.__am?.byId?.(id)) || document.querySelector(sel)) as HTMLInputElement | null;
  if (!el) return null;
  let on = document.activeElement;
  while (on?.shadowRoot?.activeElement) on = on.shadowRoot.activeElement;
  return { on: !!on && (on === el || el.contains(on)), value: String(el.value ?? el.textContent ?? "").slice(0, 200) };
}
// put the box down: the site hears "the student has finished here"
function leave(sel: string) {
  const w = window as unknown as { __am?: { byId?(i: string): Element | null } };
  const id = /data-am-id="([^"]+)"/.exec(sel)?.[1];
  const el = ((id && w.__am?.byId?.(id)) || document.querySelector(sel)) as HTMLElement | null;
  el?.blur?.();
  return !!el;
}

// where a frame from another site sits in this page: told apart by its address, or the biggest one there is
function inside(url: string) {
  const at = (u: string, path: boolean) => {
    try {
      const x = new URL(u, location.href);
      return x.origin + (path ? x.pathname : "");
    } catch {
      return "";
    }
  };
  const all = Array.from(document.querySelectorAll<HTMLIFrameElement>("iframe, frame"))
    .map((e) => ({ src: e.src, r: e.getBoundingClientRect() }))
    .filter((f) => f.r.width > 20 && f.r.height > 20)
    .sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height);
  const f = all.find((x) => x.src && at(x.src, true) === at(url, true)) ?? all.find((x) => x.src && at(x.src, false) === at(url, false)) ?? all[0];
  return f ? { x: f.r.left, y: f.r.top, w: f.r.width, h: f.r.height } : null;
}

// the part of the page a step of the student's is about: the check, the card form, the sign-in. only its place is read.
// "form": the column its questions are in, side to side, which is what a reader brings close
function spot(a: "check" | "payment" | "signin" | "form" | { what: "check" | "payment" | "signin"; scroll?: boolean }) {
  const what = typeof a === "string" ? a : a.what;
  const scroll = typeof a === "string" || a.scroll !== false;
  if (what === "form") {
    const boxes = Array.from(document.querySelectorAll<HTMLElement>('input:not([type="hidden"]), select, textarea, [role="combobox"], [contenteditable="true"], iframe')).flatMap((e) => {
      const r = e.getBoundingClientRect();
      if (r.width < 12 || r.height < 12 || r.right < 0 || getComputedStyle(e).visibility === "hidden") return [];
      const l = (e as HTMLInputElement).labels?.[0]?.getBoundingClientRect();
      return [{ home: e.closest("form, [role=form], main, [role=main]") ?? document.body, left: Math.min(r.left, l && l.width > 0 && l.left >= 0 ? l.left : r.left), right: r.right }];
    });
    // a page has other boxes too, a search at the top, a newsletter at the foot: the form is where most of them are
    const homes = new Map<Element, typeof boxes>();
    for (const b of boxes) homes.set(b.home, [...(homes.get(b.home) ?? []), b]);
    const most = Array.from(homes.values()).sort((a, b) => b.length - a.length)[0];
    if (!most) return null;
    const x = Math.max(0, Math.min(...most.map((b) => b.left)));
    return { x, y: 0, w: Math.max(...most.map((b) => b.right)) - x, h: 1 };
  }
  const find = {
    check: '.cf-turnstile, .g-recaptcha, .h-captcha, iframe[src*="captcha" i], iframe[src*="challenges.cloudflare" i], iframe[title*="captcha" i], [id*="captcha" i], [class*="captcha" i]',
    payment: 'input[autocomplete^="cc-"], input[name*="card" i], iframe[src*="stripe" i], iframe[src*="pay" i], iframe[name*="card" i]',
    signin: 'input[type="password"], input[type="email"], input[autocomplete="username"]',
  }[what];
  for (const e of Array.from(document.querySelectorAll<HTMLElement>(find))) {
    const seen = e.getBoundingClientRect();
    if (seen.width < 20 || seen.height < 10) continue;
    // the check itself, not the row it stands in
    let whole = what === "check" ? (e.querySelector<HTMLElement>("iframe") ?? e) : (e.closest<HTMLElement>("form, fieldset, [role=form]") ?? e);
    while (what === "check" && whole.tagName !== "IFRAME" && whole.children.length === 1 && whole.children[0].getBoundingClientRect().width > 120 && whole.children[0].getBoundingClientRect().height > 40) whole = whole.children[0] as HTMLElement;
    if (scroll) whole.scrollIntoView({ block: "center", inline: "nearest" });
    const r = whole.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }
  return null;
}

// has anything arrived since? a page that sends itself in pieces loads its next step without "loading"
function calm() {
  const last = performance.getEntriesByType("resource").slice(-1)[0] as PerformanceResourceTiming | undefined;
  return document.readyState === "loading" ? 0 : performance.now() - (last ? last.responseEnd : 0);
}

export const HANDS = {
  hello: hello.toString(),
  fill: pageFill.toString(),
  files: pageFiles.toString(),
  where: where.toString(),
  pressed: pressed.toString(),
  keep: keep.toString(),
  cover: cover.toString(),
  box: box.toString(),
  leave: leave.toString(),
  inside: inside.toString(),
  spot: spot.toString(),
  calm: calm.toString(),
};
