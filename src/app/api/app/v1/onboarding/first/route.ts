import type { NextRequest } from "next/server";
import * as z from "zod/v4";
import { read } from "@/lib/app/http";
import { firstMatchesView, passFirst } from "@/lib/app/start";
import { write } from "@/lib/app/write";

export const runtime = "nodejs";

// setup's first matches, and the ones they passed on
export const GET = (req: NextRequest) => read(req, firstMatchesView);
export const POST = (req: NextRequest) => write(req, z.object({ pass: z.array(z.uuid()).max(12) }), passFirst);
