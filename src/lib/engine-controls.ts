// working the controls that aren't plain boxes. every school buys its form from someone else, so a question can be a
// list that only opens when pressed, a box that searches as you type, a calendar, one date in three parts, a phone
// number with a flag beside it, a page of rich text, or a square that is only a drawing. nothing here knows a school or
// a widget kit: each is worked the way a person would (open it, look, type a little, press the choice) and every answer
// is read back from the page. an answer that didn't take, or that no choice matches, is cleared and left for the next
// pair of eyes: an empty box gets asked about, a wrong answer goes to a university
import type { EngineFile, EngineFrame, EnginePage as Page } from "@/lib/engine-page";
import type { EngineState } from "@/lib/engine-types";
import type { Fill, PageField } from "@/lib/runner-map";
import { namesFor, nearest, sameOption, shownAs } from "@/lib/same-answer";
import { frameOf, sleep } from "@/lib/engine-acts";
import { splitPhone } from "@/lib/dial-codes";
import { DATE_COMPLAINT, dateAs } from "@/lib/engine-words";

type Opt = { id: string; text: string; on: boolean; off: boolean };
type List = { opts: Opt[]; busy: boolean; none: boolean; box: string | null; partial?: boolean; sig: string; gone?: boolean };
type Begun = { press: string; box: string; shows: string; open: boolean };
type DateBox = { type: string; readOnly: boolean; placeholder: string; value: string; near: string; attrs: string; lang: string; maxLength: number; bad: boolean };
type Cell = { id: string; n: number };
type Calendar = { fresh: boolean; y: number | null; m: number | null; days: Cell[]; years: Cell[]; months: Cell[]; chosen: { y: number; m: number; d: number } | null; ySel?: string | null; mSel?: string | null; yBox?: string | null; title: string | null; prev: string | null; next: string | null; prevYear: string | null; nextYear: string | null; done?: string | null };

// how it went. unfit: the list was read and none of its choices is this answer
export type Put = { ok: boolean; shows?: string; unfit?: string[] };
const FAILED: Put = { ok: false };

const sel = (id: string) => `[data-am-id="${id}"]`;
const flat = (t: string) => t.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9+]+/g, " ").trim();
const digits = (t: string) => t.replace(/\D/g, "");

// one act of the page's own helper. null when the page moved on or redrew
const am = <R>(page: Page, name: string, ...args: unknown[]): Promise<R | null> => amIn<R>(frameOf(page), name, ...args);
function amIn<R>(frame: EngineFrame, name: string, ...args: unknown[]): Promise<R | null> {
  return frame
    .evaluate(
      (a: { name: string; args: unknown[] }) => {
        const w = window as unknown as { __am?: Record<string, (...x: unknown[]) => unknown> };
        return (w.__am && w.__am[a.name] ? w.__am[a.name](...a.args) : null) as never;
      },
      { name, args },
    )
    .catch(() => null) as Promise<R | null>;
}
// a real click, or every event a hand makes when something is in the way of one
const tap = (page: Page, id: string) =>
  frameOf(page)
    .click(sel(id), { timeout: 2_500 })
    .then(() => true, () => am<boolean>(page, "press", id));

