import type { NextRequest } from "next/server";
import { creditsView } from "@/lib/app/you";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// credits: how many, where they went, what they do. no prices: on a phone those are the store's
export const GET = (req: NextRequest) => read(req, creditsView);
