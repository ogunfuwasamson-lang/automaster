import type { NextRequest } from "next/server";
import * as z from "zod/v4";
import { agreeToAi } from "@/lib/app/start";
import { write } from "@/lib/app/write";

export const runtime = "nodejs";

// yes to AI reading what they add
export const POST = (req: NextRequest) => write(req, z.object({ ai: z.literal(true) }), agreeToAi);
