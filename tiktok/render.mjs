// Ivyward TikTok slideshows: tiktok/posts/<id>.json -> out/<id>/01.jpg, 02.jpg ... (1080x1920 JPEG, quality 92).
//
// The layouts copy what does well on TikTok (studied in ReelFarm's library, 7 Dec 2026), with our own words and photos:
//   tips   "8 brutally honest ... tips": photo hook in big outlined colour text, then numbered tips (outlined heading,
//          body on dark line boxes), an app slide (Ivyward screenshot under red line boxes)
//   grid   "how to study smart...": 2x2 photo grid hook in white outlined text, then clean cards with arrow bullets
//   label  one idea per photo, serif text on white line boxes (TikTok's "background" text style)
// Every slide keeps its text inside TikTok's safe area: clear of the caption at the bottom and the buttons on the right.
//
// Images are https URLs (downloaded first) or paths relative to the post file. A "shot" is a page we capture
// ourselves at phone size (our own site), for the app slides.
//
// Usage: node render.mjs [post.json ...]   (default: every post in posts/ that has no out/<id>/ yet; --all for all)
import { createRequire } from "node:module";
import { mkdir, readFile, readdir, writeFile, access } from "node:fs/promises";
import { dirname, join, resolve, basename } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(process.env.TT_OUT || join(HERE, "out"));
const W = 1080, H = 1920;
const FONT = (pkg, file) => pathToFileURL(join(HERE, "node_modules/@fontsource", pkg, file)).href;
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// *word* highlights a word in the accent colour (as TikTok creators do); a blank line starts a new paragraph
const rich = (s, cls = "hl") => esc(s).replace(/\*([^*]+)\*/g, `<span class="${cls}">$1</span>`);
const lines = (s, cls) => String(s ?? "").split(/\n/).map((l) => (l.trim() ? `<span class="${cls}">${rich(l)}</span>` : "")).join("<br>");

const BASE = `
<link rel="stylesheet" href="${FONT("tiktok-sans", "index.css")}">
<link rel="stylesheet" href="${FONT("tiktok-sans", "700.css")}">
<link rel="stylesheet" href="${FONT("tiktok-sans", "800.css")}">
<link rel="stylesheet" href="${FONT("cormorant-garamond", "500.css")}">
<link rel="stylesheet" href="${FONT("cormorant-garamond", "600.css")}">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: #111; }
  body { font-family: "TikTok Sans", sans-serif; color: #fff; position: relative; -webkit-font-smoothing: antialiased; }
  .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .shade { position: absolute; inset: 0; }
  .safe { position: absolute; left: 70px; right: 150px; top: 230px; bottom: 420px; display: flex; flex-direction: column; align-items: center; text-align: center; }
  .outline { text-shadow: 0 0 2px #000, 3px 3px 0 #000, -3px -3px 0 #000, 3px -3px 0 #000, -3px 3px 0 #000, 0 4px 0 #000, 0 -4px 0 #000, 4px 0 0 #000, -4px 0 0 #000, 0 6px 14px rgba(0,0,0,.45); }
  .box { box-decoration-break: clone; -webkit-box-decoration-break: clone; border-radius: 14px; padding: 4px 18px; line-height: 1.42; }
</style>`;

const img = (src, pos) => (src ? `<img class="bg" src="${src}" style="object-position:${pos || "50% 50%"}">` : "");

