// An original music bed for one Ivyward video, rendered offline with Tone.js in Chromium: the same score raea plays
// (soft fatsine pad, plucked triangle arpeggio, round sine bass), so videos sound the same without the raea binary.
//   node marketing/video/tone-music.mjs <seconds> <name> <out.wav>
// <name> (usually the output file name) picks the key, chord progression and tempo, so each video differs a little.
// Tone.js comes from TONE_JS (a path to Tone.js's UMD build) or node_modules/tone/build/Tone.js.
import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const [secArg, name, out] = process.argv.slice(2);
if (!secArg || !name || !out) { console.error("usage: node tone-music.mjs seconds name out.wav"); process.exit(2); }
const seconds = Number(secArg);
const tonePath = [process.env.TONE_JS, join(here, "..", "..", "node_modules", "tone", "build", "Tone.js")].find((p) => p && existsSync(p));
if (!tonePath) { console.error("tone-music: Tone.js not found (set TONE_JS)"); process.exit(3); }

// key, chords and tempo from the name, exactly as raea/make.mjs picks them
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const note = (midi) => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
const PROGS = [
  [[0, [0, 4, 7, 11]], [9, [0, 3, 7, 10]], [5, [0, 4, 7, 11]], [7, [0, 4, 7, 9]]],
  [[0, [0, 4, 7, 14]], [7, [0, 4, 7, 11]], [9, [0, 3, 7, 10]], [5, [0, 4, 7, 14]]],
  [[5, [0, 4, 7, 11]], [7, [0, 4, 7, 9]], [4, [0, 3, 7, 10]], [9, [0, 3, 7, 10]]],
];
let seed = 0;
for (const ch of name) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
const key = [0, 2, 3, 5, 7, 9][seed % 6];
const prog = PROGS[(seed >>> 3) % PROGS.length];
const root = 48 + key;
const chords = prog.map(([r, tones]) => tones.map((t) => note(root + r + t)));
const bass = prog.map(([r]) => note(root - 12 + r));
const pattern = [0, 1, 2, 3, 2, 1, 2, 3];
const arp = [];
prog.forEach(([r, tones]) => {
  for (let k = 0; k < 16; k++) {
    const skip = ((seed >>> (k % 16)) & 7) === 0 && k % 4 === 3;
    arp.push(skip ? null : note(root + 12 + r + tones[pattern[k % 8] % tones.length]));
  }
});
const music = { bpm: 80 + (seed % 3) * 4, chords, bass, arp };

const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch(process.env.TT_CHROME_CHANNEL ? { channel: process.env.TT_CHROME_CHANNEL } : {});
const page = await browser.newPage();
await page.setContent("<html><body></body></html>");
await page.addScriptTag({ content: readFileSync(tonePath, "utf8") });
const data = await page.evaluate(async ({ seconds, M }) => {
  const buf = await Tone.Offline(({ transport }) => {
    transport.bpm.value = M.bpm;
    const bus = new Tone.Gain(0.5).toDestination();
    const pad = new Tone.PolySynth(Tone.Synth, { oscillator: { type: "fatsine" }, envelope: { attack: 0.9, decay: 0.4, sustain: 0.8, release: 1.8 }, volume: -11 }).connect(bus);
    const pluck = new Tone.PolySynth(Tone.Synth, { oscillator: { type: "triangle" }, envelope: { attack: 0.004, decay: 0.35, sustain: 0, release: 0.5 }, volume: -15 }).connect(bus);
    const low = new Tone.MonoSynth({ oscillator: { type: "sine" }, envelope: { attack: 0.02, decay: 0.5, sustain: 0.6, release: 0.8 }, volume: -12 }).connect(bus);
    new Tone.Part((t, c) => pad.triggerAttackRelease(c, "2m", t), M.chords.map((c, i) => [`${i * 2}:0`, c])).start(0);
    new Tone.Part((t, n) => low.triggerAttackRelease(n, "1m", t), M.bass.map((n, i) => [`${i * 2}:0`, n])).start(0);
    new Tone.Sequence((t, n) => { if (n) pluck.triggerAttackRelease(n, "8n", t); }, M.arp, "8n").start(0);
    transport.loop = true;
    transport.loopEnd = `${M.chords.length * 2}m`;
    // a gentle fade in and out so the bed never starts or stops abruptly
    bus.gain.setValueAtTime(0, 0);
    bus.gain.linearRampToValueAtTime(0.5, 1.2);
    bus.gain.setValueAtTime(0.5, Math.max(1.3, seconds - 1.5));
    bus.gain.linearRampToValueAtTime(0, seconds);
    transport.start(0);
  }, seconds, 2, 48000);
  return [Array.from(buf.getChannelData(0)), Array.from(buf.getChannelData(1))];
}, { seconds, M: music });
await browser.close();

// 16-bit stereo WAV
const [L, R] = data;
const n = L.length;
const wav = Buffer.alloc(44 + n * 4);
wav.write("RIFF", 0); wav.writeUInt32LE(36 + n * 4, 4); wav.write("WAVE", 8); wav.write("fmt ", 12);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22); wav.writeUInt32LE(48000, 24);
wav.writeUInt32LE(48000 * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(n * 4, 40);
const s16 = (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
for (let i = 0; i < n; i++) { wav.writeInt16LE(s16(L[i]), 44 + i * 4); wav.writeInt16LE(s16(R[i]), 46 + i * 4); }
writeFileSync(out, wav);
console.log(JSON.stringify({ out, seconds, bpm: music.bpm }));
