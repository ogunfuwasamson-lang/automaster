import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { decrypt } from "@/lib/crypto";
import { answersOf, getLogin } from "@/lib/vault";
import { hostOfUrl } from "@/lib/site-trust";
import { logEvent } from "@/lib/events";

export const runtime = "nodejs";

// the applicant reveals the portal login the agents created for them
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const db = admin();
  const { data } = await db.from("portal_accounts").select("*").eq("user_id", auth.user.id).eq("application_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!data) {
    // one account can serve two applications (two programmes at one school, UCAS): it's saved with the first
    const { data: app } = await db.from("applications").select("portal_url").eq("id", id).eq("user_id", auth.user.id).maybeSingle();
    const host = hostOfUrl(app?.portal_url as string | null);
    const same = host ? await getLogin(auth.user.id, host) : null;
    return same ? NextResponse.json({ host, email: same.login_email, password: same.password, answers: same.answers ?? [] }) : NextResponse.json({ error: "no portal account yet" }, { status: 404 });
  }
  await db.from("portal_accounts").update({ revealed_at: new Date().toISOString() }).eq("id", data.id);
  await logEvent({ userId: auth.user.id, actor: "user", action: "runner.login_revealed", applicationId: id, context: { host: data.portal_host } });
  return NextResponse.json({ host: data.portal_host, email: data.login_email, password: decrypt(data.password_enc), answers: answersOf(data) });
}
