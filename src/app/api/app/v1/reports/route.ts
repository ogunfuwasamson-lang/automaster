import type { NextRequest } from "next/server";
import { reportsView } from "@/lib/app/you";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// the Monday reports
export const GET = (req: NextRequest) => read(req, reportsView);
