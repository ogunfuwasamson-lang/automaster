import type { NextRequest } from "next/server";
import { safeNextPath } from "@/lib/safe-redirect";

// Limits on sign-in links sent without a passing Turnstile check (api/auth/email-link). Kept in memory: the app runs
// as one server, and a restart only ever loosens them for a moment. Per network (mobile carriers share addresses,
// so this is generous), per email address, and overall, so a bot can't use the form to flood inboxes.
const WINDOW_MS = 15 * 60_000;
export const LIMITS = { perIp: 8, perEmail: 3, overallPerHour: 150 };

type Verdict = "ok" | "ip" | "email" | "overall";

export class LinkLimiter {
  private ip = new Map<string, number[]>();
  private email = new Map<string, number[]>();
  private all: number[] = [];
  constructor(private limits = LIMITS) {}

  private recent(list: number[] | undefined, since: number) {
    return (list ?? []).filter((t) => t > since);
  }

  take(ip: string, email: string, now = Date.now()): Verdict {
    const ipHits = this.recent(this.ip.get(ip), now - WINDOW_MS);
    const emailHits = this.recent(this.email.get(email), now - WINDOW_MS);
    this.all = this.recent(this.all, now - 3600_000);
    if (emailHits.length >= this.limits.perEmail) return "email";
    if (ipHits.length >= this.limits.perIp) return "ip";
    if (this.all.length >= this.limits.overallPerHour) return "overall";
    this.ip.set(ip, [...ipHits, now]);
    this.email.set(email, [...emailHits, now]);
    this.all.push(now);
    // keep the maps from growing forever
    if (this.ip.size > 5000) for (const [k, v] of this.ip) if (!this.recent(v, now - WINDOW_MS).length) this.ip.delete(k);
    if (this.email.size > 5000) for (const [k, v] of this.email) if (!this.recent(v, now - WINDOW_MS).length) this.email.delete(k);
    return "ok";
  }
}

export const linkLimiter = new LinkLimiter();

// the visitor's address as the proxy in front of the app saw it
export function clientIp(req: NextRequest): string {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

// only the keys the sign-in landing reads (lib/auth-landing), each in the shape it expects
export function cleanBack(back: string | undefined): string {
  if (!back) return "";
  const q = new URLSearchParams(back.startsWith("?") ? back.slice(1) : back);
  const out = new URLSearchParams();
  const next = q.get("next");
  if (next && safeNextPath(next, "") === next) out.set("next", next.slice(0, 400));
  const c = q.get("c");
  if (c && /^[a-z0-9-]{3,24}$/.test(c)) out.set("c", c);
  const v = q.get("v");
  if (v && /^[\w-]{8,40}$/.test(v)) out.set("v", v);
  const s = out.toString();
  return s ? `?${s}` : "";
}

