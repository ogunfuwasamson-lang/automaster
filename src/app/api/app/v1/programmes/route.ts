import type { NextRequest } from "next/server";
import * as z from "zod/v4";
import { addProgramme } from "@/lib/app/explore";
import { write } from "@/lib/app/write";

export const runtime = "nodejs";
export const maxDuration = 300;

// a programme they found themselves, by name or by its page
export const POST = (req: NextRequest) => write(req, z.object({ text: z.string().trim().min(3).max(1000) }), addProgramme);
