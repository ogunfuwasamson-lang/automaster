import type { NextRequest } from "next/server";
import * as z from "zod/v4";
import { refuse, write } from "@/lib/app/write";
import { admin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// an iPhone's card has an address of its own. an Android phone's is drawn by the app, which has one address for everything
const Body = z.object({ install: z.uuid(), application: z.uuid(), token: z.string().regex(/^[0-9a-f]{32,400}$/i).optional(), on: z.boolean() });

// an application's progress is on this phone's Lock Screen (or no longer is)
export const POST = (req: NextRequest) =>
  write(req, Body, async ({ sb, user }, b) => {
    const db = admin();
    const token = b.token ?? `android:${b.install}:${b.application}`;
    if (!b.on) {
      await db.from("app_activities").update({ ended_at: new Date().toISOString() }).eq("push_token", token).eq("user_id", user.id);
      return { ok: true };
    }
    const [{ data: app }, { data: phone }] = await Promise.all([sb.from("applications").select("id").eq("id", b.application).maybeSingle(), db.from("app_installs").select("install_id").eq("install_id", b.install).eq("user_id", user.id).maybeSingle()]);
    if (!app || !phone) return refuse("not found", 404);
    const { error } = await db.from("app_activities").upsert({ push_token: token, user_id: user.id, application_id: b.application, install_id: b.install, ended_at: null });
    if (error) throw new Error(`activity: ${error.message}`);
    return { ok: true };
  });
