import type { NextRequest } from "next/server";
import { settingsView } from "@/lib/app/you";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// how much the agents do on their own, connections and alerts
export const GET = (req: NextRequest) => read(req, settingsView);
