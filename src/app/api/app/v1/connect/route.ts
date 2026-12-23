import type { NextRequest } from "next/server";
import * as z from "zod/v4";
import { startConnect } from "@/lib/app/connect";
import { refuse, write } from "@/lib/app/write";

export const runtime = "nodejs";

const Body = z.object({ what: z.enum(["gmail", "calendar"]), challenge: z.string().regex(/^[\w-]{43}$/) });

// where to sign in to Google. "trip" without "url": it's already connected there, so go straight to finish
export const POST = (req: NextRequest) =>
  write(req, Body, async ({ user }, b) => {
    const r = await startConnect(user.id, b.what, b.challenge);
    return "error" in r ? refuse(r.error, r.code === "unavailable" ? 503 : 502, r.code) : r;
  });