const LAYOUTS = {
  // ---- tips -----------------------------------------------------------------------------------------------------
  "tips.hook": (s, p) => `
    ${img(s.image, s.pos)}<div class="shade" style="background:linear-gradient(180deg,rgba(0,0,0,.15),rgba(0,0,0,.05) 40%,rgba(0,0,0,.35))"></div>
    <div class="safe" style="justify-content:center;padding-bottom:120px">
      <h1 class="outline" style="font-weight:800;font-size:${s.size || 92}px;line-height:1.08;color:${p.accent}">${rich(s.text)}</h1>
      ${s.sub ? `<p class="outline" style="margin-top:28px;font-weight:700;font-size:40px;line-height:1.25">${rich(s.sub)}</p>` : ""}
    </div>`,
  "tips.tip": (s, p) => `
    ${img(s.image, s.pos)}<div class="shade" style="background:rgba(0,0,0,.22)"></div>
    <div class="safe" style="top:200px">
      <h2 class="outline" style="font-weight:800;font-size:${s.size || 70}px;line-height:1.1;color:${p.accent}">${rich(s.heading)}</h2>
      <p style="margin-top:40px;font-weight:600;font-size:${s.bodySize || 44}px;max-width:860px">${lines(s.body, "box dark")}</p>
    </div>
    <style>.dark{background:rgba(18,18,20,.72)} .hl{color:${p.accent}}</style>`,
  // the app: the screen itself as a phone-sized card in the lower half, over a dimmed blur of the same screen, so the
  // red line boxes above it never sit on the page's own text
  "tips.app": (s, p) => `
    ${s.image ? `<img class="bg" src="${s.image}" style="object-position:50% 0%;filter:blur(26px) brightness(.42) saturate(1.2);transform:scale(1.15)">` : ""}
    ${s.image ? `<div style="position:absolute;left:50%;top:${s.cardTop || 900}px;width:${s.cardWidth || 640}px;transform:translateX(-50%) rotate(${s.tilt ?? -2}deg);border-radius:44px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.55);border:8px solid #111">
      <img src="${s.image}" style="display:block;width:100%;height:${s.cardHeight || 1000}px;object-fit:cover;object-position:50% 0%"></div>` : ""}
    <div class="safe" style="top:200px;bottom:${1920 - (s.cardTop || 900) + 30}px">
      ${s.heading ? `<p style="font-weight:800;font-size:${s.size || 56}px;line-height:1.45">${lines(s.heading, "box red")}</p>` : ""}
      <div style="margin-top:34px;display:flex;flex-direction:column;gap:18px;align-items:center">${(s.labels || []).map((l) => `<p style="font-weight:700;font-size:${s.bodySize || 42}px;line-height:1.42;max-width:820px"><span class="box red">${rich(l)}</span></p>`).join("")}</div>
    </div>
    <style>.red{background:#e5484d;color:#fff} .hl{text-decoration:underline}</style>`,

  // ---- grid -----------------------------------------------------------------------------------------------------
  "grid.hook": (s) => `
    <div style="position:absolute;inset:0;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;gap:4px;background:#000">
      ${(s.images || []).slice(0, 4).map((u, i) => `<img src="${u}" style="width:100%;height:100%;object-fit:cover;object-position:${(s.pos || [])[i] || "50% 50%"}">`).join("")}
    </div>
    <div class="safe" style="justify-content:center;padding-bottom:40px">
      <h1 class="outline" style="font-weight:800;font-size:${s.size || 96}px;line-height:1.06;color:#fff">${rich(s.text)}</h1>
    </div>`,
  "grid.card": (s, p) => `
    <div style="position:absolute;inset:0;background:${s.bg || "#f6efe6"}"></div>
    <div class="safe" style="color:#1b1b1f;align-items:stretch;text-align:left;top:250px">
      <h2 style="font-family:'Cormorant Garamond',serif;font-weight:600;font-size:${s.size || 96}px;line-height:1;text-align:center">${rich(s.title)}</h2>
      ${s.kicker ? `<p style="margin-top:18px;text-align:center;font-size:34px;color:#5d5a63">${rich(s.kicker)}</p>` : ""}
      <ul style="list-style:none;margin-top:58px;display:flex;flex-direction:column;gap:34px">
        ${(s.items || []).map((t) => `<li style="display:flex;gap:26px;align-items:flex-start;font-size:${s.bodySize || 40}px;line-height:1.3;font-weight:500">
          <svg width="46" height="34" viewBox="0 0 46 34" style="flex:none;margin-top:6px"><path d="M0 0h30l16 17-16 17H0l16-17z" fill="${p.accent2 || "#e8902a"}"/></svg><span>${rich(t)}</span></li>`).join("")}
      </ul>
      ${s.note ? `<p style="margin-top:auto;text-align:center;font-size:30px;color:#5d5a63">${rich(s.note)}</p>` : ""}
    </div>
    <style>.hl{color:${p.accent2 || "#c2410c"};font-weight:700}</style>`,

  // ---- label ----------------------------------------------------------------------------------------------------
  "label.slide": (s) => `
    ${img(s.image, s.pos)}
    <div class="safe" style="top:${s.top || 300}px;bottom:auto">
      <p style="font-family:'Cormorant Garamond',serif;font-weight:${s.hook ? 600 : 500};font-size:${s.size || (s.hook ? 68 : 56)}px;color:#151515;line-height:1.36;max-width:${s.hook ? 820 : 780}px">${lines(s.text, "box white")}</p>
      ${s.sub ? `<p style="margin-top:22px;font-family:'Cormorant Garamond',serif;font-weight:600;font-size:${s.subSize || 46}px;color:#151515;line-height:1.38;max-width:800px">${lines(s.sub, "box white")}</p>` : ""}
    </div>
    <style>.white{background:#fff;padding:2px 20px;border-radius:12px} .hl{font-style:italic;font-weight:600}</style>`,
};

async function exists(p) { try { await access(p); return true; } catch { return false; } }

async function fetchTo(url, file) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 ivyward-slides" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await writeFile(file, Buffer.from(await r.arrayBuffer()));
      return;
    } catch (e) { if (i === 2) throw new Error(`${url}: ${e.message}`); await new Promise((res) => setTimeout(res, 1500 * (i + 1))); }
  }
}

