// one application, filled in on the student's own phone. the engine reads and types; this keeps it to the school's own
// site, asks the student for what only they can do, and stops the moment they touch the page.
// the rules it adds to the shared engine:
//  - Submit is pressed by the student, on the school's own button, after they have seen every answer
//  - passport and id numbers are typed by the app from the phone's own safe: they never reach the engine or our server
//  - on a payment page nothing is read or sent; the phone only notices when it's over
import { OWN_NUMBER, OWN_SECRET } from "@/lib/other-languages";
import { NEVER_FILL } from "@/lib/never-fill";
import { runEngine } from "@/lib/cloud-engine";
import { applyList } from "@/lib/engine-fill";
import type { Fill, PageField } from "@/lib/runner-map";
import type { EngineDeps, EngineState, Outcome, Snapshot } from "@/lib/engine-types";
import type { EnginePage } from "@/lib/engine-page";
import { classify, isBlockPage, onApplicationSite } from "@/lib/engine-words";
import { keyForLabel } from "@/lib/fillsheet";
import { cleanLabel } from "@/lib/labels";
import { netError } from "@/lib/net-errors";
import type { Level } from "@/lib/portal-check";
import { pageKey } from "@/lib/portal-platforms";
import { siteOf } from "@/lib/site-trust";
import type { Ask, Box, Page, PhoneApp, Reply, SecretBox, Show } from "./app";
import { HANDS } from "./hands";
import { mask } from "./mask";
import { type HeldFile, type PhoneFrame, phonePage, type PhonePage, toBase64 } from "./phone-page";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
// numbers that stay on the phone. (passwords for the school's site are the vault's, card details are the student's own)
export const PRIVATE = new RegExp(`passport\\s*(no|num|#|id)|passport$|national\\s*(id|insurance)|\\bnin\\b|\\bssn\\b|social\\s*security|tax\\s*id|\\bbvn\\b|\\bid(entity)?\\s*(card)?\\s*(no|number)\\b|${OWN_NUMBER.source}`, "i");
// everything else the agents never answer, which the student can do right here: a passport's dates and country, a
// signature, a pin. passwords and security questions are the vault's, and a card is typed on the school's own payment page
const NOT_ASKED = new RegExp(`password|passcode|security\\s*(question|answer)|card\\s*(number|holder)|\\bcvv\\b|\\bcvc\\b|${OWN_SECRET.source}`, "i");
const NUMBER = new RegExp(`${PRIVATE.source}|\\bpin\\b|\\biban\\b|account\\s*(no|num|#)|routing`, "i");
const A_DATE = /\bdates?\b|expir|issued?\s*on|valid\s*(until|to|from|till|through)|\bdd\b.*\bmm\b/i;
const ABOUT_IT = /\b(place|country|authority|office|city|nationality)\b|issued\s*(by|in|at)/i; // "place of issue of passport" isn't its number
export const onlyTheirs = (f: Pick<PageField, "label" | "name" | "type">) => f.type !== "password" && f.type !== "file" && NEVER_FILL.test(`${f.label} ${f.name ?? ""}`) && !NOT_ASKED.test(f.label);
export const secretKind = (f: Pick<PageField, "label" | "type" | "how" | "part" | "options">): SecretBox["kind"] =>
  f.part || f.type === "date" || f.how === "date" || f.how === "parts" ? "date" : (f.options?.length ?? 0) > 1 || f.type === "select" || f.type === "radio" ? "choice" : A_DATE.test(f.label) ? "date" : ABOUT_IT.test(f.label) ? "text" : NUMBER.test(f.label) ? "number" : /signature|sign\s*here/i.test(f.label) ? "signature" : "text";
const PAY_HOST = /(^|\.)(stripe\.com|paypal\.com|flywire\.com|peertransfer\.com|touchnet\.(com|net)|cashnet\.com|nelnet\.(com|net)|authorize\.net|paystack\.co(m)?|flutterwave\.com|worldpay\.com|convera\.com|westernunion\.com|adyen\.com|cybersource\.com|moneris\.com|wpmeducation\.com)$/i;

const hostOf = (u?: string | null) => {
  try {
    return u ? new URL(u).hostname : "";
  } catch {
    return "";
  }
};

export class Held extends Error {
  constructor() {
    super("held: the student has the page");
  }
}

interface Start {
  state: EngineState;
  url: string;
  portalUrl: string | null;
  visionBudget?: number;
  canReadMail: boolean;
  level?: Level;
  known?: string[];
  accountEmail: string;
  school: string;
  routes?: Record<string, string>;
  // the cloud was only stopped at the door (an account to make, a bot check): once signed in, it can carry on alone
  backToCloud?: boolean;
  stop?: string;
}

export interface RunOptions {
  // "page": show each page before going on. "end": only the last look before Submit
  approval: "page" | "end";
  // hand back to the cloud once the step it couldn't take is done, so the phone is free again
  handBack: boolean;
}

