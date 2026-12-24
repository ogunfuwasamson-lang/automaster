import type { NextRequest } from "next/server";
import { documentsView } from "@/lib/app/you";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// their documents, and what's still missing
export const GET = (req: NextRequest) => read(req, documentsView);
