import type { NextRequest } from "next/server";
import { updatesView } from "@/lib/app/inbox";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// everything that happened, newest first
export const GET = (req: NextRequest) => read(req, updatesView);
