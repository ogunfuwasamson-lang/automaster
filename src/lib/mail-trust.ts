import { hostRoot } from "@/lib/site-trust";

// who really sent an email. Anyone can write "admissions@yale.edu" in the From line; what can't be faked is what Gmail
// itself found when the email arrived. Pure, so it's tested.

// mail services where anyone can have an address: one address there is one person, never a school
const SHARED = /^(gmail|googlemail|yahoo|ymail|rocketmail|outlook|hotmail|live|msn|icloud|me|mac|aol|proton|protonmail|pm|gmx|mail|email|yandex|zoho|zohomail|fastmail|tutanota|tuta|hey|qq|163|126|sina|naver|daum|hanmail|rediffmail|libero|orange|wanadoo|free|laposte|web|t-online|btinternet|comcast|att|verizon|sbcglobal|inbox|hushmail|mailinator)\.(com|net|org|me|de|fr|it|co|es|nl|be|ch|at|ru|jp|in|br|us|cn|kr|ca|au|eu|to|ng|ke|za|et|gh|co\.[a-z]{2}|com\.[a-z]{2})$/i;
export const sharedMail = (domain: string) => SHARED.test(domain.toLowerCase().trim());

// the address in a From line: what's inside the last <...>, never an address someone typed as their display name
export function senderAddress(from: string): string {
  const inside = [...from.matchAll(/<([^<>]+)>/g)].at(-1)?.[1];
  const a = (inside ?? from).trim().toLowerCase();
  return /^[^\s@<>"',;]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(a) ? a : "";
}
export const senderDomain = (from: string) => senderAddress(from).split("@")[1] ?? "";

// Gmail's own check, the topmost "Authentication-Results: mx.google.com" line (it writes its own above anything the
// sender put in). The From address counts as real when DMARC passed for it, or when a signature (DKIM) or the sending
// server (SPF) passed for the same site
export function senderProved(from: string, results: string[]): boolean {
  const domain = senderDomain(from);
  if (!domain) return false;
  const line = results.find((r) => /^\s*mx\.google\.com\s*;/i.test(r));
  if (!line) return false;
  const parts = line.split(";").map((p) => p.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim().toLowerCase());
  const same = (d: string | undefined) => !!d && hostRoot(d.split("@").at(-1)!.replace(/[^a-z0-9.-]/g, "")) === hostRoot(domain);
  return parts.some((p) => {
    if (/^dmarc=pass\b/.test(p)) return same(p.match(/header\.from=(\S+)/)?.[1]);
    if (/^dkim=pass\b/.test(p)) return same(p.match(/header\.(?:i|d)=(\S+)/)?.[1]);
    if (/^spf=pass\b/.test(p)) return same(p.match(/smtp\.mailfrom=(\S+)/)?.[1]);
    return false;
  });
}
