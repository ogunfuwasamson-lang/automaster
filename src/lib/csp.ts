import { THEME_SCRIPT } from "@/lib/theme-script";

// the script policy (review S3, dec 2026), report-only until CSP_ENFORCE=1: browsers send what it would block to /api/csp-report
// and block nothing, so a week of reports shows what to allow before it's enforced. It goes on the signed-in pages,
// which are rendered per request and show what the agents wrote, so each page carries its own nonce; Next puts that
// nonce on its own scripts when it finds it in the request's policy header. The public library is built ahead and
// served from cache, so it can't carry a per-request nonce. Edge-safe (Web Crypto), and the parts are tested.

// CSP_ENFORCE=1 on the server switches from reporting to blocking, with no code change. Turn it on once Agents and
// system has shown no "Scripts the browser rule would block" for a week; taking it off again undoes it
export const cspHeader = (enforce = process.env.CSP_ENFORCE === "1") => (enforce ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only");

// the host in front of the app writes its own Content-Security-Policy over ours, so the policy also travels under this
// name and the Cloudflare worker (deploy/cloudflare/worker.js) puts it back
export const CSP_CARRIER = "x-ivw-csp";

export function scriptPolicy(nonce: string, themeHash: string): string {
  // 'strict-dynamic': scripts the page's own (nonced) scripts load are trusted; 'self' and https: only count in older
  // browsers that don't know it
  return [`script-src 'self' 'nonce-${nonce}' '${themeHash}' 'strict-dynamic' https:`, "object-src 'none'", "base-uri 'self'", "report-uri /api/csp-report"].join("; ");
}

export function newNonce(): string {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
}

// the inline theme script in <head> (app/layout) is allowed by its hash, not a nonce, so the root layout stays static
let hash: Promise<string> | null = null;
export function themeHash(): Promise<string> {
  hash ??= crypto.subtle.digest("SHA-256", new TextEncoder().encode(THEME_SCRIPT)).then((b) => `sha256-${btoa(String.fromCharCode(...new Uint8Array(b)))}`);
  return hash;
}

export interface CspReport {
  directive: string;
  blocked: string;
  page: string;
}

const clip = (u: unknown) => {
  const s = String(u ?? "");
  // a page's or a script's query string can carry tokens: keep the address without it
  return s.replace(/[?#].*$/, "").slice(0, 200);
};

// the violations in a report body: the older report-uri format ({"csp-report": {...}}) or the Reporting API's array
export function readReports(body: unknown): CspReport[] {
  const items = Array.isArray(body) ? body.map((r) => (r as { body?: unknown })?.body ?? r) : [(body as Record<string, unknown> | null)?.["csp-report"] ?? body];
  return items
    .slice(0, 5)
    .map((r) => r as Record<string, unknown> | null)
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map((r) => {
      let page = clip(r["document-uri"] ?? r.documentURL);
      try {
        page = new URL(page).pathname;
      } catch {
        /* keep what was sent */
      }
      return { directive: String(r["violated-directive"] ?? r.effectiveDirective ?? "").slice(0, 60), blocked: clip(r["blocked-uri"] ?? r.blockedURL), page };
    })
    .filter((r) => r.directive || r.blocked);
}
