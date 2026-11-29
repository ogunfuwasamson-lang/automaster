// render one Ivyward social video from a spec.
//   node marketing/video/render.mjs spec.json out.mp4 [--stills dir]
// the spec: { "scenes": [ { "kind": "hook" | "point" | "list" | "stat" | "card" | "cta", ...fields, "dur"?: seconds } ] }
//   hook  { title, sub? }                  big opening line, word by word
//   point { title, body?, note?, step? }   one idea (step only when the scenes really are a sequence: "Step 2 of 4")
//   list  { title, items: [] }             checklist that fills in line by line
//   stat  { value, prefix?, suffix?, title, body? }   a number that counts up (only real, sourced numbers)
//   card  { title, body?, step? }          tip card that slides in ("Tip 2 of 5")
//   cta   { title?, sub? }                 closing card with the mark and tryivyward.com
// every scene can also carry "say": the line the voiceover speaks over it (scenes stretch to fit the line).
// output: 1080x1350 H.264, 30 fps, always with sound: the voiceover (when scenes have "say") over original music
// made for the video by audio.py. top-level "voice" / "speed" pick the Kokoro voice (default af_heart, 1.0).
// --stills writes a JPEG of the busiest moment of each scene, to look at before posting.
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { readFileSync, mkdirSync, renameSync, writeFileSync, rmSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// playwright as installed on the machine (global, or the repo's own): require() finds both, a bare import only the repo's
const { chromium } = createRequire(import.meta.url)("playwright");
const [specPath, outPath, ...rest] = process.argv.slice(2);
if (!specPath || !outPath) {
  console.error("usage: node render.mjs spec.json out.mp4 [--stills dir]");
  process.exit(2);
}
const stillsDir = rest[0] === "--stills" ? rest[1] : null;
const spec = JSON.parse(readFileSync(specPath, "utf8"));
const FPS = 30;
const work = mkdtempSync(join(tmpdir(), "ivw-video-"));
const py = (...args) => execFileSync("python3", [join(here, "audio.py"), ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });

// voiceover first: each spoken line sets how long its scene must stay up
if (spec.scenes.some((s) => s.say)) {
  const { durs } = JSON.parse(py("voice", resolve(specPath), work));
  spec.scenes.forEach((s, i) => { if (durs[i]) s.minDur = durs[i] + 1.0; });
}

const browser = await chromium.launch();
// "tall": true in the spec draws 1080 x 1920 (9:16, TikTok and Reels), keeping text clear of the app's own buttons
const H = spec.tall ? 1920 : 1350;
const page = await browser.newPage({ viewport: { width: 1080, height: H } });
await page.addInitScript(([s, ink]) => { window.SPEC = s; window.INK = ink; }, [spec, readFileSync(join(here, "ink.svg"), "utf8")]);
await page.goto("file://" + join(here, "player.html"));
if (spec.tall) await page.addStyleTag({ content: `
  html, body, #stage { height: 1920px; }
  header { top: 150px; }
  .scene { top: 300px; bottom: 560px; right: 150px; }
  h1 { font-size: 100px; } .cta h1 { font-size: 92px; } h2 { font-size: 76px; }
  .sub { font-size: 46px; } .body { font-size: 44px; } li { font-size: 44px; }
  footer { bottom: 470px; }
  #ink { bottom: 120px; }
` });
await page.evaluate(() => document.fonts.ready);
const total = await page.evaluate(() => window.TOTAL);
const scenes = await page.evaluate(() => window.SCENES.map((s) => ({ start: s.start, dur: s.dur })));

if (stillsDir) {
  mkdirSync(stillsDir, { recursive: true });
  for (const [i, s] of scenes.entries()) {
    await page.evaluate((t) => window.renderAt(t), s.start + s.dur * 0.8);
    writeFileSync(join(stillsDir, `scene-${i + 1}.jpg`), await page.screenshot({ type: "jpeg", quality: 85 }));
  }
}

const silent = join(work, "silent.mp4");
const tmp = outPath.replace(/\.mp4$/, "") + ".part.mp4";
const ff = spawn("ffmpeg", [
  "-y", "-loglevel", "error",
  "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
  "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p",
  silent,
], { stdio: ["pipe", "inherit", "inherit"] });
const done = new Promise((ok, bad) => ff.on("close", (code) => (code === 0 ? ok() : bad(new Error(`ffmpeg exited ${code}`)))));

const frames = Math.ceil(total * FPS);
for (let i = 0; i < frames; i++) {
  await page.evaluate((t) => window.renderAt(t), i / FPS);
  const jpg = await page.screenshot({ type: "jpeg", quality: 92 });
  if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once("drain", r));
}
ff.stdin.end();
await done;
await browser.close();
// sound is not optional: voiceover (if any) over music, mixed and loudness-matched
// the music bed: Tone.js (the score raea plays) when it's available, else audio.py's own
try {
  execFileSync("node", [join(here, "tone-music.mjs"), String(Math.ceil(total) + 1), basename(outPath), join(work, "music.wav")], { stdio: ["ignore", "ignore", "inherit"] });
} catch { /* audio.py makes the music instead */ }
const sound = JSON.parse(py("mix", resolve(specPath), work, silent, resolve(tmp), "--starts", scenes.map((s) => s.start.toFixed(3)).join(",")));
renameSync(tmp, outPath);
rmSync(work, { recursive: true, force: true });
console.log(JSON.stringify({ out: resolve(outPath), seconds: Number(total.toFixed(2)), frames, ...sound }));
