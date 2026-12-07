// Ivyward TikTok videos: tiktok/videos/<id>.json -> out/videos/<id>.mp4 (1080x1920, 30 fps, H.264 + AAC).
//
// A video is a list of segments, each with optional on-screen text in TikTok's own text style (black on a white
// rounded box, or white with an outline):
//   clip    a generated clip (the UGC hook, or an AI presenter talking): {url, seconds, audio?: true keeps its sound}
//   scroll  one of our own pages filmed at phone size, scrolling: {url, seconds, from?, speed?}
//   card    a still card: {text, sub, image?}
// Then a soft music bed (tone-music.mjs, the same score as Ivyward's other videos), quieter under any speech.
//
// Usage: node video.mjs [video.json ...]   (default: every video in videos/ with no out/videos/<id>.mp4 yet)
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, writeFile, access, rename } from "node:fs/promises";
import { dirname, join, resolve, basename } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(process.env.TT_OUT || join(HERE, "out"), "videos");
const W = 1080, H = 1920, FPS = 30;
const FONT = (pkg, file) => pathToFileURL(join(HERE, "node_modules/@fontsource", pkg, file)).href;
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ff = (args) => execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...args], { stdio: ["ignore", "inherit", "inherit"] });
const probe = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim());
const hasAudio = (f) => execFileSync("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", f]).toString().trim() !== "";
const ENC = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", String(FPS)];
const launch = () => chromium.launch(process.env.TT_CHROME_CHANNEL ? { channel: process.env.TT_CHROME_CHANNEL } : {});
async function exists(p) { try { await access(p); return true; } catch { return false; } }

async function fetchTo(url, file) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 ivyward-video" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await writeFile(file, Buffer.from(await r.arrayBuffer()));
      return;
    } catch (e) { if (i === 2) throw new Error(`${url}: ${e.message}`); await new Promise((res) => setTimeout(res, 2000 * (i + 1))); }
  }
}

// on-screen text as a transparent 1080x1920 PNG, in TikTok's text styles (dark boxes over our own pages, which are white)
const STYLE = {
  box: "background:#fff;color:#111;border-radius:16px;padding:6px 20px;box-decoration-break:clone;-webkit-box-decoration-break:clone",
  dark: "background:#111;color:#fff;border-radius:16px;padding:6px 20px;box-decoration-break:clone;-webkit-box-decoration-break:clone",
  outline: "color:#fff;text-shadow:0 0 2px #000,3px 3px 0 #000,-3px -3px 0 #000,3px -3px 0 #000,-3px 3px 0 #000,0 4px 0 #000,0 -4px 0 #000,4px 0 0 #000,-4px 0 0 #000",
};
async function textPng(browser, seg, file) {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const top = { top: 330, middle: 760, bottom: 1180 }[seg.textPos || "top"];
  const lines = String(seg.text).split("\n").map((l) => `<span style="${STYLE[seg.textStyle || (seg.type === "scroll" ? "dark" : "box")]}">${esc(l)}</span>`).join("<br>");
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8">
    <link rel="stylesheet" href="${FONT("tiktok-sans", "600.css")}"><link rel="stylesheet" href="${FONT("tiktok-sans", "700.css")}">
    <style>html,body{margin:0;background:transparent;width:${W}px;height:${H}px} body{font-family:"TikTok Sans",sans-serif}</style></head>
    <body><div style="position:absolute;left:90px;right:150px;top:${top}px;text-align:center;font-weight:${seg.textStyle === "outline" ? 700 : 600};font-size:${seg.textSize || 54}px;line-height:1.5">${lines}</div></body></html>`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file, omitBackground: true });
  await page.close();
}

async function cardPng(browser, seg, file, cache) {
  let bg = "";
  if (seg.image) { const f = join(cache, "card-bg.jpg"); await fetchTo(seg.image, f); bg = `<img src="${pathToFileURL(f).href}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:brightness(.55)">`; }
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8">
    <link rel="stylesheet" href="${FONT("tiktok-sans", "700.css")}"><link rel="stylesheet" href="${FONT("cormorant-garamond", "600.css")}">
    <style>html,body{margin:0;width:${W}px;height:${H}px;background:${seg.bg || "#7a2343"};color:#fff;font-family:"TikTok Sans",sans-serif;position:relative;overflow:hidden}</style></head>
    <body>${bg}<div style="position:absolute;left:90px;right:150px;top:560px;text-align:center">
      <p style="margin:0;font-family:'Cormorant Garamond',serif;font-weight:600;font-size:96px;line-height:1.05">${esc(seg.text)}</p>
      ${seg.sub ? `<p style="margin:40px 0 0;font-weight:700;font-size:44px;line-height:1.35;opacity:.92">${esc(seg.sub)}</p>` : ""}
    </div></body></html>`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file });
  await page.close();
}

// a page of our own site at phone width (360 css px x3 = 1080), as one tall image, for a smooth scroll
async function pagePng(browser, seg, file) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(seg.url, { waitUntil: "networkidle", timeout: 60000 });
  if (seg.hide?.length) await page.addStyleTag({ content: seg.hide.map((h) => `${h}{display:none!important}`).join("") });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: file, fullPage: true, type: "png" });
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  await ctx.close();
  return h * 3;
}

