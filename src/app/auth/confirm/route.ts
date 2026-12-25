import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { serverClient } from "@/lib/supabase/server";
import { land } from "@/lib/auth-landing";

// a sign-in link that carries its own proof (token_hash), so it works in whichever browser the email opens in.
// /auth/callback links only work in the browser that asked for them, which fails for people who request the link
// in one app and open their mail in another.
const TYPES = new Set(["email", "magiclink", "signup", "invite", "recovery", "email_change"]);

// the page sends itself on, once. its button is put away meanwhile: pressed on a slow phone it sent the link a second
// time, and that answer ("expired") took the place of the first one, which had let them in (25 dec 2026). it comes back
// after twenty seconds, or if they come back to the page. where scripts are off it's there from the start
const ONCE = `(function(){var f=document.forms[0],b=f.querySelector("button"),p=document.querySelector("p"),said=p.textContent;function show(y){b.hidden=!y;p.textContent=y?said:"This can take a few seconds."}f.addEventListener("submit",function(e){if(b.hidden)e.preventDefault();else show(false)});addEventListener("pageshow",function(e){if(e.persisted)show(true)});setTimeout(function(){show(true)},20000);show(false);f.submit()})()`;

// opening the link shows a page that sends itself on at once. Mail apps and chat previews open links to check them, and
// each one used the link up before the person tapped it; they don't press buttons or run the page
export async function GET(req: NextRequest) {
  const hash = req.nextUrl.searchParams.get("token_hash");
  const type = req.nextUrl.searchParams.get("type") ?? "email";
  if (!hash || !TYPES.has(type)) return NextResponse.redirect(new URL("/login?error=link", req.url));
  const action = `/auth/confirm${req.nextUrl.search}`.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return new NextResponse(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="same-origin"><title>Signing you in to Ivyward</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fafafa;color:#09090b;font:16px/1.5 system-ui,sans-serif}main{max-width:24rem;padding:24px;text-align:center}h1{font-size:22px;margin:0 0 8px}p{margin:0 0 20px;color:#52525b}button{min-height:48px;padding:0 28px;border:0;border-radius:999px;background:#9b2c4e;color:#fff;font:600 16px system-ui,sans-serif;cursor:pointer}@media (prefers-color-scheme:dark){body{background:#09090b;color:#fafafa}p{color:#a1a1aa}}</style></head><body><main><h1>Signing you in</h1><p>If nothing happens in a moment, press the button.</p><form method="post" action="${action}"><button type="submit">Continue to Ivyward</button></form></main><script>${ONCE}</script></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } },
  );
}

export async function POST(req: NextRequest) {
  const go = (to: string | URL) => NextResponse.redirect(new URL(to, req.url), { status: 303 }); // on to a page, not another post
  const hash = req.nextUrl.searchParams.get("token_hash");
  const type = req.nextUrl.searchParams.get("type") ?? "email";
  if (!hash || !TYPES.has(type)) return go("/login?error=link");
  const sb = await serverClient();
  const { error } = await sb.auth.verifyOtp({ token_hash: hash, type: type as EmailOtpType });
  if (error) {
    // used already, often by this same person a moment ago (tapped twice, or opened in two apps): if this browser is
    // signed in, carry on instead of showing "link expired" (32 of these on 29 Nov 2026)
    const { data } = await sb.auth.getUser();
    if (!data.user) return go("/login?error=link");
  }
  return go((await land(req)).headers.get("location")!);
}
