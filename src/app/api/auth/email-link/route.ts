import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import * as z from "zod/v4";
import { SITE } from "@/lib/site";
import { linkLimiter, clientIp, cleanBack } from "@/lib/link-limits";

export const runtime = "nodejs";

// Sends the sign-in link. The browser used to ask Supabase directly, which needs a Cloudflare Turnstile token, and
// Turnstile often never runs in Telegram's, TikTok's or Instagram's built-in browser: on 29 Nov 2026 about 78 people
// from a Telegram ad were refused 131 times ("no captcha_token found") and about 46 never got a link.
// Now: with a Turnstile token, Supabase checks it as before. Without one (or with one that failed), the link is
// still sent, from here with the service key (Supabase skips its captcha for that), but only within tight limits per
// network, per address and overall, plus a hidden field bots fill in. Past those limits the visible check is asked for.

const Body = z.object({
  email: z.email().max(254),
  captchaToken: z.string().max(4096).nullish(),
  back: z.string().max(600).optional(), // "?next=/onboarding…&c=creator&v=visitor": where to go after sign-in
  company: z.string().max(200).optional(), // the hidden field: people never see it, form-filling bots fill it in
});

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const isCaptcha = (m: string) => /captcha/i.test(m);
const isRate = (m: string) => /rate limit|only request this after|too many/i.test(m);

export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  const b = parsed.data;
  const email = b.email.trim().toLowerCase();
  // a bot filled in the hidden field: say it worked, send nothing
  if (b.company) return NextResponse.json({ ok: true });

  const emailRedirectTo = `${SITE.url}/auth/callback${cleanBack(b.back)}`;
  const ip = clientIp(req);

  // 1. the normal way: Supabase checks the Turnstile token
  if (b.captchaToken) {
    const anon = createClient(url(), process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false, flowType: "implicit" } });
    const { error } = await anon.auth.signInWithOtp({ email, options: { emailRedirectTo, captchaToken: b.captchaToken } });
    if (!error) return NextResponse.json({ ok: true, via: "check" });
    if (isRate(error.message)) return NextResponse.json({ error: "Too many links requested. Wait a minute, then try again.", code: "rate" }, { status: 429 });
    if (!isCaptcha(error.message)) return NextResponse.json({ error: error.message }, { status: 400 });
    // the token expired or was already used: fall through to the limited way
  }

  // 2. no working check in this browser: within the limits, send it from here
  const verdict = linkLimiter.take(ip, email);
  if (verdict !== "ok") {
    return NextResponse.json(
      verdict === "email"
        ? { error: "We've just sent links to this address. Check your inbox and spam, or wait 15 minutes.", code: "rate" }
        : { error: "Please tick the security check below, then send the link again.", code: "check" },
      { status: 429 },
    );
  }
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return NextResponse.json({ error: "Please tick the security check below, then send the link again.", code: "check" }, { status: 503 });
  const server = createClient(url(), key, { auth: { persistSession: false, autoRefreshToken: false, flowType: "implicit" } });
  const { error } = await server.auth.signInWithOtp({ email, options: { emailRedirectTo } });
  if (error) {
    if (isRate(error.message)) return NextResponse.json({ error: "Too many links requested. Wait a minute, then try again.", code: "rate" }, { status: 429 });
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, via: "server" });
}