// a page of our own site at phone size, for the app slides: {url, width, height, scale, scrollY, wait, hide: [css selectors]}
async function shoot(browser, shot, file) {
  const ctx = await browser.newContext({ viewport: { width: shot.width || 390, height: shot.height || 693 }, deviceScaleFactor: shot.scale || 3, isMobile: true, hasTouch: true, colorScheme: shot.dark ? "dark" : "light" });
  const page = await ctx.newPage();
  await page.goto(shot.url, { waitUntil: "networkidle", timeout: 60000 });
  for (const sel of ["[aria-label*='cookie' i] button", "button:has-text('Accept')"]) await page.locator(sel).first().click({ timeout: 800 }).catch(() => {});
  if (shot.hide?.length) await page.addStyleTag({ content: shot.hide.map((h) => `${h}{display:none!important}`).join("") });
  if (shot.scrollY) await page.evaluate((y) => window.scrollTo(0, y), shot.scrollY);
  await page.waitForTimeout(shot.wait || 1200);
  await page.screenshot({ path: file, type: "jpeg", quality: 92 });
  await ctx.close();
}

async function renderPost(browser, postFile) {
  const post = JSON.parse(await readFile(postFile, "utf8"));
  const id = post.id || basename(postFile, ".json");
  const dir = join(OUT, id), cache = join(OUT, ".cache", id);
  await mkdir(dir, { recursive: true }); await mkdir(cache, { recursive: true });
  const fmt = post.format;
  const theme = { accent: post.accent || "#ff9fc8", accent2: post.accent2 };
  // resolve every image once: https -> downloaded file, {shot} -> captured page, else a path next to the post
  const memo = new Map();
  const resolveImg = async (src) => {
    if (!src) return null;
    const key = JSON.stringify(src);
    if (memo.has(key)) return memo.get(key);
    let file;
    if (typeof src === "object" && src.shot) {
      file = join(cache, `shot-${memo.size}.jpg`);
      try { await shoot(browser, src.shot, file); } catch (e) { console.warn(`::warning::${id}: couldn't capture ${src.shot.url}: ${e.message}`); file = src.fallback ? resolve(dirname(postFile), src.fallback) : null; }
    } else if (/^https?:\/\//.test(src)) {
      const ext = ((src.match(/\.(png|jpe?g|webp)(\?|$)/i) || [])[1] || "jpg").toLowerCase();
      file = join(cache, `img-${memo.size}.${ext}`);
      await fetchTo(src, file);
    } else file = resolve(dirname(postFile), src);
    const url = file ? pathToFileURL(file).href : null;
    memo.set(key, url);
    return url;
  };
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const written = [];
  for (const [i, raw] of post.slides.entries()) {
    const s = { ...raw };
    if (s.image) s.image = await resolveImg(s.image);
    // one at a time: the cache file is named from memo.size, so parallel downloads all landed in img-0 (8 Dec grid bug)
    if (s.images) { const out = []; for (const u of s.images) out.push(await resolveImg(u)); s.images = out; }
    const layout = LAYOUTS[`${fmt}.${s.type}`];
    if (!layout) throw new Error(`${id}: no layout "${fmt}.${s.type}"`);
    const html = `<!doctype html><html><head><meta charset="utf-8">${BASE}</head><body>${layout(s, theme)}</body></html>`;
    const htmlFile = join(cache, `slide-${i + 1}.html`);
    await writeFile(htmlFile, html);
    await page.goto(pathToFileURL(htmlFile).href, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    // text must stay inside the safe area: shrink it until it fits (a slide never ships with clipped text)
    for (let k = 0; k < 12; k++) {
      // height only: a wrapped line box's side padding can poke past the edge without any text being cut
      const over = await page.evaluate(() => { const s = document.querySelector(".safe"); if (!s) return false; return s.scrollHeight > s.clientHeight + 2; });
      if (!over) break;
      await page.evaluate(() => document.querySelectorAll(".safe h1,.safe h2,.safe p,.safe li").forEach((el) => { el.style.fontSize = parseFloat(getComputedStyle(el).fontSize) * 0.94 + "px"; }));
    }
    const out = join(dir, String(i + 1).padStart(2, "0") + ".jpg");
    await page.screenshot({ path: out, type: "jpeg", quality: 92 });
    written.push(out);
  }
  // one contact sheet of the whole post (slides at 270x480), so it can be looked at before it's scheduled
  const cols = Math.min(written.length, 5), rows = Math.ceil(written.length / cols);
  await page.setViewportSize({ width: cols * 274 + 4, height: rows * 484 + 4 });
  const sheetHtml = join(cache, "sheet.html");
  await writeFile(sheetHtml, `<!doctype html><body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},270px);gap:4px;padding:4px">${written.map((f) => `<img src="${pathToFileURL(f).href}" style="width:270px;height:480px">`).join("")}</body>`);
  await page.goto(pathToFileURL(sheetHtml).href, { waitUntil: "load" });
  await page.screenshot({ path: join(dir, "sheet.jpg"), type: "jpeg", quality: 80, fullPage: true });
  await page.close();
  await writeFile(join(dir, "post.json"), JSON.stringify({ ...post, id, slides_rendered: written.map((f) => basename(f)) }, null, 2));
  console.log(`${id}: ${written.length} slides -> ${dir}`);
  return id;
}

const args = process.argv.slice(2);
const all = args.includes("--all");
let files = args.filter((a) => !a.startsWith("--")).map((a) => resolve(a));
if (!files.length) {
  const dir = join(HERE, "posts");
  files = (await readdir(dir)).filter((f) => f.endsWith(".json")).sort().map((f) => join(dir, f));
  if (!all) files = (await Promise.all(files.map(async (f) => ((await exists(join(OUT, basename(f, ".json"), "01.jpg"))) ? null : f)))).filter(Boolean);
}
const browser = await chromium.launch(process.env.TT_CHROME_CHANNEL ? { channel: process.env.TT_CHROME_CHANNEL } : {});
const done = [];
try { for (const f of files) done.push(await renderPost(browser, f)); } finally { await browser.close(); }
await writeFile(join(OUT, "rendered.txt"), done.join("\n") + (done.length ? "\n" : ""));
