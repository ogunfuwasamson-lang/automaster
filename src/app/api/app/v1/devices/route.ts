import type { NextRequest } from "next/server";
import * as z from "zod/v4";
import { refuse, write } from "@/lib/app/write";
import { caught } from "@/lib/caught";
import { bringToPhone } from "@/lib/phone";
import { admin } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const Id = z.uuid();
// Apple's are plain hex; Google's have a colon in the middle and are longer
const HEX = /^[0-9a-f]{32,400}$/i;
const Body = z.object({
  install: Id,
  platform: z.enum(["ios", "android"]),
  version: z.string().max(20),
  os: z.string().max(40).optional(),
  fillsForms: z.boolean().optional(),
  push: z.string().regex(/^[\w:-]{32,4000}$/).nullish(),
  start: z.string().regex(HEX).nullish(),
  env: z.enum(["production", "sandbox"]).optional(),
});

// this copy of the app is signed in to this account. sent when it opens and when its alert address changes. it's also how
// the agents know that a form can be finished on this phone (lib/phone)
export const POST = (req: NextRequest) =>
  write(req, Body, async ({ user }, b) => {
    if (b.push && b.platform === "ios" && !HEX.test(b.push)) return refuse("That isn't an alert address.", 400);
    const db = admin();
    // an alert address belongs to one install: whoever had it before (a restored phone, another account) lets go
    if (b.push) await db.from("app_installs").update({ push_token: null }).eq("push_token", b.push).neq("install_id", b.install);
    const { error } = await db.from("app_installs").upsert({
      install_id: b.install,
      user_id: user.id,
      platform: b.platform,
      app_version: b.version,
      os_version: b.os ?? null,
      fills_forms: b.fillsForms ?? false,
      ...(b.push !== undefined ? { push_token: b.push } : {}),
      ...(b.start !== undefined ? { start_token: b.start } : {}),
      push_env: b.env ?? "production",
      last_seen_at: new Date().toISOString(),
      signed_out_at: null,
    });
    if (error) throw new Error(`install: ${error.message}`);
    // forms that were waiting for a computer can be finished here now
    const forms = b.fillsForms ? await bringToPhone(user.id).catch(caught("phoneForms", [])) : [];
    return { ok: true, forms };
  });

// signed out: no more alerts for this account on this phone
export const DELETE = (req: NextRequest) =>
  write(req, z.object({ install: Id }), async ({ user }, b) => {
    await admin().from("app_installs").update({ signed_out_at: new Date().toISOString(), push_token: null, start_token: null }).eq("install_id", b.install).eq("user_id", user.id);
    return { ok: true };
  });
