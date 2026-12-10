import { NextResponse, type NextRequest } from "next/server";
import * as z from "zod/v4";
import { requireUser } from "@/lib/supabase/server";
import { connectByMessage, turnOff, turnOn, whatsappState } from "@/lib/whatsapp-server";
import { logEvent } from "@/lib/events";
import { blockedIn, countryFrom, mayUseEmail } from "@/lib/setup-steps";

// the applicant's WhatsApp updates switch (settings and setup). "on" needs their consent. "email_instead": in setup,
// they carry on with email: where WhatsApp is blocked, or once Ivyward has tried a number they typed (founder, 10 dec
// 2026: "only those who can't use it"); after it, the app stops sending them back to the step. "send": Ivyward
// messages the number they typed, and they tap Connect there (a number without a country code takes the one where
// they are)
const Body = z.object({ action: z.enum(["on", "off", "email_instead", "send"]), consent: z.boolean().optional(), phone: z.string().max(40).optional() });

export async function GET() {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await whatsappState(auth.user.id));
}

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  if (parsed.data.action === "email_instead") {
    const where = blockedIn(countryFrom(req.headers));
    const now = await whatsappState(auth.user.id);
    if (!mayUseEmail({ blocked: where, tried: !!now.emailOk })) {
      return NextResponse.json({ error: "Type your WhatsApp number first. If WhatsApp can't reach it, you can carry on with email." }, { status: 400 });
    }
    const reason = where ? "blocked" : now.sent?.failed ? "not_reached" : "chose";
    await logEvent({ userId: auth.user.id, actor: "user", action: "whatsapp.email_instead", context: { country: where, reason } }).catch(() => "");
    return NextResponse.json(await whatsappState(auth.user.id));
  }
  if (parsed.data.action === "send") {
    const out = await connectByMessage(auth.user.id, parsed.data.phone ?? "", countryFrom(req.headers));
    return out.ok ? NextResponse.json(out.state) : NextResponse.json({ error: out.error }, { status: 400 });
  }
  if (parsed.data.action === "on" && !parsed.data.consent) return NextResponse.json({ error: "Tick the box to agree to messages on WhatsApp first." }, { status: 400 });
  return NextResponse.json(parsed.data.action === "on" ? await turnOn(auth.user.id) : await turnOff(auth.user.id));
}
