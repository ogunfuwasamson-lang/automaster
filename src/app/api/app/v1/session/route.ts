import type { NextRequest } from "next/server";
import * as z from "zod/v4";
import { startSession } from "@/lib/app/start";
import { write } from "@/lib/app/write";

export const runtime = "nodejs";

const Body = z.object({
  ref: z.string().regex(/^[a-z0-9-]{3,40}$/i).optional(), // a friend's invite
  creator: z.string().regex(/^[a-z0-9-]{3,24}$/).optional(), // a creator's link
  timezone: z.string().max(60).optional(),
  name: z.string().trim().min(1).max(120).optional(),
  appleCode: z.string().max(400).optional(),
  platform: z.enum(["ios", "android"]).optional(), // an iPhone app from before the Android one says nothing
});

// once after every sign-in
export const POST = (req: NextRequest) => write(req, Body, startSession);