// ---- lists
// the choice that is this answer, among those on offer. sure: 3 for a list that hasn't all been seen, where the answer
// itself may still be to come. a choice that's only the nearest is never taken here: the agent looks at those, or the applicant
function fit(want: string, opts: Opt[], sure: 2 | 3 = 2): Opt | null {
  const live = opts.filter((o) => !o.off);
  const w = flat(want);
  const exact = live.find((o) => flat(o.text) === w);
  if (exact) return exact;
  const best = sameOption(want, live.map((o) => o.text), sure);
  if (best) return live.find((o) => o.text === best) ?? null;
  // lists that take what isn't on them say so with the words themselves: Add "University of Lagos"
  return live.find((o) => /^\W*(add|create|use|enter|other)\b/i.test(o.text) && flat(o.text).includes(w) && o.text.length < want.length + 24) ?? null;
}
// what to type to find it: all of it, its other names, its most telling word, its first letters
function searches(want: string): string[] {
  const words = want.split(/[\s,/()-]+/).filter((w) => w.length > 3 && !/^(university|college|institute|school|state|states|republic|democratic|people'?s|federal|kingdom|united|north|south|east|west|northern|southern|eastern|western|with|from|degree)$/i.test(w));
  const telling = [...words].sort((a, b) => b.length - a.length)[0];
  return [...new Set([want, ...namesFor(want).slice(0, 2), telling ?? "", want.slice(0, 4).trim()])].filter((x) => x.length > 1);
}
async function openList(page: Page, id: string, ms: number): Promise<{ at: Begun; list: List } | null> {
  const at = await am<Begun>(page, "begin", id);
  if (!at) return null;
  // the ways a list opens: a press, a press with every event, its own arrow, the down key
  const ways = [
    () => tap(page, at.press),
    () => am(page, "press", at.press),
    async () => {
      const arrow = await am<string>(page, "opener", id);
      return arrow ? tap(page, arrow) : null;
    },
    () => am(page, "leave", id, "ArrowDown"),
  ];
  let list: List | null = null;
  // out already, or still out from when it was read: a press would only shut it
  if (at.open) {
    list = await am<List>(page, "look", id, 350);
    if (list && !list.gone && list.opts.length) return { at, list };
  }
  for (const [i, open] of ways.entries()) {
    await open();
    list = await am<List>(page, "look", id, i ? 450 : ms);
    if (!list || list.gone) return null;
    // choices, or a box to search for them in
    if (list.opts.length || list.none || list.box) return { at, list };
  }
  return list ? { at, list } : null;
}
// lists whose choices only exist once they're open: open each, read it, close it, so the answer is chosen from what is
// really there. what can't be read whole (a search box over thousands) is answered by typing
export async function readLists(page: Page, fields: PageField[], budgetMs = 25_000): Promise<void> {
  const until = Date.now() + budgetMs;
  for (const f of fields.filter((x) => (x.how === "list" || x.aria) && (x.options ?? []).filter(Boolean).length < 2).slice(0, 16)) {
    let texts: string[] = [];
    let some = false;
    if (Date.now() < until) {
      const o = await openList(page, f.id, f.combo ? 700 : 1_400);
      texts = o?.list.opts.map((x) => x.text) ?? [];
      some = !!o?.list.partial;
      if (some && !o?.list.box) {
        texts = (await am<string[]>(page, "readAll", f.id, 5_000)) ?? texts;
        some = texts.length >= 400;
      }
      await am(page, "shut", f.id);
    }
    if (texts.length && !some) {
      f.options = texts;
      await am(page, "keep", f.id, texts);
    } else if (f.type === "select") {
      f.type = "text";
      f.combo = true;
      delete f.options;
    }
  }
}
async function pressChoice(page: Page, id: string, hit: Opt, was: string): Promise<string | null> {
  const ok = (t: { ok: boolean; shows: string; changed?: boolean } | null) => !!t && (t.ok || (!!t.changed && shownAs(t.shows, hit.text)));
  await tap(page, hit.id);
  let t = await am<{ ok: boolean; shows: string; changed?: boolean }>(page, "took", id, hit.text, was, 1_000);
  if (ok(t)) return t!.shows || hit.text;
  // the list redrew under the press: find the same words again and press them with everything a hand makes
  const again = (await am<List>(page, "look", id, 350))?.opts.find((o) => o.text === hit.text);
  if (again) {
    await am(page, "press", again.id);
    t = await am(page, "took", id, hit.text, was, 900);
    if (ok(t)) return t!.shows || hit.text;
  }
  // a real list box the page keeps behind its own drawing
  if (await am<boolean>(page, "setNative", id, hit.text)) {
    t = await am(page, "took", id, hit.text, was, 600);
    if (ok(t)) return t!.shows || hit.text;
  }
  return null;
}
export async function chooseFrom(page: Page, id: string, want: string, opts: { free?: boolean } = {}): Promise<Put> {
  const opened = await openList(page, id, 1_200);
  if (!opened) return FAILED;
  const { at } = opened;
  let list = opened.list;
  if (at.shows && (flat(at.shows) === flat(want) || sameOption(want, [at.shows], 3))) {
    await am(page, "shut", id);
    return { ok: true, shows: at.shows };
  }
  const offered = new Set<string>();
  const see = (l: List) => {
    list = l;
    for (const o of l.opts) offered.add(o.text);
  };
  // down a list that's drawn a screenful at a time until the answer itself comes past. when all of it has gone by and it
  // hasn't, the answer with a note beside it ("Lagos (Nigeria)") will do: back up to that one
  const down = async (from: List, ms: number): Promise<Opt | null> => {
    const texts = new Set(from.opts.map((o) => o.text));
    let now: List | null = from;
    let all = !from.partial;
    for (const end = Date.now() + ms; !all && Date.now() < end; ) {
      const next: List | null = await am<List>(page, "more", id, now.opts[0]?.id);
      if (!next?.opts.length) {
        all = true;
        break;
      }
      now = next;
      see({ ...next, sig: list.sig });
      for (const o of next.opts) texts.add(o.text);
      const hit = fit(want, next.opts, 3);
      if (hit) return hit;
    }
    const near = all ? sameOption(want, [...texts]) : null;
    if (!near) return null;
    now = from.partial ? await am<List>(page, "more", id, now.opts[0]?.id, true) : now;
    for (const end = Date.now() + ms; now?.opts.length && Date.now() < end; now = await am<List>(page, "more", id, now.opts[0].id)) {
      const hit = now.opts.find((o) => o.text === near);
      if (hit) return hit;
    }
    return null;
  };
  see(list);
  let everListed = list.opts.length > 0 || list.none;
  let typed: string | null = null;
  let hit = fit(want, list.opts, list.partial || list.box ? 3 : 2);
  // a box to search in: type what's wanted, then less and less of it
  const found = new Set<string>();
  if (!hit && list.box) {
    let same = 0;
    for (const words of searches(want)) {
      typed = list.box ?? typed;
      if (!(await am<boolean>(page, "type", typed, words))) break;
      let next = await am<List>(page, "look", id, 2_400, list.sig);
      // some only search when told to
      if (next && !next.opts.length && !next.none && (await am<boolean>(page, "searchy", typed))) {
        await am(page, "leave", typed, "Enter");
        next = await am<List>(page, "look", id, 2_400, list.sig);
      }
      if (!next || next.gone) break;
      same = next.opts.length && next.sig === list.sig ? same + 1 : 0;
      if (!same) for (const o of next.opts) found.add(o.text);
      list = next;
      everListed ||= next.opts.length > 0 || next.none;
      hit = fit(want, next.opts, next.partial ? 3 : 2) ?? (next.partial && !same ? await down(next, 2_500) : null);
      // nothing ever comes up: a plain box after all, not worth five goes. or it lists the same whatever is typed: down it instead
      if (hit || !everListed || same > 1) break;
    }
    if (!hit && typed && everListed) {
      await am(page, "type", typed, "");
      see((await am<List>(page, "look", id, 700)) ?? list);
    }
  }
  if (!hit && list.opts.length) hit = fit(want, list.opts, list.partial ? 3 : 2) ?? (list.partial ? await down(list, 9_000) : null);
  if (hit) {
    const shows = await pressChoice(page, id, hit, at.shows);
    await am(page, "shut", id);
    if (shows !== null) return { ok: true, shows };
  }
  // no list ever came up under what was typed: the box takes the words themselves
  if (!hit && !everListed && typed && opts.free !== false) {
    await am(page, "type", typed, want);
    await am(page, "leave", id);
    await sleep(250);
    const shows = (await am<string>(page, "shows", id)) ?? "";
    if (flat(shows) === flat(want)) return { ok: true, shows };
  }
  if (typed) await am(page, "type", typed, "");
  await am(page, "shut", id);
  await am(page, "leave", id);
  return { ok: false, ...(hit ? {} : { unfit: nearest([want], [...new Set([...found, ...offered])], 60) }) };
}

// a plain-looking box that may suggest as it's typed in ("Institution", "City"): typed key by key, and the suggestion that
// is the answer pressed, since some forms only keep one of theirs. null: nothing came of it, the usual way does it
const SUGGESTS = /\b(school|college|university|institution|employer|company|organi[sz]ation|city|town|address|country|nationality|citizenship|language|occupation|major|field of study|course|programme?)\b/i;
async function putSuggested(page: Page, id: string, want: string): Promise<Put | null> {
  await am(page, "begin", id);
  if (!(await am<boolean>(page, "type", id, want))) return null;
  const list = await am<List>(page, "look", id, 650);
  const hit = list && !list.gone && list.opts.length ? fit(want, list.opts) : null;
  const shows = hit ? await pressChoice(page, id, hit, "") : null;
  if (list?.opts.length) await am(page, "shut", id);
  await am(page, "leave", id);
  if (shows !== null) return { ok: true, shows };
  const kept = (await am<string>(page, "shows", id)) ?? "";
  return flat(kept) === flat(want) ? { ok: true, shows: kept } : null;
}

// ---- a box with a search window of its own
type Found = { box: string | null; by: { id: string; text: string } | null; rows: { id: string; cells: string[] }[]; go: string | null; done: string | null; cancel: string | null; sig: string; text: number };
// "Look up Country": press the glass, search the window that opens (part of the page, or a page in a frame), press the
// line that is this answer. what the box holds afterwards is often a code ("NGA"): the line it came from was the check
async function putLookup(page: Page, field: PageField, want: string): Promise<Put> {
  const id = field.id;
  const home = frameOf(page);
  const was = (await am<string>(page, "shows", id)) ?? "";
  const glass = await am<string>(page, "seeker", id);
  if (!glass) return FAILED;
  // every frame there is now gets a mark, so the window's own frame is the one without
  for (const f of await page.frames()) await f.evaluate(() => void ((window as unknown as { __amWas?: boolean }).__amWas = true), undefined).catch(() => {});
  if (!(await tap(page, glass))) return FAILED;
  const there = async (): Promise<{ f: EngineFrame; w: Found } | null> => {
    for (const f of await page.frames()) {
      if (f.isMain || !/^(https?|about|blob)/.test(f.url())) continue;
      const known = await f.evaluate(() => !!(window as unknown as { __amWas?: boolean }).__amWas, undefined).catch(() => true);
      if (known) continue;
      await f.helper().catch(() => {});
      const w = await amIn<Found>(f, "seek", true);
      if (w && (w.box || w.rows.length)) return { f, w };
    }
    const w = await amIn<Found>(home, "seek", false);
    return w && (w.box || w.rows.length) ? { f: home, w } : null;
  };
  const until = async (ok: (x: { f: EngineFrame; w: Found } | null) => boolean, ms: number) => {
    let x = await there();
    for (let t = 0; !ok(x) && t < ms; t += 200) {
      await sleep(200);
      x = await there();
    }
    return x;
  };
  let at = await until((x) => !!x, 6_000);
  if (!at) return FAILED;
  const press = (f: EngineFrame, what: string) => f.click(sel(what), { timeout: 2_500 }).then(() => true, () => amIn<boolean>(f, "press", what));
  // the line one of whose cells is the answer, else the one line that reads like it
  const line = (w: Found) => {
    const names = [want, ...namesFor(want)].map(flat);
    const same = w.rows.find((r) => r.cells.some((c) => names.includes(flat(c))));
    if (same) return same;
    const texts = w.rows.map((r) => [...r.cells].sort((a, b) => b.length - a.length)[0]);
    const best = sameOption(want, texts);
    return best ? w.rows[texts.indexOf(best)] : undefined;
  };
  let hit = line(at.w);
  for (const words of hit || !at.w.box ? [] : searches(want)) {
    const { f, w }: { f: EngineFrame; w: Found } = at;
    if (w.by) await amIn(f, "setNative", w.by.id, w.by.text);
    if (!w.box || !(await amIn<boolean>(f, "type", w.box, words))) break;
    if (w.go) await press(f, w.go);
    else await amIn(f, "leave", w.box, "Enter");
    const next = await until((x) => !!x && x.w.sig !== w.sig && x.w.rows.length > 0, 4_000);
    if (!next) break;
    at = next;
    hit = line(at.w);
    if (hit) break;
  }
  if (!hit) {
    if (at.w.cancel) await press(at.f, at.w.cancel);
    await sleep(300);
    return { ok: false, ...(at.w.box ? {} : { unfit: nearest([want], at.w.rows.map((r) => r.cells.join(" · ")), 60) }) };
  }
  await press(at.f, hit.id);
  await sleep(300);
  const left = await there();
  if (left?.w.done) await press(left.f, left.w.done);
  // the window goes, and the page may send itself off and come back with the answer in the box
  for (let i = 0; i < 25; i++) {
    const shows = (await am<string>(page, "shows", id)) || (field.name ? await am<string>(page, "showsNamed", field.name) : "") || "";
    if (shows && (shows !== was || flat(shows) === flat(want))) return { ok: true, shows };
    await sleep(200);
  }
  return FAILED;
}

// ---- dates
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const PIECE = "(?:d{1,2}|t{1,2}|g{1,2}|m{1,4}|y{4}|y{2}|a{4}|j{4}|j{1,2})";
const SPELLED = new RegExp(`(?<![a-z])(${PIECE})([\\s./-]{1,2})(${PIECE})\\2(${PIECE})(?![a-z])`, "i");
const PHP = /^\s*([djmnMFYy])([\s./-]{1,2})([djmnMFYy])\2([djmnMFYy])\s*$/;
const TEMPLATE = /(?<!\d)(\d{1,4})([./-])(\d{1,2})\2(\d{1,4})(?!\d)/;
// a date written the way some words say to: "DD/MM/YYYY", "TT.MM.JJJJ", "jj/mm/aaaa", "d M Y", or an example date whose
// numbers give the order away. null when they say nothing about it
export function writtenAs(iso: string, says: string): string | null {
  const [, y, m, d] = iso.match(ISO)!;
  const part = (p: string): [string, string] => {
    const c = p[0].toLowerCase();
    if (c === "m") return ["m", p.length === 1 ? String(Number(m)) : p.length === 2 ? m : p.length === 3 ? SHORT[Number(m) - 1] : LONG[Number(m) - 1]];
    if (c === "y" || c === "a" || (c === "j" && p.length === 4)) return ["y", p.length === 2 ? y.slice(2) : y];
    return ["d", p.length === 1 ? String(Number(d)) : d];
  };
  const php = says.match(PHP);
  if (php && new Set([php[1], php[3], php[4]].map((x) => (/[dj]/.test(x) ? "d" : /[yY]/.test(x) ? "y" : "m"))).size === 3) {
    const one = (c: string) => ({ d, j: String(Number(d)), m, n: String(Number(m)), M: SHORT[Number(m) - 1], F: LONG[Number(m) - 1], Y: y, y: y.slice(2) })[c]!;
    return [one(php[1]), one(php[3]), one(php[4])].join(php[2]);
  }
  const sp = says.match(SPELLED);
  if (sp) {
    const [a, b, c] = [part(sp[1]), part(sp[3]), part(sp[4])];
    if (new Set([a[0], b[0], c[0]]).size === 3) return [a[1], b[1], c[1]].join(sp[2]);
  }
  // "day/month/year", "month/day/year": a box that spells its empty parts out
  const words = says.match(/\b(day|month|year|tag|monat|jahr|jour|mois|ann[eé]e)([./\s-])(day|month|year|tag|monat|jahr|jour|mois|ann[eé]e)\2(day|month|year|tag|monat|jahr|jour|mois|ann[eé]e)\b/i);
  if (words) return [words[1], words[3], words[4]].map((w) => (/^(day|tag|jour)$/i.test(w) ? d : /^mo/i.test(w) ? m : y)).join(words[2]);
  // "30 Sep 2027", "Sep 30, 2027"
  if (/\b\d{1,2}[\s-](jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s-,]+\d{4}\b/i.test(says)) return `${d}${/\d-[a-z]/i.test(says) ? "-" : " "}${SHORT[Number(m) - 1]}${/\d-[a-z]/i.test(says) ? "-" : " "}${y}`;
  if (/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{1,2},? \d{4}\b/i.test(says)) return `${SHORT[Number(m) - 1]} ${d}, ${y}`;
  const ex = says.match(TEMPLATE);
  if (ex) {
    const [a, b, c] = [ex[1], ex[3], ex[4]];
    if (a.length === 4) return [y, m, d].join(ex[2]);
    if (c.length === 4 && Number(a) > 12) return [d, m, y].join(ex[2]);
    if (c.length === 4 && Number(b) > 12) return [m, d, y].join(ex[2]);
  }
  return null;
}
// is what a box shows this date? "maybe" when 3/4/1994 could be read both ways
export function sameDate(shows: string, iso: string): "yes" | "no" | "maybe" {
  const [, y, m, d] = iso.match(ISO)!;
  const [Y, M, D] = [Number(y), Number(m), Number(d)];
  const t = shows.replace(/[\sT,]*\b\d{1,2}:\d{2}(:\d{2})?(\.\d+)?\s*([ap]\.?m\.?|z)?\b/gi, "").trim(); // without its time, if it shows one
  const whole = t.match(/(?<!\d)(\d{4})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})(?!\d)/);
  if (whole) return Number(whole[1]) === Y && Number(whole[2]) === M && Number(whole[3]) === D ? "yes" : "no";
  const word = flat(t).match(/\b[a-z]{3,}/g)?.map((w) => SHORT.findIndex((s) => w.startsWith(s.toLowerCase()))).find((i) => i >= 0);
  if (word !== undefined) {
    const n = t.match(/\d+/g)?.map(Number) ?? [];
    return word + 1 === M && n.includes(D) && (n.includes(Y) || n.includes(Y % 100)) ? "yes" : "no";
  }
  const three = t.match(/(?<!\d)(\d{1,2})\D{1,3}(\d{1,2})\D{1,3}(\d{4}|\d{2})(?!\d)/) ?? t.match(/^(\d{2})(\d{2})(\d{4})$/);
  if (!three) return "no";
  const [a, b, c] = three.slice(1).map(Number);
  if (c !== Y && c !== Y % 100) return "no";
  if (!((a === D && b === M) || (a === M && b === D))) return "no";
  return a === b || a > 12 || b > 12 ? "yes" : "maybe";
}
export async function putDate(page: Page, field: PageField, iso: string): Promise<Put> {
  if (!ISO.test(iso)) return FAILED;
  const id = field.id;
  const box = await am<DateBox>(page, "dateLook", id);
  if (!box) return FAILED;
  const read = async () => (await am<string>(page, "shows", id)) ?? "";
  const [y, m, d] = iso.split("-");
  const hint = await frameOf(page).evaluate((n: number) => (document.body?.innerText ?? "").slice(0, n), 20_000).catch(() => "");
  const guess = dateAs(iso, `${field.label} ${hint} ${await page.url()}`);
  // the page wouldn't have the date as it was typed last time ("Example date: 12/31/2000"): not the same way again
  const refused = DATE_COMPLAINT.test(hint.slice(0, 4_000)) && box.value !== guess;
  if (box.value && !refused && sameDate(box.value, iso) === "yes") return { ok: true, shows: box.value };
  // the browser's own date box behind the drawing (many kits use it on a phone): it takes the date whole
  if (/^(date|month|datetime-local)$/.test(box.type)) {
    const whole = box.type === "month" ? iso.slice(0, 7) : box.type === "date" ? iso : `${iso}T00:00`;
    await frameOf(page).fill(sel(id), whole, { timeout: 4_000 }).catch(() => {});
    await am(page, "leave", id);
    await sleep(120);
    const shows = await read();
    return { ok: shows.startsWith(whole.slice(0, 7)) && (box.type === "month" || sameDate(shows, iso) === "yes"), shows };
  }
  const type = async (text: string): Promise<string> => {
    const fr = frameOf(page);
    const typed = fr.typeKeys ? await fr.typeKeys(sel(id), text).then(() => true, () => false) : false;
    let shows = typed ? await read() : "";
    if (!shows) {
      await am(page, "type", id, text);
      await am(page, "leave", id, "Tab");
      await sleep(120);
      shows = await read();
    }
    return shows;
  };
  const clear = async () => {
    await am(page, "type", id, "");
    await am(page, "leave", id);
  };
  // the order it says it wants: in the box, on it, beside it, then anywhere on the page
  const says = [box.placeholder, ...box.attrs.split(/\s{2,}|(?<=\w)\s(?=[A-Za-z]{1,4}[./-])/), refused ? "" : box.value, field.label, box.near];
  let way = says.map((t) => writtenAs(iso, t)).find((t) => t && !(refused && t === box.value)) ?? (refused && guess !== iso ? guess : null);
  if (way && box.maxLength && way.length > box.maxLength && way.length === 10 && box.maxLength === 8) way = way.replace(iso.slice(0, 4), iso.slice(2, 4));
  if (!box.readOnly && way) {
    for (const text of [way, digits(way)]) {
      const shows = await type(text);
      // the box was given the order it asked for and kept what it was given
      if (sameDate(shows, iso) === "yes" || digits(shows) === digits(way)) return { ok: true, shows };
      await clear();
      if (/[a-z]/i.test(way)) break;
    }
  }
  // it doesn't say, or it wouldn't take typing: its calendar, where a day is a day
  const picked = await pickDay(page, id, iso);
  if (picked === "picked") {
    const shows = await read();
    if (sameDate(shows, iso) !== "no") return { ok: true, shows };
    await clear();
  }
  if (box.readOnly) return FAILED;
  const first = dayFirst(await page.url(), box.lang) ? [d, m, y] : [m, d, y];
  const other = first[0] === d ? [m, d, y] : [d, m, y];
  if (picked !== "none") {
    // it has a calendar we couldn't work: write the date each likely way, and see which the calendar opens on
    for (const text of [...new Set([guess === iso ? first.join("/") : guess, other.join("/"), first.join("."), iso])]) {
      let shows = await type(text);
      if (shows && sameDate(shows, iso) !== "no" && (await opensOn(page, id, iso))) {
        shows = await read();
        // closing some calendars puts the box back as it was before
        if (!shows) shows = await type(text);
        if (sameDate(shows, iso) !== "no") return { ok: true, shows };
      }
      await clear();
    }
  } else {
    let shows = await type(guess);
    if (sameDate(shows, iso) === "yes" || (sameDate(shows, iso) === "maybe" && digits(shows) === digits(guess))) return { ok: true, shows };
    // it moved the numbers into a shape of its own ("19/94/0314"): the shape says how, the site's country says the order
    const sep = shows.match(/^\d{1,2}([./\s-])\d{1,2}\1\d{4}$/)?.[1];
    if (sep) {
      way = first.join(sep);
      await clear();
      shows = await type(way);
      if (digits(shows) === digits(way)) return { ok: true, shows };
    }
    await clear();
  }
  // only a real key press will do
  const last = way ?? (guess === iso && picked !== "none" ? first.join("/") : guess);
  if (frameOf(page).byHand && (await frameOf(page).byHand!(sel(id), last).catch(() => false))) {
    let shows = await read();
    // it never said how it wants a date, and it has a calendar: the calendar has to agree with what was typed
    const sure = !!way || picked === "none" || (await opensOn(page, id, iso));
    if (sure && picked !== "none") shows = await read();
    if (sure && sameDate(shows, iso) !== "no") return { ok: true, shows };
  }
  await clear();
  return FAILED;
}
// where a site that doesn't say probably puts the day: first nearly everywhere, second in the united states
const dayFirst = (url: string, lang: string) => !(/^en-us$/i.test(lang) || /^[a-z]+:\/\/[^/]+\.(edu|us)([:/]|$)/i.test(url));

