import type { NextRequest } from "next/server";
import { agentsView } from "@/lib/app/home";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// the agents, and what each one is on
export const GET = (req: NextRequest) => read(req, agentsView);
