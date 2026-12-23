import type { NextRequest } from "next/server";
import { homeView } from "@/lib/app/home";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// Home: the one thing that's theirs, what's next, and what the agents are doing
export const GET = (req: NextRequest) => read(req, homeView);
