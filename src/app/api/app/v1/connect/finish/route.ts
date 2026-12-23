import type { NextRequest } from "next/server";
import * as z from "zod/v4";
import { finishConnect } from "@/lib/app/connect";
import { refuse, write } from "@/lib/app/write";

export const runtime = "nodejs";
export const maxDuration = 120;

const Body = z.object({ trip: z.string().max(2000), verifier: z.string().min(43).max(128), code: z.string().max(2000).optional() });

// back from Google's sign-in
export const POST = (req: NextRequest) =>
  write(req, Body, async ({ user }, b) => {
    const r = await finishConnect(user.id, b);
    return r.ok ? r : refuse(r.error, r.code === "expired" ? 410 : r.code === "scope" ? 403 : 502, r.code);
  });