async function openCalendar(page: Page, id: string): Promise<Calendar | null> {
  // out of the box first: most open as it's entered, and a press while they're open shuts them
  await am(page, "leave", id);
  await faded(page);
  const at = await am<Begun>(page, "begin", id);
  if (!at) return null;
  for (const open of [
    () => tap(page, id),
    async () => {
      const b = await am<string>(page, "calButton", id);
      return b ? tap(page, b) : null;
    },
    () => am(page, "press", at.press),
    () => am(page, "leave", id, "ArrowDown"),
  ]) {
    if ((await open()) === null) continue;
    const c = await seeCalendar(page, 550);
    if (c) return c;
  }
  return null;
}
// the calendar once it has stopped moving: many slide or scroll to their month
async function seeCalendar(page: Page, ms: number): Promise<Calendar | null> {
  const face = (c: Calendar) => `${c.y}|${c.m}|${c.years.map((x) => x.id).join()}|${c.months[0]?.id}|${c.days[0]?.id}|${c.days.length}`;
  let last: Calendar | null = null;
  for (let t = 0; ; t += 100) {
    const c = await am<Calendar>(page, "cal");
    if (c?.fresh && last && face(c) === face(last)) return c;
    last = c?.fresh ? c : null;
    if (t >= ms && !last) return null;
    if (t >= ms + 900) return last;
    await sleep(100);
  }
}
async function closeCalendar(page: Page, id: string) {
  await am(page, "leave", id, "Escape");
  await am(page, "leave", id);
  await faded(page);
}
// gone before the next thing: a calendar still fading away looks like part of the page
async function faded(page: Page) {
  for (let i = 0; i < 6; i++) {
    await sleep(80);
    if (!(await am<Calendar>(page, "cal"))?.fresh) return;
  }
}
// does the calendar think this is the date? the check for a box that keeps whatever is typed, understood or not
async function opensOn(page: Page, id: string, iso: string): Promise<boolean> {
  const [Y, M, D] = iso.split("-").map(Number);
  let c = await openCalendar(page, id);
  // left on its years or months from last time: down to the days
  for (let i = 0; c && i < 3 && !c.days.length; i++) {
    const next: Cell | undefined = c.years.find((x) => x.n === Y) ?? c.months.find((x) => x.n === M);
    if (!next) break;
    await tap(page, next.id);
    c = await seeCalendar(page, 600);
  }
  if (c?.days.length) c = (await am<Calendar>(page, "cal", true)) ?? c;
  await closeCalendar(page, id);
  if (!c?.days.length) return false;
  if (c.chosen) return c.chosen.y === Y && c.chosen.m === M && c.chosen.d === D;
  const now = new Date();
  return c.y === Y && c.m === M && !(Y === now.getFullYear() && M === now.getMonth() + 1);
}
// open a box's calendar and press the day. "none" when it has no calendar, "lost" when the day couldn't be reached
async function pickDay(page: Page, id: string, iso: string): Promise<"picked" | "none" | "lost"> {
  const [Y, M, D] = iso.split("-").map(Number);
  let c = await openCalendar(page, id);
  if (!c) return "none";
  const until = Date.now() + 14_000;
  let zooms = 0;
  let last = "";
  let stuck = 0;
  for (let i = 0; c && i < 60 && Date.now() < until; i++) {
    const where = `${c.y}|${c.m}|${c.years.map((x) => x.n).join()}|${c.months.length}|${c.days.length}`;
    stuck = where === last ? stuck + 1 : 0;
    last = where;
    if (stuck > 2) break;
    if (c.years.length) {
      const hit = c.years.find((x) => x.n === Y);
      if (hit) await tap(page, hit.id);
      else {
        const turnTo = Y < Math.min(...c.years.map((x) => x.n)) ? (c.prev ?? c.prevYear) : (c.next ?? c.nextYear);
        if (!turnTo) break;
        await am(page, "turn", turnTo, 1);
      }
    } else if (c.months.length && !c.days.length && c.title && c.y && Math.abs(c.y - Y) > 3 && zooms < 3) {
      zooms++;
      await tap(page, c.title);
      await sleep(200);
    } else if (c.months.length && !c.days.length) {
      const arrow = !c.y || c.y === Y ? null : c.y > Y ? (c.prev ?? c.prevYear) : (c.next ?? c.nextYear);
      if (arrow) await am(page, "turn", arrow, Math.abs(c.y! - Y));
      else await tap(page, c.months.find((x) => x.n === M)?.id ?? "");
    } else if (!c.y || !c.m) break;
    else if (c.y === Y && c.m === M) {
      const day = c.days.find((x) => x.n === D);
      if (!day) break;
      await tap(page, day.id);
      await sleep(150);
      const left = await am<Calendar>(page, "cal");
      if (left?.done && left.fresh) {
        await tap(page, left.done);
        await sleep(150);
      }
      await closeCalendar(page, id);
      return "picked";
    } else {
      const months = (c.y - Y) * 12 + (c.m - M);
      const far = Math.abs(months);
      if (c.ySel && c.y !== Y && (await am<boolean>(page, "setNative", c.ySel, String(Y)))) await sleep(80);
      else if (c.mSel && c.y === Y && (await am<boolean>(page, "setMonth", c.mSel, M))) await sleep(80);
      else if (c.yBox && c.y !== Y && !stuck) {
        await am(page, "type", c.yBox, String(Y));
        await am(page, "leave", c.yBox, "Enter");
        await am(page, "leave", c.yBox);
        await sleep(120);
      }
      // a whole life away: up to the years and down again, if its heading does that
      else if (far > 14 && c.title && zooms < 3 && !(c.prevYear && far < 60)) {
        zooms++;
        await tap(page, c.title);
        await sleep(250);
      } else if (far >= 12 && c.prevYear && c.nextYear) await am(page, "turn", months > 0 ? c.prevYear : c.nextYear, Math.floor(far / 12));
      else {
        const arrow = months > 0 ? c.prev : c.next;
        if (!arrow) break;
        await am(page, "turn", arrow, Math.min(far, 150));
      }
    }
    await sleep(60);
    c = await seeCalendar(page, 600);
  }
  await closeCalendar(page, id);
  return "lost";
}
// a date drawn as three little parts in one frame
async function putParts(page: Page, id: string, iso: string): Promise<Put> {
  if (!ISO.test(iso)) return FAILED;
  type Part = { id: string; part: string | null; now: string; text: string };
  const want: Record<string, string> = { year: iso.slice(0, 4), month: iso.slice(5, 7), day: iso.slice(8, 10) };
  for (let go = 0; go < 2; go++) {
    for (const p of (await am<Part[]>(page, "partsOf", id)) ?? []) if (p.part && Number(p.now) !== Number(want[p.part])) await am(page, "typePart", p.id, want[p.part]);
    const after = ((await am<Part[]>(page, "partsOf", id)) ?? []).filter((p) => p.part);
    if (after.length >= 2 && after.every((p) => Number(p.now || digits(p.text)) === Number(want[p.part!]))) return { ok: true, shows: iso };
  }
  return FAILED;
}

