import { NextResponse, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { emailHtml } from "@/lib/email-layout";
import { clientIp, linkLimiter } from "@/lib/link-limits";
import { sendSystem, systemMailReady } from "@/lib/mailer";
import { showEmail } from "@/lib/show-account";
import { admin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// signing in from a phone app: a six-digit code by email, typed into the app, which checks it with Supabase itself. (a
// link would open the website instead of the app.) the same limits as the website's sign-in link, and the same answer
// whether or not the address has an account
const Body = z.object({ email: z.email().max(254) });
const MINUTES = 60;

export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  const email = parsed.data.email.trim().toLowerCase();
  // the store's reviewers can't open our emails: their account (made-up data only) signs in with a password
  const reviewer = showEmail();
  if (reviewer && email === reviewer) return NextResponse.json({ ok: true, with: "password" });

  const verdict = linkLimiter.take(clientIp(req), email);
  if (verdict !== "ok") {
    return NextResponse.json({ error: verdict === "email" ? "We've just sent codes to this address. Check your inbox and spam, or wait 15 minutes." : "Too many codes requested. Wait a few minutes, then try again.", code: "rate" }, { status: 429 });
  }
  if (!systemMailReady()) return NextResponse.json({ error: "We can't send codes right now. Sign in with Apple or Google, or try again later." }, { status: 503 });
  const { data, error } = await admin().auth.admin.generateLink({ type: "magiclink", email });
  const code = data?.properties?.email_otp;
  if (error || !code) {
    if (/rate limit|too many/i.test(error?.message ?? "")) return NextResponse.json({ error: "Too many codes requested. Wait a minute, then try again.", code: "rate" }, { status: 429 });
    console.error("email code failed", error?.message);
    return NextResponse.json({ error: "We couldn't send your code. Try again in a minute." }, { status: 502 });
  }
  try {
    await sendSystem({
      to: email,
      subject: `${code} is your Ivyward code`,
      text: `Type this code in the Ivyward app to sign in: ${code}\n\nIt works for ${MINUTES} minutes. Didn't ask for it? Ignore this email: nobody can sign in without the code.`,
      html: emailHtml({
        preheader: `Type ${code} in the Ivyward app to sign in.`,
        kicker: "Your code",
        headline: "Sign in to Ivyward",
        blocks: [
          { t: "p", text: "Type this code in the Ivyward app." },
          { t: "stats", items: [{ value: code, label: `Works for ${MINUTES} minutes` }] },
          { t: "p", text: "Didn't ask for it? Ignore this email: nobody can sign in without the code." },
        ],
      }),
      tag: "app-code",
    });
  } catch {
    return NextResponse.json({ error: "We couldn't send your code. Check the address and try again." }, { status: 502 });
  }
  return NextResponse.json({ ok: true, digits: code.length });
}