export interface Run {
  done: Promise<void>;
  // from the app: the page went somewhere, showed an alert box, or answered a code
  went(url: string): void;
  said(text: string): void;
  code(text: string): void;
  // "mine": the student took the page. "pause": they stopped it. "away": the app is leaving the screen
  hold(why: "mine" | "pause" | "away"): void;
  carryOn(): void;
  stop(): void;
}

const RUN_MS = 15 * 60_000;
const NO_LINE = "waiting for your connection";
const label = (s: string) => s.replace(/\s+/g, " ").replace(/\s*\*+\s*$/, "").trim().slice(0, 160);

export function runOnPhone(app: PhoneApp, application: string, options: RunOptions): Run {
  type Hold = "" | "mine" | "pause" | "away" | "site" | "stop" | "ivyward";
  let hold: Hold = "";
  // a hold the run hasn't dealt with yet. a quick take-and-give-back is over before the engine has put its tools down: it
  // still stops, and what the student changed is still learned
  let owed: Hold = "";
  const held = (why: Hold) => {
    if (hold && !["pause", "away"].includes(hold)) return;
    hold = owed = why;
  };
  let strange = ""; // the address that wasn't the school's
  let home: { url: string; state: Pick<EngineState, "portal"> } | null = null; // the application's own place
  const allow = new Set<string>(); // sites Ivyward knows, or the student said yes to
  let school = "";
  let email = "";
  let page: PhonePage;
  let mailCode: string | null = null;
  let codeCard = false; // "type the code Halden emailed you" is on screen
  let final = false; // the next press is the school's Submit
  let notPressed = false;
  let canGoBack = false;
  const pages: Page[] = [];
  let now: Page = { title: "", url: "", boxes: [] };
  const answered = new Set<string>();
  const kept = new Set<string>(); // private boxes already dealt with, by page and id
  const humanSteps: { page: string; button: string }[] = [];
  let lastPress: { page: string; button: string } | null = null;

  const show = (e: Show) => app.show(e);
  let said: { text: string; state: "working" | "yours" | "waiting" | "paused" } = { text: "", state: "working" };
  const phase = (text: string, state: "working" | "yours" | "waiting" | "paused" = "working") => {
    said = { text, state };
    show({ kind: "phase", text, state });
  };

  // ---------- Ivyward's server ----------
  const api = async <T>(path: string, body?: unknown): Promise<T> => {
    let wait = 700;
    let before: typeof said | null = null; // what the screen said before the connection went
    for (let i = 0; ; i++) {
      const r = await app.api(path, body === undefined ? undefined : { method: "POST", body: mask(body) }).catch((e) => ({ status: 0, body: { error: String((e as Error)?.message ?? e) } }));
      const d = (r.body ?? {}) as T & { error?: string };
      if (before && r.status !== 0 && said.text === NO_LINE) phase(before.text, before.state);
      if (r.status >= 200 && r.status < 300) return d;
      // an outage of the AI has its own words: the engine ends the run and keeps the place
      if (r.status === 503 && /AI is paused/i.test(d.error ?? "")) throw new Error("AI is paused until it is back");
      // a phone loses its connection all the time: a few more goes before it counts
      if ((r.status === 0 || r.status >= 500 || r.status === 429) && i < 4) {
        if (i === 1 && said.text !== NO_LINE) {
          before = said;
          phase(NO_LINE, "waiting");
        }
        await sleep(wait);
        wait *= 2;
        continue;
      }
      throw new Error(d.error || `Ivyward couldn't answer (${r.status || "no connection"})`);
    }
  };
  const eng = <T = Record<string, unknown>>(op: string, args: object = {}) => api<T & { stop?: string }>("/api/runner/engine", { op, application, ...args });
  const host = async () => hostOf(await app.url());

  // ---------- the page, with the student's hand on the switch ----------
  // every act passes here: while the page is theirs, nothing moves in it
  const free = <T>(go: () => Promise<T>) => (hold || owed ? Promise.reject(new Held()) : go());
  const guarded: PhoneApp = {
    ...app,
    frames: () => free(() => app.frames()),
    run: (f, s, a, w) => free(() => app.run(f, s, a, w)),
    helper: (f) => free(() => app.helper(f)),
    url: () => app.url(),
    load: (u, t) => free(() => app.load(u, t)),
    wait: (t, q) => app.wait(t, q),
    back: () => free(() => app.back()),
    shot: () => free(() => app.shot()),
    attach: (f, s, h, n, m) => free(() => app.attach(f, s, h, n, m)),
    tapIn: (f, s, t) => free(() => app.tapIn(f, s, t)),
  };
  const pressYourself = async (target: { frame: string; selector?: string; x?: number; y?: number }) => {
    final = false;
    phase(`press Submit on ${school}'s page`, "yours");
    if (!(await app.press(target))) {
      notPressed = true;
      held("pause");
      throw new Held();
    }
    phase("sending your application");
  };
  // boxes only the student may answer (a passport's number and dates, an id number, a signature): asked for before the
  // engine looks at the page. numbers are typed by the app itself; the other answers go in here, with the engine's own hands
  const keepPrivate = async (s: Snapshot, f: PhoneFrame): Promise<boolean> => {
    if (s.payment) return false;
    const here = await host();
    const tag = (x: PageField) => `${here}|${s.fingerprint}|${label(x.label)}`;
    const mine = s.fields.filter((x) => x.required && onlyTheirs(x) && !kept.has(tag(x)));
    if (!mine.length) return false;
    for (const x of mine) kept.add(tag(x));
    // a date in three little lists is one question
    const asked: { box: SecretBox; fields: PageField[] }[] = [];
    for (const x of mine) {
      const q = x.part ? label(label(x.label).replace(/[\s(,:-]*(day|month|year)\)?$/i, "")) : label(x.label);
      const same = x.part && asked.find((a) => a.fields[0].part && a.box.label === q && !a.fields.some((y) => y.part === x.part));
      if (same) same.fields.push(x);
      else asked.push({ box: { frame: f.id, id: x.id, label: q, type: x.type, kind: secretKind(x), ...(x.part || !x.options?.length ? {} : { options: x.options.slice(0, 300) }) }, fields: [x] });
    }
    phase(asked.every((a) => a.box.kind === "number") ? "one for you: it stays on this phone" : "one for you", "yours");
    const got = await app.secret(here, asked.map((a) => a.box));
    if (hold || owed) return true; // they stopped at this question
    phase("filling in the page");
    const fills = asked.flatMap(({ box, fields }): Fill[] => {
      const v = got.say.find((x) => x.id === box.id)?.value.trim();
      if (!v) return [];
      if (fields[0].part) return fields.map((x) => partOf(x, v));
      const x = fields[0];
      return [(x.options?.length ?? 0) > 1 || x.type === "select" || x.type === "radio" ? { id: x.id, action: "choose", option: v, source: "student" } : { id: x.id, action: "fill", value: v, source: "student" }];
    });
    if (fills.length) {
      await applyList({ ...page, mainFrame: () => f }, {} as EngineDeps, mine, fills);
      for (const x of fills) await app.run(f.id, HANDS.keep, `[data-am-id="${x.id}"]`).catch(() => {});
    }
    for (const a of asked) if (got.filled.includes(a.box.id) || got.say.some((x) => x.id === a.box.id)) put({ id: a.box.id, label: a.box.label, kind: a.box.type, value: "", state: "yours" });
    return got.filled.length + fills.length > 0;
  };
  const framed = (f: PhoneFrame): PhoneFrame => ({
    ...f,
    evaluate: async (fn, arg) => {
      const r = await f.evaluate(fn, arg);
      const s = r as unknown as Snapshot | null;
      if (s && typeof s === "object" && Array.isArray(s.fields) && typeof s.fingerprint === "string" && (await keepPrivate(s, f))) return f.evaluate(fn, arg);
      return r;
    },
    click: (sel, o) => (final ? pressYourself({ frame: f.id, selector: sel }) : f.click(sel, o)),
  });
  const withHands = (p: PhonePage): EnginePage => ({
    ...p,
    mainFrame: () => framed(p.mainFrame()),
    frames: async () => (await p.frames()).map(framed),
    mouseClick: (x, y) => (final ? pressYourself({ frame: "main", x, y }) : p.mouseClick!(x, y)),
    doubleClick: (x, y) => (final ? pressYourself({ frame: "main", x, y }) : p.doubleClick!(x, y)),
  });

  // ---------- the readable copy of the form ----------
  const put = (b: Box) => {
    const i = now.boxes.findIndex((x) => x.id === b.id || (x.label === b.label && x.kind === b.kind));
    if (b.state === "done" || b.state === "yours") answered.add(`${now.url}|${b.label}`);
    if (i < 0) {
      now.boxes.push(b);
      return show({ kind: "page", page: now, done: pages.length, answered: answered.size });
    }
    now.boxes[i] = { ...now.boxes[i], ...b };
    show({ kind: "box", id: b.id, value: b.value, state: b.state, answered: answered.size });
  };
  const newPage = async (title: string, url: string, step?: { at: number; of: number }) => {
    if (now.boxes.some((b) => b.state !== "todo")) {
      const same = pages.findIndex((p) => p.url === now.url && p.title === now.title);
      if (same >= 0) pages[same] = now;
      else pages.push(now);
      const filled = now.boxes.filter((b) => b.state === "done").map((b) => b.label);
      if (filled.length) void api("/api/runner/panel", { op: "page", application, title: now.title.slice(0, 300), url: now.url.slice(0, 2000), filled: filled.map((l) => l.slice(0, 200)).slice(0, 150) }).catch(() => {});
    }
    if (codeCard) show({ kind: "code", school, email, on: (codeCard = false) });
    now = { title, url, boxes: [], ...(step ?? {}) };
    show({ kind: "page", page: now, done: pages.length, answered: answered.size });
  };

  // ---------- what the engine may ask for ----------
  let sheet: { files: { key: string; url: string; filename: string; label: string }[] } | null = null;
  const files = async () => (sheet ??= await api<NonNullable<typeof sheet>>(`/api/runner/sheet?application=${application}`));
  const field = (f: { id: string; label: string; type: string; name?: string; options?: string[]; required?: boolean }) => ({
    id: f.id, label: f.label.slice(0, 400), type: f.type, name: f.name?.slice(0, 200), options: f.options?.slice(0, 300).map((o) => o.slice(0, 200)), required: f.required,
  });
  const typed = new Map<string, string>();
  let lastNote = "";
  let checkedAt = Date.now();

  const deps = (start: Start, state: EngineState): EngineDeps => ({
    shouldStop: () => {
      // paused or cancelled in Ivyward (on the website, on WhatsApp, by a parent's phone): noticed within a few seconds
      if (Date.now() - checkedAt > 8000) {
        checkedAt = Date.now();
        void app.api("/api/runner/tasks").then((r) => {
          const t = (r.body as { tasks?: { id: string; mode: string }[] })?.tasks;
          if (r.status === 200 && t && !t.some((x) => x.id === application && x.mode === "phone")) held("ivyward");
        }).catch(() => {});
      }
      // signed in, and past the step the cloud couldn't take: put it down here, and the cloud picks it up
      if (canGoBack && (state.signedIn || state.accountAt) && state.formPages?.length) return true;
      return !!(hold || owed);
    },
    map: async (fields) => {
      const s = await page.url();
      if (now.url !== s || !now.boxes.length) await newPage(await title(), s, state.stepOf);
      for (const f of fields) if (!now.boxes.some((b) => b.label === label(f.label) && b.kind === f.type)) now.boxes.push({ id: f.id, label: label(f.label), kind: f.type, value: "", state: "todo" });
      show({ kind: "page", page: now, done: pages.length, answered: answered.size });
      return (await api<{ fills: never[] }>("/api/runner/map", { application, host: await host(), fields: fields.slice(0, 150).map(field) })).fills;
    },
    file: async (key, want) => {
      const f = (await files()).files.find((x) => x.key === key);
      if (!f) throw new Error("file not in the packet");
      // the server makes it fit the box (PDF only, pictures only, a size limit); the app holds it, we hold its name
      const q = [want?.pdf ? "pdf=1" : "", want?.image ? "image=1" : "", want?.maxBytes ? `max=${Math.round(want.maxBytes)}` : ""].filter(Boolean).join("&");
      const got = await app.fetchFile(q && f.url.includes("document=") ? `${f.url}${f.url.includes("?") ? "&" : "?"}${q}` : f.url);
      return { name: got.name || f.filename, mime: got.mime, buffer: new Uint8Array(0), handle: got.handle } as HeldFile;
    },
    canSubmit: async () => {
      const d = await api<{ allowed: boolean; reason: string }>("/api/runner/check", { application });
      if (!d.allowed) return d;
      await newPage(now.title, now.url);
      phase("read your answers", "yours");
      const r = await app.ask({ kind: "review", pages });
      if (!r.yes) {
        held("pause");
        return { allowed: false, reason: "waiting for you to read your answers and press Submit" };
      }
      final = true;
      return d;
    },
    existingLogin: async () => (await eng<{ login: never }>("login_get", { host: await host() })).login,
    createLogin: async (e, policy) => (await eng<{ login: never }>("login_create", { host: await host(), email: e, policy })).login,
    accountEmail: start.accountEmail,
    canReadMail: start.canReadMail,
    // the student is here: a code that hasn't reached Ivyward can be typed, pasted or offered by the phone itself
    mailWaitMs: 4 * 60_000,
    verification: async (since) => {
      const mine = () => {
        const code = mailCode;
        mailCode = null;
        return code ? { code, link: null } : null;
      };
      if (mailCode) return mine();
      const found = (await eng<{ found: { code: string | null; link: string | null } | null }>("verification", { host: await host(), since })).found;
      const on = !(found && (found.code || found.link));
      if (on !== codeCard) show({ kind: "code", school, email, on: (codeCard = on) });
      if (!on) return found;
      phase(`waiting for ${school}'s email`, "waiting");
      for (let i = 0; i < 16 && !mailCode && !hold; i++) await sleep(500);
      return mine();
    },
    navigate: async (input) => (await eng<{ action: never }>("navigate", { host: await host(), input: { ...input, snapshot: { ...input.snapshot, body: input.snapshot.body.slice(0, 4000) } } })).action,
    fillFromKey: async (f, key) => (await eng<{ fill: never }>("fill_key", { field: field(f), key })).fill,
    loginFromMail: start.canReadMail ? async (since) => (await eng<{ login: never }>("login_mail", { host: await host(), since })).login : undefined,
    decide: async (fields, p) =>
      (await eng<{ fills: never[] }>("decide", { fields: fields.slice(0, 60).map(field), page: { url: p.url.slice(0, 2000), title: p.title.slice(0, 300), body: p.body.slice(0, 4000), errors: p.errors?.slice(0, 20).map((e) => e.slice(0, 300)) } })).fills,
    knownStep: (k) => (start.routes ?? {})[k] ?? null,
    netErrors: () => refused(app),
    reviewSubmit: async (p) => (await eng<{ review: never }>("review_submit", { page: { url: p.url.slice(0, 2000), title: p.title.slice(0, 300), body: p.body.slice(0, 12000) } })).review ?? null,
    resetLink: start.canReadMail ? async (since) => (await eng<{ link: string | null }>("reset_link", { host: await host(), since })).link : undefined,
    rotatePassword: async (policy) => (await eng<{ login: never }>("rotate", { host: await host(), policy })).login,
    portalUrl: start.portalUrl ?? null,
    level: start.level,
    hasValue: start.known ? (l) => ((k) => !!k && start.known!.includes(k))(keyForLabel(cleanLabel(l))) : undefined,
    resumeLink: async () => (await eng<{ link: string | null }>("resume_link", { host: await host() })).link ?? null,
    keepThisApp: async () => !!(await eng<{ keep: boolean }>("keep_this_app").catch(() => ({ keep: false }))).keep,
    allowNewApp: async () => !!(await eng<{ allow: boolean }>("allow_new_app").catch(() => ({ allow: false }))).allow,
    siteGuard: "off", // checked here instead: Ivyward is asked, then the student (went, below)
    see: async (v) => {
      const r = await eng<{ action: { sheet_key?: string } | null; value: string | null }>("see", {
        host: await host(), image: (v.image as { b64?: string }).b64 ?? toBase64(v.image), goal: v.goal.slice(0, 400), url: v.url.slice(0, 2000), history: v.history.slice(-12).map((h) => h.slice(0, 200)), empty: v.empty.slice(0, 30).map((e) => e.slice(0, 200)),
        marks: v.marks.slice(0, 120).map((m) => ({ ...m, type: m.type.slice(0, 30), label: m.label.slice(0, 200), value: m.value.slice(0, 200) })),
      });
      if (r.action?.sheet_key && typeof r.value === "string") typed.set(r.action.sheet_key, r.value);
      return (r.action as never) ?? null;
    },
    sheetValue: (key) => typed.get(key) ?? null,
    visionBudget: start.visionBudget,
    files: () => sheet?.files.map((f) => f.key) ?? [],
    progress: async (note) => {
      if (note === lastNote) return;
      lastNote = note;
      phase(note);
      void eng("progress", { note: note.slice(0, 300) }).catch(() => {});
    },
    onFilled: (f) => put({ id: f.id, label: label(f.label), kind: now.boxes.find((b) => b.id === f.id)?.kind ?? "text", value: f.value.slice(0, 300), state: "done" }),
    beforeNext: async (p) => {
      if (options.approval === "page" && now.boxes.length) {
        phase("check this page", "yours");
        const r = await app.ask({ kind: "page", page: now, next: p.label.slice(0, 60) });
        if (!r.yes) {
          held("pause");
          return false;
        }
        phase(`going on to the next page`);
      }
      return true;
    },
    signInYourself: () => false,
  });
  const title = async () => String((await app.run("main", "() => document.title", null).catch(() => "")) ?? "").slice(0, 300);

  // ---------- watching for the end of a step the student takes in the page ----------
  // read here on the phone and thrown away: nothing from these pages is kept or sent
  const peek = async (): Promise<Snapshot | null> => {
    try {
      await app.helper("main");
      return (await app.run("main", "() => window.__am.snapshot()", null)) as Snapshot;
    } catch {
      return null;
    }
  };
  const theirs = async (q: Ask & { kind: "check" | "payment" | "signin" }, minutes: number, over: (s: Snapshot) => boolean) => {
    let reply: Reply | null = null;
    void app.ask(q).then((r) => (reply = r));
    const end = Date.now() + minutes * 60_000;
    while (Date.now() < end && !reply && hold !== "stop" && hold !== "ivyward") {
      await sleep(1500);
      const s = await peek();
      if (s && over(s)) {
        // seen twice, a moment apart: a page half way through loading looks finished too
        await sleep(900);
        const again = await peek();
        if (again && over(again)) {
          show({ kind: "asked", on: false });
          return true;
        }
      }
    }
    show({ kind: "asked", on: false });
    return !!(reply as Reply | null)?.yes;
  };

  // ---------- the student had the page: what they changed is learned before the agents go on ----------
  const learn = async () => {
    const mine = [...pages.slice(-2).flatMap((p) => p.boxes), ...now.boxes].filter((b) => b.state === "done" && b.kind !== "file" && !PRIVATE.test(b.label));
    if (!mine.length) return;
    const read = ((await app.run("main", readBack.toString(), mine.map((b) => b.id)).catch(() => null)) ?? {}) as Record<string, string | null>;
    const items = mine.filter((b) => read[b.id] != null && read[b.id]!.trim() && read[b.id]!.trim() !== b.value.trim()).map((b) => ({ label: b.label, value: read[b.id]!.trim().slice(0, 2000) }));
    for (const b of mine) if (items.some((i) => i.label === b.label)) put({ ...b, value: read[b.id]!.trim().slice(0, 300), state: "yours" });
    if (items.length) await api("/api/runner/panel", { op: "corrections", application, host: await host(), items: items.slice(0, 60) }).catch(() => {});
  };
  const waitWhileHeld = async () => {
    while (hold === "mine" || hold === "pause" || hold === "away") {
      if (hold === "mine") {
        const u = await app.url();
        const k = pageKey(u, await title());
        if (lastPress && k && lastPress.page !== k) {
          humanSteps.push(lastPress);
          lastPress = null;
        }
        await app.run("main", watchPresses.toString(), null).catch(() => {});
        const said = (await app.run("main", takePress.toString(), null).catch(() => null)) as string | null;
        if (said) lastPress = { page: k, button: said };
      }
      await sleep(600);
    }
  };

  // the page arrived somewhere. the school's own site, a system only schools can use, a sign-in or a payment provider:
  // fine, by whose address it is and never by what it looks like (lib/site-trust). anywhere else holds the run, and
  // nothing is typed there, until Ivyward knows the site or the student says it's part of it
  const went = (url: string) => {
    const h = hostOf(url);
    if (!h || hold || !home || PAY_HOST.test(h) || allow.has(siteOf(h)) || onApplicationSite(url, home.url, home.state)) return;
    strange = url;
    held("site");
  };

  // ---------- the run ----------
  const end = (how: (Show & { kind: "end" })["how"], note: string) => show({ kind: "end", how, note });
  const go = async () => {
    phase("getting your application ready");
    const start = await eng<Start>("start", { claim: true, on: "phone" });
    if (start.stop) return end("later", start.stop);
    school = start.school;
    email = start.accountEmail;
    canGoBack = options.handBack && !!start.backToCloud;
    home = { url: start.portalUrl ?? start.url, state: start.state };
    page = phonePage(guarded, async (selector, frame) => show({ kind: "look", frame, selector }));
    const hands = withHands(page);
    phase(`opening ${school}'s site`);
    void files().catch(() => {}); // the documents' names, for later
    if (hostOf(await app.url()) !== hostOf(start.url)) await page.goto(start.url, { timeout: 45_000 }).catch(() => null);
    let state: EngineState = { ...start.state };

    for (let round = 0; round < 40; round++) {
      let outcome: Outcome = { kind: "continue", note: "" };
      let filled = 0;
      went(await app.url()); // they may have left it somewhere else while it was theirs
      await app.run("main", watchReplies.toString(), null, "page").catch(() => {});
      try {
        if (!hold && !owed) ({ state, outcome, filled } = await runEngine(hands, deps(start, state), state, RUN_MS));
      } catch (e) {
        const m = String((e as Error)?.message ?? e);
        outcome = /AI is paused/i.test(m) ? { kind: "failed", note: "AI is paused until it is back" } : { kind: "failed", note: `the agents hit a problem on your phone: ${m.slice(0, 160)}` };
      }
      // the Submit button was shown but never pressed: this wasn't a submission
      if (notPressed) {
        notPressed = false;
        final = false;
        state = { ...state, submitClicked: false };
      }

      if (hold || owed) {
        const why = hold || owed;
        if (why === "site") {
          hold = owed = "";
          const h = hostOf(strange);
          // another site of this school's, or a partner university's: on file, so nobody has to be asked
          const { ours } = await eng<{ ours: boolean }>("school_site", { url: strange.slice(0, 2000) }).catch(() => ({ ours: false }));
          if (!ours) phase(`is ${h} part of ${school}'s application?`, "yours");
          const r = ours ? { yes: true } : await app.ask({ kind: "site", host: h });
          if (r.yes) {
            allow.add(siteOf(h));
            phase("carrying on");
          } else {
            await app.back().catch(() => {});
            await app.wait(20_000, 500).catch(() => {});
            state = { ...state, navHistory: [...(state.navHistory ?? []), `the applicant said ${h} isn't part of this application: went back`].slice(-12) };
          }
          continue;
        }
        if (why === "stop" || why === "ivyward") {
          const mine = why === "stop";
          if (mine) await eng("finish", { state, url: await app.url(), outcome: { kind: "needs_you", reason: "phone", note: "you stopped it on your phone. Carry on when you're ready" } }).catch(() => {});
          return end("stopped", mine ? "Your place is kept. Carry on whenever you like." : "Paused in Ivyward.");
        }
        await eng("save", { state, url: await app.url() }).catch(() => {});
        if (hold) phase(why === "mine" ? "the page is yours" : "paused", why === "mine" ? "yours" : "paused");
        await waitWhileHeld();
        if (hold) continue; // stopped while it was held
        if (why === "mine") await learn().catch(() => {});
        owed = "";
        if (humanSteps.length) state = { ...state, route: [...(state.route ?? []).filter((x) => !humanSteps.some((y) => y.page === x.page)), ...humanSteps.splice(0)].slice(-80) };
        state = { ...state, samePageCount: 0, lastFingerprint: undefined };
        phase("carrying on");
        continue;
      }

      const url = await app.url();
      if (outcome.kind === "continue" && canGoBack && (state.signedIn || state.accountAt) && state.formPages?.length) {
        canGoBack = false; // asked once: if the cloud can't take it, the phone goes on to the end
        const r = await eng<{ ok?: boolean }>("to_cloud", { state, url }).catch(() => ({ ok: false }));
        if (r.ok) return end("cloud", `You're signed in to ${school}. The agents carry on from here without your phone.`);
      }
      const fin = await eng<{ stop?: string; paused?: boolean; note?: string }>("finish", { state, url, filled, host: hostOf(url) || undefined, outcome }).catch(() => ({}) as { stop?: string; paused?: boolean; note?: string });
      if (fin.stop) return end("later", fin.stop);
      if (outcome.kind === "continue") continue;
      if (outcome.kind === "submitted") {
        await newPage("", "");
        return end("sent", outcome.note);
      }
      if (outcome.kind === "wait") {
        phase(plain(outcome.note), "waiting");
        const until = Date.now() + Math.min(outcome.seconds, 30 * 60) * 1000;
        while (Date.now() < until && !hold && !mailCode) await sleep(1000);
        continue;
      }
      if (outcome.kind === "failed") return end("later", plain(fin.note ?? outcome.note));

      // the student's turn, right here
      const again = async (note: string, more: Partial<EngineState> = {}) => {
        state = { ...state, samePageCount: 0, lastFingerprint: undefined, ...more };
        await eng("progress", { note }).catch(() => {});
        phase("carrying on");
        await sleep(800);
      };
      const k = outcome.reason;
      if (k === "question") {
        const open = await api<{ questions: { id: string; question: string; options: string[] }[] }>(`/api/runner/panel?application=${application}`);
        if (open.questions.length) {
          phase(open.questions.length === 1 ? "one question for you" : `${open.questions.length} questions for you`, "yours");
          const r = await app.ask({ kind: "questions", items: open.questions });
          if (!r.yes) return end("yours", "Answer these when you can. Your place is kept.");
          for (const a of r.answers ?? []) await api("/api/runner/panel", { op: "answer", id: a.id, answer: a.answer });
        }
        await again("carrying on with your answers", { questions: [], missing: [], decided: [] });
        continue;
      }
      if (k === "captcha" || k === "payment" || k === "login") {
        const from = await app.url();
        phase(k === "payment" ? `pay ${school}'s fee here` : k === "login" ? `sign in to ${school}` : "a quick check for you", "yours");
        const done = await theirs({ kind: k === "payment" ? "payment" : k === "login" ? "signin" : "check" }, k === "payment" ? 45 : 20, (s) =>
          k === "payment" ? s.confirmation || (!s.payment && s.url !== from && !PAY_HOST.test(hostOf(s.url))) : k === "login" ? classify(s) !== "login" : !s.captcha && !isBlockPage(s),
        );
        if (!done) return end("yours", k === "payment" ? `Pay ${school}'s fee when you're ready. Everything else is filled in.` : "This step is waiting for you. Your place is kept.");
        await again("carrying on after your step");
        continue;
      }
      if (k === "review") {
        const r = await app.ask({ kind: "review", pages, problem: plain(outcome.note).replace(/^held before submitting:\s*/i, "").replace(/\. Fix it on [\s\S]*$/, "") });
        if (!r.yes) return end("yours", "Your application is filled in and waiting. Nothing was sent.");
        await again("carrying on after your check");
        continue;
      }
      // the site refuses the phone's browser as well (some only let Google sign-ins through a full browser)
      if (k === "blocked") return end("computer", fin.note ?? plain(outcome.note));
      if (k === "stuck" || k === "account" || k === "verification" || k === "personal") {
        const r = await app.ask({ kind: "stuck", note: fin.note ?? plain(outcome.note) });
        if (!r.yes) return end("yours", "Your place is kept. Carry on whenever you like.");
        await again("carrying on after your step");
        continue;
      }
      return end("yours", fin.note ?? plain(outcome.note));
    }
    end("later", "The agents have been on this form a long time. They'll look at it again.");
  };

  return {
    done: go().catch((e) => end("later", plain(String((e as Error)?.message ?? e)))),
    went,
    said: (text) => page?.said(text),
    code: (text) => {
      const c = text.replace(/\s+/g, "").slice(0, 40);
      if (c) mailCode = c;
      show({ kind: "code", school, email, on: (codeCard = false) });
    },
    hold: held,
    carryOn: () => {
      if (hold === "mine" || hold === "pause" || hold === "away") hold = "";
    },
    stop: () => {
      hold = owed = "stop";
    },
  };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// one part of a date (2031-08-14) for a list or a little box of days, months or years
function partOf(x: PageField, iso: string): Fill {
  const [y, m, d] = iso.split("-").map(Number);
  const n = x.part === "year" ? y : x.part === "month" ? m : d;
  const fits = (o: string) => Number(o) === n || (x.part === "month" && o.trim().toLowerCase().startsWith(MONTHS[m - 1])) || (x.part === "year" && Number(o) === y % 100);
  const option = (x.options ?? []).find(fits);
  return option ? { id: x.id, action: "choose", option, source: "student" } : { id: x.id, action: "fill", value: x.part === "year" ? String(y) : String(n).padStart(2, "0"), source: "student" };
}

const plain = (s: string) => {
  const t = s.replace(/\s+/g, " ").trim().slice(0, 300);
  return t ? t[0].toUpperCase() + t.slice(1) : t;
};

// ---------- in-page helpers (sent to the page as text: no outer names) ----------
function readBack(ids: string[]) {
  const am = (window as unknown as { __am?: { byId?(i: string): Element | null } }).__am;
  const out: Record<string, string | null> = {};
  for (const id of ids) {
    const el = am?.byId?.(id) as HTMLInputElement | HTMLSelectElement | null | undefined;
    if (!el) out[id] = null;
    else if (el instanceof HTMLSelectElement) out[id] = el.selectedIndex >= 0 ? el.options[el.selectedIndex].text.trim() : "";
    else if (el.type === "checkbox") out[id] = el.checked ? "ticked" : "";
    else if (el.type === "radio") {
      const group = el.name ? Array.from(document.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${CSS.escape(el.name)}"]`)) : [el];
      const on = group.find((g) => g.checked);
      out[id] = on ? (on.labels?.[0]?.textContent ?? on.value).trim() : "";
    } else if (el.type === "file" || el.type === "password") out[id] = null;
    else out[id] = String(el.value ?? "");
  }
  return out;
}
// the button the student pressed last (its words only), so the next applicant's agents know the way through
function watchPresses() {
  const w = window as unknown as { __ivPress?: { last: string | null } };
  if (w.__ivPress) return;
  const keep = (w.__ivPress = { last: null as string | null });
  document.addEventListener(
    "click",
    (e) => {
      const el = (e.target as Element | null)?.closest?.("a, button, input[type=submit], input[type=button], [role=button]") as HTMLElement | null;
      if (!el) return;
      const said = ((el as HTMLInputElement).value && el.tagName === "INPUT" ? (el as HTMLInputElement).value : el.innerText || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 80);
      if (said) keep.last = said;
    },
    true,
  );
}
function takePress() {
  const k = (window as unknown as { __ivPress?: { last: string | null } }).__ivPress;
  const last = k?.last ?? null;
  if (k) k.last = null;
  return last;
}
// what the school's server said when it refused a save, noted in the page (nothing of the student's is read)
function watchReplies() {
  const w = window as unknown as { __ivNet?: boolean; fetch: typeof fetch };
  if (w.__ivNet) return;
  w.__ivNet = true;
  const push = (status: number, ct: string, text: string) => {
    try {
      const el = document.documentElement;
      const a = JSON.parse(el.dataset.ivNet || "[]");
      a.push([status, ct, String(text).slice(0, 4000)]);
      el.dataset.ivNet = JSON.stringify(a.slice(-6));
    } catch {
      /* nothing to note */
    }
  };
  const f = w.fetch;
  w.fetch = async function (this: unknown, ...args: Parameters<typeof fetch>) {
    const r = await f.apply(this, args);
    if (r.status >= 400) r.clone().text().then((t) => push(r.status, r.headers.get("content-type") || "", t), () => {});
    return r;
  } as typeof fetch;
  const send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (this: XMLHttpRequest, ...a: Parameters<XMLHttpRequest["send"]>) {
    this.addEventListener("loadend", () => {
      try {
        if (this.status >= 400) push(this.status, this.getResponseHeader("content-type") || "", typeof this.response === "string" ? this.response : this.responseText || "");
      } catch {
        /* a binary reply */
      }
    });
    return send.apply(this, a);
  };
}
function takeReplies() {
  const el = document.documentElement;
  const v = el.dataset.ivNet || "[]";
  delete el.dataset.ivNet;
  return v;
}
async function refused(app: PhoneApp): Promise<string[]> {
  try {
    const v = JSON.parse(String((await app.run("main", takeReplies.toString(), null)) ?? "[]")) as [number, string, string][];
    return v.map(([st, ct, t]) => netError(st, t, ct)).filter((x): x is string => !!x);
  } catch {
    return [];
  }
}