// ---- phone numbers
async function putPhone(page: Page, id: string, value: string): Promise<Put> {
  type Tel = { value: string; codeId: string | null; native: boolean; code: string; says: string; options: string[]; values: string[] };
  const p = splitPhone(value);
  const look = () => am<Tel>(page, "telLook", id);
  const t = await look();
  if (!t) return FAILED;
  const type = async (text: string) => {
    await am(page, "type", id, text);
    await am(page, "leave", id);
    await sleep(120);
    return (await am<string>(page, "shows", id)) ?? "";
  };
  if (!p) {
    const shows = await type(value);
    return { ok: digits(shows) === digits(value), shows };
  }
  let code = t.code === p.calling;
  if (t.codeId && !code) {
    if (t.native) {
      const re = new RegExp(`\\+?\\s?\\(?\\b${p.calling}\\b`);
      const i = t.options.findIndex((o, k) => (flat(o).startsWith(flat(p.name)) || t.values[k]?.toUpperCase() === p.iso || flat(o) === flat(p.iso)) && !/^(select|choose)/i.test(o));
      const j = i >= 0 ? i : t.options.findIndex((o, k) => re.test(o) || digits(t.values[k] ?? "") === p.calling);
      if (j >= 0) code = !!(await am<boolean>(page, "setNative", t.codeId, t.options[j]));
    } else {
      const put = await chooseFrom(page, t.codeId, p.name, { free: false });
      code = put.ok || (await look())?.code === p.calling;
    }
    await sleep(120);
  }
  const right = (shows: string) => {
    const got = digits(shows);
    return got === p.calling + p.national || (code && (got === p.national || got === `0${p.national}`));
  };
  // with its country chosen beside it, the number as it's said at home; otherwise the whole of it
  for (const text of code ? [p.national, p.full, `0${p.national}`] : [p.full, p.full.slice(1)]) {
    const shows = await type(text);
    if (right(shows)) {
      // the picker went to another country while typing: not this number any more
      const after = await look();
      if (!after?.code || after.code === p.calling || digits(shows).startsWith(p.calling)) return { ok: true, shows };
    }
  }
  await type("");
  return FAILED;
}

