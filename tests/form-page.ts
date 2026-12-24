// a made-up form page and somebody to answer it: shared by the tests of the controls and of the portal systems
import { createRequire } from "node:module";
import type { Browser } from "playwright-core";
import { fromPlaywright } from "@/lib/engine-page";
import { snap } from "@/lib/engine-acts";
import { unfold } from "@/lib/engine-controls";
import { applyFills } from "@/lib/engine-fill";
import { toSend, type Fill, type PageField } from "@/lib/runner-map";
import { sameOption } from "@/lib/same-answer";
import type { EngineDeps, EngineState } from "@/lib/engine-types";

const req = createRequire(import.meta.url);
let chromium: { launch(): Promise<Browser> } | null = null;
try {
  chromium = req("playwright").chromium;
} catch {
  chromium = null;
}

export const COUNTRIES = `const COUNTRIES = "Algeria,Angola,Argentina,Australia,Austria,Bangladesh,Belgium,Benin,Brazil,Cameroon,Canada,Chad,Chile,China,Colombia,Egypt,Ethiopia,France,Gambia,Germany,Ghana,Greece,Guinea,Hungary,India,Indonesia,Iran,Iraq,Ireland,Israel,Italy,Jamaica,Japan,Jordan,Kenya,Kuwait,Liberia,Libya,Malawi,Mali,Mexico,Morocco,Namibia,Nepal,Netherlands,Niger,Nigeria,Norway,Oman,Pakistan,Peru,Poland,Portugal,Qatar,Romania,Rwanda,Senegal,Sierra Leone,Somalia,South Africa,Spain,Sudan,Sweden,Switzerland,Tanzania,Togo,Tunisia,Turkey,Uganda,Ukraine,United Kingdom,United States,Uruguay,Vietnam,Yemen,Zambia,Zimbabwe".split(",");`;
export const page = (body: string, script: string) => `<!doctype html><html lang="en"><head><style>
  body{font:16px sans-serif;margin:24px} .q{margin:18px 0} .box{border:1px solid #888;height:34px;width:320px;line-height:34px;padding:0 8px;cursor:pointer}
  .menu{position:absolute;background:#fff;border:1px solid #888;width:320px;max-height:200px;overflow:auto;z-index:5} .menu div{padding:6px 8px;cursor:pointer}
  .cal{position:absolute;background:#fff;border:1px solid #888;padding:8px;z-index:5} .cal td,.cal button{padding:4px;cursor:pointer}
</style></head><body><h1>Application form</h1>${body}<script>const saved = {}; window.saved = saved; const $ = (s) => document.querySelector(s);
  const menuAt = (el) => { const m = document.createElement("div"); m.className = "menu"; const r = el.getBoundingClientRect(); m.style.left = r.left + scrollX + "px"; m.style.top = r.bottom + scrollY + "px"; document.body.append(m); return m; };
  ${COUNTRIES} ${script}</script></body></html>`;

export type Answers = [RegExp, string | true][];
type Routes = Record<string, (q: URLSearchParams) => string | Promise<string>>;
let browser: Promise<Browser> | null = null;
export const canRun = !!chromium;
export const shutBrowser = async () => void (await (await browser)?.close());

// open the page (its html, or routes under https://portal.test when it has frames or goes back to its server), give the
// answers, and return what the page itself kept
export async function answerAt(routes: Routes, url: string, answers: Answers, state: EngineState = {} as EngineState, goes = 1) {
  const p = await (await (browser ??= chromium!.launch())).newPage({ viewport: { width: 1000, height: 900 } });
  await p.route("https://portal.test/**", async (r) => {
    const u = new URL(r.request().url());
    const h = routes[u.pathname] as Routes[string] | undefined;
    return r.fulfill({ status: h ? 200 : 404, contentType: "text/html; charset=utf-8", body: h ? await h(u.searchParams) : "" });
  });
  await p.goto(`https://portal.test${url}`);
  const e = fromPlaywright(p);
  const deps = {
    map: async (fields: PageField[]) =>
      fields.map(toSend).map((f, i): Fill => {
        const v = answers.find(([re]) => re.test(f.label))?.[1];
        if (v === undefined) return { id: f.id, action: "skip", reason: "not known" };
        if (f.type === "file") return { id: f.id, action: "upload", file: String(v), source: "x" };
        if (v === true) return { id: f.id, action: "check", source: "x" };
        const { part } = fields[i];
        if (part && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
          const n = String(Number(v.split("-")[{ year: 0, month: 1, day: 2 }[part]]));
          const o = f.options?.length ? sameOption(n, f.options) : null;
          return o ? { id: f.id, action: "choose", option: o, source: "x" } : { id: f.id, action: "fill", value: n.padStart(2, "0"), source: "x" };
        }
        if ((f.type === "select" || f.type === "radio") && f.options?.length) {
          const o = sameOption(v, f.options);
          return o ? { id: f.id, action: "choose", option: o, source: "x" } : { id: f.id, action: "fill", value: v, source: "x" };
        }
        return { id: f.id, action: "fill", value: v, source: "x" };
      }),
    file: async (key: string) => ({ name: key, mime: "application/pdf", buffer: new Uint8Array([37, 80, 68, 70]) }),
  } as unknown as EngineDeps;
  const first = await snap(e);
  await applyFills(e, deps, first.fields as PageField[], state);
  // a page that redraws itself after each answer gets the rest on another go, as in a real run
  for (let i = 1; i < goes; i++) await applyFills(e, deps, (await snap(e)).fields as PageField[], state);
  const s = await snap(e);
  if (await unfold(e, state, s)) await applyFills(e, deps, (await snap(e)).fields as PageField[], state);
  const last = await snap(e);
  // what the page kept, or the page in its frame
  const saved = await p.evaluate(() => (window as unknown as { saved?: Record<string, unknown> }).saved ?? (window.frames[0] as unknown as { saved: Record<string, unknown> }).saved);
  await p.close();
  return { saved, first, last, state };
}
export const answer = (body: string, script: string, answers: Answers, state?: EngineState, goes?: number) => answerAt({ "/": () => page(body, script) }, "/", answers, state, goes);
