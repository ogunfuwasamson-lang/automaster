import type { NextRequest } from "next/server";
import { widgetView } from "@/lib/app/start";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// the Home Screen widget
export const GET = (req: NextRequest) => read(req, widgetView);