// ---- editors, drawn boxes and file pickers
async function putRich(page: Page, id: string, text: string): Promise<Put> {
  const same = (t: string | null) => !!t && flat(t).replace(/ /g, "") === flat(text).replace(/ /g, "");
  const shows = await am<string>(page, "write", id, text);
  await sleep(150);
  // read again: an editor that keeps its own copy may put the old words back
  const after = await am<string>(page, "shows", id);
  if (same(after ?? shows)) return { ok: true, shows: after ?? "" };
  return FAILED;
}
async function press(page: Page, id: string): Promise<boolean> {
  const was = await am<string>(page, "lookOf", id);
  await tap(page, id);
  let t = await am<{ on: boolean; gone?: boolean }>(page, "turned", id, was, 700);
  if (t?.on || t?.gone) return true;
  await am(page, "press", id);
  t = await am(page, "turned", id, was, 700);
  return !!(t?.on || t?.gone);
}
async function putChoice(page: Page, id: string, option: string): Promise<Put> {
  const hit = await am<{ id: string; on: boolean }>(page, "chooseIn", id, option);
  if (!hit) return FAILED;
  return hit.on || (await press(page, hit.id)) ? { ok: true, shows: option } : FAILED;
}
// hand a file to a box, or to whatever opens the file picker
export async function putFile(page: Page, field: PageField, file: EngineFile): Promise<boolean> {
  const fr = frameOf(page);
  let ok = false;
  if (field.how === "opener") {
    ok = !!(await fr.uploadTo?.(sel(field.id), file).catch(() => false));
    // no picker came up: dropped on it, as from a desktop
    if (!ok) ok = await fr.setInputFiles(sel(field.id), file).then(() => true, () => false);
  } else ok = await fr.setInputFiles(sel(field.id), file).then(() => true, () => false);
  if (ok) await am(page, "gave", field.id);
  return ok;
}

