import type { NextRequest } from "next/server";
import * as z from "zod/v4";
import { setGoals } from "@/lib/app/you";
import { write } from "@/lib/app/write";

export const runtime = "nodejs";

const words = z.string().trim().max(600).optional();
// what they're aiming for, in their own words, and what they can pay a year
export const POST = (req: NextRequest) => write(req, z.object({ next: words, later: words, why: words, budget: z.number().int().min(0).max(300_000).optional() }), setGoals);
