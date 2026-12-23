import type { NextRequest } from "next/server";
import { messagesView } from "@/lib/app/inbox";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// conversations with schools
export const GET = (req: NextRequest) => read(req, messagesView);
