import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { clickCounter } from "@/lib/site-trust";

// requests the server or its browsers make to addresses taken from outside (school websites, links in emails,
// portal pages) must never reach the machine itself or its private network: loopback, private ranges, link-local
// (cloud metadata at 169.254.169.254) and the like. on a single VM the app, its scheduler and any metadata
// service share the network with the browser, so this matters more there than on serverless.

function privateV4(ip: string): boolean {
  const [a, b, c] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0 && c === 0) || (a === 198 && (b === 18 || b === 19)) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}
// the eight 16-bit groups of an IPv6 address, however it's written ("::ffff:127.0.0.1" and "::ffff:7f00:1" are one)
function groups(ip: string): number[] | null {
  let x = ip.toLowerCase().split("%")[0];
  const v4 = x.match(/^(.*:)(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) x = `${v4[1]}${((+v4[2] << 8) | +v4[3]).toString(16)}:${((+v4[4] << 8) | +v4[5]).toString(16)}`;
  const [head, tail, more] = x.split("::");
  if (more !== undefined) return null;
  const part = (s: string | undefined) => (s ? s.split(":").map((g) => parseInt(g, 16)) : []);
  const [h, t] = [part(head), part(tail)];
  const g = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill(0), ...t];
  return g.length === 8 && g.every((n) => n >= 0 && n <= 0xffff) ? g : null;
}
function privateV6(ip: string): boolean {
  const g = groups(ip);
  if (!g) return true; // can't read it: not somewhere to go
  const v4 = (hi: number, lo: number) => privateV4([hi >> 8, hi & 255, lo >> 8, lo & 255].join("."));
  const zero = (n: number) => g.slice(0, n).every((x) => x === 0);
  // an IPv4 address inside an IPv6 one: mapped (::ffff:), translated (64:ff9b::), 6to4 (2002:), or the old ::a.b.c.d,
  // which covers :: and ::1
  if (zero(5) && g[5] === 0xffff) return v4(g[6], g[7]);
  if (zero(6)) return true;
  if (g[0] === 0x64 && g[1] === 0xff9b) return g[2] !== 0 || v4(g[6], g[7]);
  if (g[0] === 0x2002) return v4(g[1], g[2]);
  // unique local, link-local, site-local, multicast, discard-only, Teredo and documentation
  return (g[0] & 0xfe00) === 0xfc00 || (g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0 || (g[0] & 0xff00) === 0xff00 || g[0] === 0x100 || (g[0] === 0x2001 && (g[1] === 0 || g[1] === 0xdb8));
}
export const isPrivateIp = (ip: string) => (isIP(ip) === 4 ? privateV4(ip) : isIP(ip) === 6 ? privateV6(ip) : false);

const BLOCKED_HOSTS = /^(localhost|.*\.localhost|.*\.local|.*\.internal|metadata\.google\.internal)$/i;

// cheap check on the URL alone (no DNS): scheme and literal host
export function obviouslyUnsafe(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return true;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return true;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  return BLOCKED_HOSTS.test(host) || isPrivateIp(host);
}

// an address whose name doesn't exist at all (a made-up or mistyped host), as opposed to one the lookup failed on
export async function noSuchHost(raw: string): Promise<boolean> {
  try {
    const host = new URL(raw).hostname.replace(/^\[|\]$/g, "");
    if (isIP(host)) return false;
    await lookup(host);
    return false;
  } catch (e) {
    return (e as { code?: string })?.code === "ENOTFOUND";
  }
}

const cache = new Map<string, { ok: boolean; at: number }>();
// full check: the host must resolve only to public addresses
export async function isPublicUrl(raw: string): Promise<boolean> {
  if (obviouslyUnsafe(raw)) return false;
  const host = new URL(raw).hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return true;
  const hit = cache.get(host);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.ok;
  let ok = false;
  try {
    const addrs = await lookup(host, { all: true });
    ok = addrs.length > 0 && addrs.every((a) => !isPrivateIp(a.address));
  } catch (e) {
    // the lookup itself failed (busy, timed out): refuse this once, but don't remember it for ten minutes
    if ((e as { code?: string })?.code !== "ENOTFOUND") return false;
    ok = false;
  }
  cache.set(host, { ok, at: Date.now() });
  return ok;
}

// where a link in an email really leads: through the sender's click counters, and no further. The page itself isn't
// opened, so nothing on it can happen before the applicant has said yes
export async function landing(url: string, hops = 4): Promise<string> {
  let current = url;
  for (let i = 0; i < hops && clickCounter(current); i++) {
    if (!(await isPublicUrl(current))) return current;
    const res = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(10_000) }).catch(() => null);
    const next = res && res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    await res?.body?.cancel().catch(() => {});
    if (!next) return current;
    try {
      current = new URL(next, current).toString();
    } catch {
      return current;
    }
  }
  return current;
}

// fetch a page from the open web, following redirects by hand so every hop is checked
export async function safeFetch(url: string, init: RequestInit = {}, hops = 5): Promise<Response | null> {
  let current = url;
  for (let i = 0; i <= hops; i++) {
    if (!(await isPublicUrl(current))) return null;
    const res = await fetch(current, { ...init, redirect: "manual" });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, current).toString();
      continue;
    }
    return res;
  }
  return null;
}
