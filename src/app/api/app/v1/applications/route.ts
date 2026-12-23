import type { NextRequest } from "next/server";
import { applicationsView } from "@/lib/app/applications";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// every application as a pass, theirs to do first
export const GET = (req: NextRequest) => read(req, applicationsView);
