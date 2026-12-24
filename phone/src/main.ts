// the engine as one file for the apps. JavaScriptCore (and Android's sandbox) has no web page around it: no timers, no
// URL, no fetch. the app gives one function, __send(id, name, json), and answers with __done(id, ok, json); everything
// else is built on that. the app starts a run and passes on what happens with __event(json)
import type { PhoneApp, Reply } from "./app";
import { HANDS } from "./hands";
import { type Run, type RunOptions, runOnPhone } from "./run";
import { TinyURL } from "./url";

declare const __send: (id: number, name: string, json: string) => void;
const g = globalThis as unknown as Record<string, unknown>;

let last = 0;
const waiting = new Map<number, { yes: (v: unknown) => void; no: (e: Error) => void }>();
const call = <T>(name: string, args: unknown = {}) =>
  new Promise<T>((yes, no) => {
    const id = ++last;
    waiting.set(id, { yes: yes as (v: unknown) => void, no });
    __send(id, name, JSON.stringify(args ?? null));
  });
g.__done = (id: number, ok: boolean, json: string) => {
  const w = waiting.get(id);
  if (!w) return;
  waiting.delete(id);
  const v = json ? JSON.parse(json) : null;
  if (ok) w.yes(v);
  else w.no(new Error(typeof v === "string" ? v : "the app couldn't do that"));
};

// ---------- what a web page would have had ----------
if (!g.URL) g.URL = TinyURL;
if (!g.setTimeout) {
  let n = 0;
  const live = new Set<number>();
  g.setTimeout = (f: (...a: unknown[]) => void, ms = 0, ...a: unknown[]) => {
    const id = ++n;
    live.add(id);
    void call("timer", { ms: Math.max(0, Math.round(ms)) }).then(() => {
      if (live.delete(id)) f(...a);
    });
    return id;
  };
  g.clearTimeout = (id: number) => live.delete(id);
}
if (!g.console) g.console = { log() {}, warn() {}, error() {}, info() {}, debug() {} };

const app: PhoneApp = {
  frames: () => call("frames"),
  run: (frame, source, arg, world) => call("run", { frame, source, arg: arg ?? null, world: world ?? "agents" }),
  helper: (frame) => call("helper", { frame }),
  url: () => call("url"),
  load: (url, timeout) => call("load", { url, timeout }),
  wait: (timeout, quiet) => call("wait", { timeout, quiet }),
  back: () => call("back"),
  shot: () => call("shot"),
  attach: (frame, selector, handle, name, mime) => call("attach", { frame, selector, handle, name, mime }),
  tapIn: (frame, selector, text) => call("tapIn", { frame, selector, text }),
  api: (path, o) => call("api", { path, method: o?.method ?? "GET", body: o?.body ?? null }),
  fetchFile: (path) => call("file", { path }),
  ask: (q) => call<Reply>("ask", q),
  secret: (host, boxes) => call("secret", { host, boxes }),
  press: (target) => call("press", target),
  show: (e) => void call("show", e).catch(() => {}),
};

let run: Run | null = null;
type Event =
  | { kind: "start"; application: string; options: RunOptions }
  | { kind: "went"; url: string }
  | { kind: "said"; text: string }
  | { kind: "code"; text: string }
  | { kind: "hold"; why: "mine" | "pause" | "away" }
  | { kind: "carry on" }
  | { kind: "stop" };
g.__event = (json: string) => {
  const e = JSON.parse(json) as Event;
  if (e.kind === "start") run = runOnPhone(app, e.application, e.options);
  else if (e.kind === "went") run?.went(e.url);
  else if (e.kind === "said") run?.said(e.text);
  else if (e.kind === "code") run?.code(e.text);
  else if (e.kind === "hold") run?.hold(e.why);
  else if (e.kind === "carry on") run?.carryOn();
  else if (e.kind === "stop") run?.stop();
};
// the functions the app runs in the page itself (where a box is, typing a number it alone knows, a real press)
g.__hands = JSON.stringify(HANDS);