async function renderVideo(browser, file) {
  const v = JSON.parse(await readFile(file, "utf8"));
  const id = v.id || basename(file, ".json");
  const cache = join(OUT, ".cache", id);
  await mkdir(cache, { recursive: true });
  const parts = [];
  let speech = false;
  for (const [i, seg] of v.segments.entries()) {
    const part = join(cache, `part-${i}.mp4`);
    const secs = Number(seg.seconds || 5);
    const overlay = seg.text && seg.type !== "card" ? join(cache, `text-${i}.png`) : null;
    if (overlay) await textPng(browser, seg, overlay);
    const ovIn = overlay ? ["-i", overlay] : [];
    if (seg.type === "clip") {
      const src = join(cache, `clip-${i}.mp4`);
      if (seg.url.startsWith("file://")) { const fs = await import("node:fs/promises"); await fs.copyFile(fileURLToPath(seg.url), src); } else await fetchTo(seg.url, src);
      const keep = seg.audio && hasAudio(src);
      speech ||= !!keep;
      const dur = Math.min(secs, probe(src));
      ff(["-i", src, ...ovIn, "-f", "lavfi", "-t", String(dur), "-i", "anullsrc=r=48000:cl=stereo",
        "-filter_complex", `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${FPS}${overlay ? "[base];[base][1:v]overlay=0:0" : ""}[v]`,
        "-map", "[v]", "-map", keep ? "0:a" : `${overlay ? 2 : 1}:a`, "-t", String(dur), ...ENC, "-c:a", "aac", "-ar", "48000", "-ac", "2", part]);
    } else if (seg.type === "scroll") {
      const png = join(cache, `page-${i}.png`);
      const pageH = await pagePng(browser, seg, png);
      const from = (seg.from || 0) * 3, hold = 0.7;
      const travel = Math.max(0, Math.min(pageH - H - from, (seg.speed || 260) * (secs - hold)));
      const y = `${from}+min(${travel}\\,max(0\\,t-${hold})*${(travel / Math.max(0.1, secs - hold)).toFixed(3)})`;
      ff(["-loop", "1", "-framerate", String(FPS), "-i", png, ...ovIn, "-f", "lavfi", "-t", String(secs), "-i", "anullsrc=r=48000:cl=stereo",
        "-filter_complex", `[0:v]scale=${W}:-2,crop=${W}:${H}:0:'${y}',setsar=1,format=yuv420p${overlay ? "[base];[base][1:v]overlay=0:0" : ""}[v]`,
        "-map", "[v]", "-map", `${overlay ? 2 : 1}:a`, "-t", String(secs), ...ENC, "-c:a", "aac", "-ar", "48000", "-ac", "2", part]);
    } else if (seg.type === "card") {
      const png = join(cache, `card-${i}.png`);
      await cardPng(browser, seg, png, cache);
      ff(["-framerate", String(FPS), "-i", png, "-f", "lavfi", "-t", String(secs), "-i", "anullsrc=r=48000:cl=stereo",
        "-vf", `format=yuv420p,loop=-1:1,trim=duration=${secs},fade=t=in:st=0:d=0.25`, "-map", "0:v", "-map", "1:a", "-t", String(secs), ...ENC, "-c:a", "aac", "-ar", "48000", "-ac", "2", part]);
    } else throw new Error(`${id}: unknown segment type ${seg.type}`);
    parts.push(part);
  }
  const list = join(cache, "parts.txt");
  await writeFile(list, parts.map((p) => `file '${p}'`).join("\n"));
  const joined = join(cache, "joined.mp4");
  ff(["-f", "concat", "-safe", "0", "-i", list, "-c", "copy", joined]);
  const total = probe(joined);
  await mkdir(OUT, { recursive: true });
  const out = join(OUT, `${id}.mp4`), tmp = join(OUT, `${id}.tmp.mp4`);
  if (v.music !== false) {
    const wav = join(cache, "music.wav");
    execFileSync("node", [join(HERE, "tone-music.mjs"), String(Math.ceil(total) + 1), id, wav], { stdio: "inherit", env: { ...process.env, TONE_JS: join(HERE, "node_modules/tone/build/Tone.js") } });
    // the bed sits low under speech and a little louder when nobody talks; fades out with the video
    const vol = speech ? 0.12 : 0.32;
    ff(["-i", joined, "-i", wav, "-filter_complex", `[1:a]volume=${vol},afade=t=out:st=${Math.max(0, total - 1.2)}:d=1.2[m];[0:a][m]amix=inputs=2:duration=first:normalize=0[a]`,
      "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", tmp]);
  } else ff(["-i", joined, "-c", "copy", "-movflags", "+faststart", tmp]);
  await rename(tmp, out);
  // a contact sheet of 6 frames, to look at before it's scheduled
  ff(["-i", out, "-vf", `fps=6/${total.toFixed(2)},scale=270:480,tile=6x1:padding=4:color=0x222222`, "-frames:v", "1", "-q:v", "4", join(OUT, `${id}.jpg`)]);
  await writeFile(join(OUT, `${id}.json`), JSON.stringify({ ...v, id, seconds: Number(total.toFixed(2)) }, null, 2));
  console.log(`${id}: ${total.toFixed(1)} s -> ${out}`);
  return id;
}

const args = process.argv.slice(2);
let files = args.filter((a) => !a.startsWith("--")).map((a) => resolve(a));
if (!files.length) {
  const dir = join(HERE, "videos");
  const all = (await exists(dir)) ? (await readdir(dir)).filter((f) => f.endsWith(".json")).sort().map((f) => join(dir, f)) : [];
  files = (await Promise.all(all.map(async (f) => ((await exists(join(OUT, basename(f, ".json") + ".mp4"))) ? null : f)))).filter(Boolean);
}
const browser = await launch();
const done = [];
try { for (const f of files) done.push(await renderVideo(browser, f)); } finally { await browser.close(); }
await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, "rendered.txt"), done.join("\n") + (done.length ? "\n" : ""));