// a section folded shut with empty questions inside ("Previous education ▸"): opened, one at a time, so they're answered
// like the rest. each is only ever opened once, so one that shuts itself again doesn't go on for ever
export async function unfold(page: Page, state: EngineState, s: { url: string; folded?: { id: string; label: string }[] }): Promise<boolean> {
  const key = (label: string) => `${s.url.split(/[?#]/)[0].slice(-80)}|${flat(label).slice(0, 60)}`;
  const shut = s.folded?.find((x) => !(state.unfolded ?? []).includes(key(x.label)));
  if (!shut) return false;
  state.unfolded = [...(state.unfolded ?? []), key(shut.label)].slice(-60);
  await tap(page, shut.id);
  await sleep(450);
  return true;
}

// put one answer in a control that isn't a plain box. null for a plain one: the usual way does it
export async function putIn(page: Page, field: PageField, f: Fill): Promise<Put | null> {
  if (f.action === "skip" || f.action === "upload") return null;
  if (f.action === "check") return field.how === "tick" ? { ok: await press(page, field.id) } : null;
  const want = f.action === "choose" ? f.option : f.value;
  switch (field.how) {
    case "choice":
      return putChoice(page, field.id, f.action === "choose" ? f.option : (sameOption(f.value, field.options ?? []) ?? f.value));
    case "date":
      return ISO.test(want) ? putDate(page, field, want) : null;
    case "parts":
      return putParts(page, field.id, want);
    case "tel":
      return /\d{5}/.test(digits(want)) ? putPhone(page, field.id, want) : null;
    case "rich":
      return putRich(page, field.id, want);
    case "datalist": {
      const text = sameOption(want, field.options ?? []) ?? want;
      await am(page, "type", field.id, text);
      await am(page, "leave", field.id);
      const shows = (await am<string>(page, "shows", field.id)) ?? "";
      return { ok: flat(shows) === flat(text), shows };
    }
    case "list":
      return chooseFrom(page, field.id, want);
    case "lookup": {
      const put = await putLookup(page, field, want);
      // its window wouldn't be worked: the words themselves, if the box will have them whole
      if (put.ok || put.unfit || (field.maxLength && field.maxLength < want.length) || !(await am<boolean>(page, "type", field.id, want))) return put;
      await am(page, "leave", field.id);
      await sleep(400);
      const shows = (await am<string>(page, "shows", field.id)) ?? "";
      if (flat(shows) === flat(want) && !(await am<DateBox>(page, "dateLook", field.id))?.bad) return { ok: true, shows };
      await am(page, "type", field.id, "");
      await am(page, "leave", field.id);
      return FAILED;
    }
    default:
      if (field.aria || field.combo) return chooseFrom(page, field.id, want);
      // an ordinary list or row of buttons, given the answer rather than which of its choices that is
      if ((field.type === "select" || field.type === "radio") && f.action === "fill") {
        const o = sameOption(want, field.options ?? []);
        if (!o) return { ok: false, unfit: nearest([want], field.options ?? [], 60) };
        const ok = field.type === "select" ? await am<boolean>(page, "setNative", field.id, o) : await am<boolean>(page, "apply", { id: field.id, action: "choose", option: o });
        return { ok: !!ok, shows: o };
      }
      return field.type === "text" && !field.part && want.length > 2 && want.length < 90 && !/\d{4}/.test(want) && SUGGESTS.test(field.label) ? putSuggested(page, field.id, want) : null;
  }
}
