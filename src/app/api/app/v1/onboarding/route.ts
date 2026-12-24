import type { NextRequest } from "next/server";
import { onboardingView } from "@/lib/app/start";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// setup: what they've told us, and what they can choose from
export const GET = (req: NextRequest) => read(req, onboardingView);
